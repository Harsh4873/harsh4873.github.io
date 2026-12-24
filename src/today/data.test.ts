import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { envelopeState, validSlate } from './data.ts';
import { deriveToday } from './derive.ts';
import type { DaymarkState, Exercise, FareState, GymState, Habit, SlateState, TodaySources } from './types.ts';

/**
 * The payload below is not written by hand: it is generated in the Slate repo
 * by `buildStorageEnvelope` (src/store.ts) and snapshotted by its own tests as
 * `tests/fixtures/today-slate-payload.json`. Copy that file over this one when
 * Slate's storage shape changes; both repos' tests fail until it matches.
 */
const payload: Record<string, unknown> = JSON.parse(
  readFileSync(new URL('../../tests/fixtures/slate-persisted-payload.json', import.meta.url), 'utf8'),
);
const slateState = () => {
  const unwrapped = envelopeState<SlateState>(payload);
  assert.ok(unwrapped && validSlate(unwrapped.state));
  return unwrapped.state;
};
const none = { state: null, connected: false, source: 'none' as const };
const from = <T>(state: T) => ({ state, connected: true, source: 'localstorage' as const });
const sources = (parts: Partial<TodaySources>): TodaySources => ({ daymark: none, slate: none, fare: none, gym: none, ...parts });

test('the fixture really is what Slate persists: an envelope with no top-level tasks and no blocks', () => {
  assert.equal(payload.storageFormat, 'slate-v1');
  assert.equal('tasks' in payload, false);
  assert.equal('sections' in payload, false);
  const state = payload.state as Record<string, unknown>;
  assert.equal('blocks' in state, false);
  assert.ok(Array.isArray(state.tasks) && state.tasks.length > 0);
});

test('Slate reads as connected from its own persisted payload', () => {
  const unwrapped = envelopeState<SlateState>(payload);
  assert.ok(unwrapped, 'the envelope should unwrap to Slate\u2019s nested state');
  assert.equal(validSlate(unwrapped.state), true);
  assert.ok(unwrapped.savedAt > 0, 'savedAt should come from the envelope');
});

test('the envelope itself is rejected, so only the nested state can validate', () => {
  assert.equal(validSlate(payload), false);
});

test('a bare state without the envelope still validates', () => {
  const bare = envelopeState<SlateState>(payload.state);
  assert.ok(bare);
  assert.equal(validSlate(bare.state), true);
  assert.equal(bare.savedAt, 0);
});

test('unreadable or foreign payloads stay disconnected', () => {
  assert.equal(validSlate(null), false);
  assert.equal(validSlate({ version: 2, tasks: [], sections: [] }), false);
  assert.equal(validSlate({ version: 1, tasks: [] }), false);
  assert.equal(validSlate({ version: 1, sections: [] }), false);
});

test('tasks are split into late, due today and the rest', () => {
  // The fixture holds one task due 2026-07-12, one undated, one completed.
  const onTheDay = deriveToday(sources({ slate: from(slateState()) }), new Date(2026, 6, 12, 9));
  assert.equal(onTheDay.connectedCount, 1);
  assert.deepEqual(onTheDay.tasks?.today.map((task) => task.id), ['task-reading']);
  assert.equal(onTheDay.tasks?.today[0].list, 'Inbox');
  assert.equal(onTheDay.tasks?.overdue.length, 0);
  assert.equal(onTheDay.tasks?.next.length, 1);

  const aWeekLater = deriveToday(sources({ slate: from(slateState()) }), new Date(2026, 6, 19, 9));
  assert.deepEqual(aWeekLater.tasks?.overdue.map((task) => task.id), ['task-reading']);
  assert.equal(aWeekLater.tasks?.today.length, 0);
});

test('apps that were never used stay off the page', () => {
  const model = deriveToday(sources({}), new Date(2026, 11, 24, 9));
  assert.equal(model.tasks, null);
  assert.equal(model.habits, null);
  assert.equal(model.food, null);
  assert.equal(model.workout, null);

  const opened = deriveToday(sources({
    daymark: from<DaymarkState>({ profile: { weekStartsOn: 1 }, habits: [], entries: {} }),
    fare: from<FareState>({ profile: { onboardingComplete: false }, targets: { calories: 2000, proteinG: 50 }, entries: [] }),
  }), new Date(2026, 11, 24, 9));
  assert.equal(opened.habits, null);
  assert.equal(opened.food, null);
});

const habit = (id: string, extra: Partial<Habit>): Habit => ({
  id, name: id, metric: 'count', target: 1, unit: '', period: 'day', direction: 'atLeast',
  schedule: { type: 'everyday' }, timeSlot: 'anytime', increment: 1, startDate: '2026-12-01', ...extra,
});

test('habits: what is left, what only has a limit, and longer goals', () => {
  const state: DaymarkState = {
    profile: { weekStartsOn: 1 },
    habits: [
      habit('water', { target: 8, unit: 'glasses' }),
      habit('read', { metric: 'check' }),
      habit('phone', { target: 60, unit: 'min', direction: 'atMost' }),
      habit('call home', { period: 'week' }),
      habit('weekends', { schedule: { type: 'selectedDays', days: [0, 6] } }),
    ],
    entries: { '2026-12-24': { water: { value: 3 }, read: { value: 1 }, phone: { value: 75 } } },
  };
  const { habits } = deriveToday(sources({ daymark: from(state) }), new Date(2026, 11, 24, 9));
  assert.deepEqual(habits?.left.map((status) => status.habit.id), ['water']);
  assert.deepEqual(habits?.limits.map((status) => status.habit.id), ['phone']);
  assert.deepEqual(habits?.longer.map((status) => status.habit.id), ['call home']);
  assert.equal(habits?.done, 1);
  assert.equal(habits?.total, 2);
});

test('food adds up today only', () => {
  const entry = (id: string, dateKey: string, calories: number, proteinG: number, deleted = false) => ({ id, dateKey, snapshot: { nutrition: { calories, proteinG } }, deleted });
  const fare: FareState = {
    profile: { onboardingComplete: true },
    targets: { calories: 2000, proteinG: 120 },
    entries: [entry('a', '2026-12-24', 500, 30), entry('b', '2026-12-24', 250, 10), entry('c', '2026-12-24', 900, 90, true), entry('d', '2026-12-23', 700, 40)],
  };
  const { food } = deriveToday(sources({ fare: from(fare) }), new Date(2026, 11, 24, 9));
  assert.deepEqual(food, { calories: 750, protein: 40, items: 2, calorieGoal: 2000, proteinGoal: 120 });
});

const move = (id: string, label: string, kind = 'strength'): Exercise => ({ id, name: id, kind, workoutLabel: label });
// Gym stores its program under session names that start with the weekday, not under weekday names.
const program = {
  'Mon CBAT': [move('bench', 'Mon CBAT')],
  'Thu LBSA': [move('cat-cow', 'Stretch', 'stretch'), move('deadlift', 'Thu LBSA'), move('row', 'Thu LBSA')],
  'Rest / Walk / Badminton': [],
};
const gym = (extra: Partial<GymState> = {}): GymState => ({ program, logs: {}, mode: 'gym', homeLog: [], ...extra });

test('the workout comes from Gym\u2019s own session for the weekday', () => {
  const thursday = new Date(2026, 11, 24, 9);
  const { workout } = deriveToday(sources({ gym: from(gym()) }), thursday);
  assert.equal(workout?.title, 'Legs, back, shoulders, abs');
  assert.deepEqual(workout?.exercises.map((exercise) => exercise.name), ['deadlift', 'row']);
  assert.equal(workout?.finished, false);

  const logged = gym({ logs: { '2026-12-24': { date: '2026-12-24', completed: ['deadlift'], skipped: ['row'], daySkipped: false } } });
  const after = deriveToday(sources({ gym: from(logged) }), thursday).workout;
  assert.equal(after?.done, 1);
  assert.equal(after?.finished, true);
  assert.equal(deriveToday(sources({ gym: from(gym()) }), new Date(2026, 11, 26, 9)).workout?.rest, true);
});

test('home workouts count when Gym is set to home', () => {
  const thursday = new Date(2026, 11, 24, 9);
  const before = deriveToday(sources({ gym: from(gym({ mode: 'home' })) }), thursday).workout;
  assert.equal(before?.place, 'home');
  assert.equal(before?.title, 'Legs, back, shoulders, abs');
  assert.equal(before?.finished, false);
  const homeLog = [{ dateKey: '2026-12-24', title: 'Legs, back, shoulders, abs', completed: true }];
  const after = deriveToday(sources({ gym: from(gym({ mode: 'home', homeLog })) }), thursday);
  assert.equal(after.workout?.finished, true);
  assert.equal(after.weeks.at(-1)?.workouts, 1);
});
