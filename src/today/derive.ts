import type {
  DateKey,
  DaymarkState,
  Exercise,
  FareState,
  GymState,
  Habit,
  HabitEntry,
  HabitStatus,
  ListsState,
  Task,
  TodaySources,
  TrendWeek,
  WorkoutLog,
} from './types';

export interface TaskRow {
  id: string;
  title: string;
  list: string;
  due?: DateKey;
}

export interface TaskSummary {
  overdue: TaskRow[];
  /** Due today, or in a list that starts over every day. */
  today: TaskRow[];
  /** Everything else still open, in the order of the lists. */
  next: TaskRow[];
}

export interface HabitSummary {
  /** Daily habits still to do. */
  left: HabitStatus[];
  /** "At most" habits: nothing to finish, only a number to stay under. */
  limits: HabitStatus[];
  /** Weekly and monthly goals still open. */
  longer: HabitStatus[];
  done: number;
  total: number;
}

export interface FoodSummary {
  calories: number;
  protein: number;
  calorieGoal: number;
  proteinGoal: number;
  items: number;
}

export interface WorkoutSummary {
  place: 'gym' | 'home';
  title: string;
  rest: boolean;
  finished: boolean;
  skippedDay: boolean;
  exercises: Array<{ name: string; state: 'open' | 'done' | 'skipped' }>;
  done: number;
}

export interface TodayModel {
  now: Date;
  todayKey: DateKey;
  tasks: TaskSummary | null;
  habits: HabitSummary | null;
  food: FoodSummary | null;
  workout: WorkoutSummary | null;
  weeks: TrendWeek[];
  connectedCount: number;
}

export function toDateKey(date: Date): DateKey {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function fromDateKey(key: DateKey): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function addDays(date: Date, amount: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  next.setDate(next.getDate() + amount);
  return next;
}

export function formatShortDate(key: DateKey): string {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(fromDateKey(key));
}

function daysBetween(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  for (let cursor = new Date(start); cursor <= end; cursor = addDays(cursor, 1)) days.push(cursor);
  return days;
}

/* ---------------------------------------------------------------- tasks */

function deriveTasks(state: ListsState | null, todayKey: DateKey): TaskSummary | null {
  if (!state) return null;
  const lists = new Map(state.sections.filter((list) => !list.deleted).map((list) => [list.id, list]));
  const order = (task: Task) => lists.get(task.sectionId)?.order ?? 0;
  const isDaily = (task: Task) => lists.get(task.sectionId)?.kind === 'routine';
  // In a daily list only a check made today counts, the same as in Daymark.
  const isDone = (task: Task) => task.done
    && (!isDaily(task) || toDateKey(new Date(task.completedAt ?? task.updatedAt)) === todayKey);
  const isLate = (task: Task) => Boolean(task.due && task.due < todayKey);
  const isForToday = (task: Task) => (task.due ? task.due === todayKey : isDaily(task));
  const open = state.tasks
    .filter((task) => !task.deleted && !isDone(task))
    .sort((left, right) => (left.due ?? '9999').localeCompare(right.due ?? '9999')
      || order(left) - order(right)
      || left.order - right.order
      || left.createdAt.localeCompare(right.createdAt));
  const row = (task: Task): TaskRow => ({
    id: task.id,
    title: task.title,
    list: lists.get(task.sectionId)?.title ?? 'Tasks',
    due: task.due,
  });
  return {
    overdue: open.filter(isLate).map(row),
    today: open.filter(isForToday).map(row),
    next: open.filter((task) => !isLate(task) && !isForToday(task)).map(row),
  };
}

/* --------------------------------------------------------------- habits */

function startOfWeek(date: Date, weekStartsOn: 0 | 1): Date {
  return addDays(date, -((date.getDay() - weekStartsOn + 7) % 7));
}

function periodDays(period: Habit['period'], date: Date, weekStartsOn: 0 | 1): Date[] {
  if (period === 'week') {
    const start = startOfWeek(date, weekStartsOn);
    return daysBetween(start, addDays(start, 6));
  }
  if (period === 'month') {
    return daysBetween(new Date(date.getFullYear(), date.getMonth(), 1, 12), new Date(date.getFullYear(), date.getMonth() + 1, 0, 12));
  }
  return [date];
}

function isHabitActive(habit: Habit, date: Date): boolean {
  const key = toDateKey(date);
  if (key < habit.startDate) return false;
  if (habit.pauses?.some((pause) => key >= pause.start && (!pause.end || key < pause.end))) return false;
  if (habit.archivedAt && !habit.pauses?.length && key >= habit.archivedAt.slice(0, 10)) return false;
  return true;
}

function isHabitScheduled(habit: Habit, date: Date): boolean {
  if (!isHabitActive(habit, date)) return false;
  if (habit.period !== 'day') return true;
  if (habit.schedule.type === 'everyday') return true;
  if (habit.schedule.type === 'selectedDays') return Boolean(habit.schedule.days?.includes(date.getDay()));
  const elapsed = Math.round((fromDateKey(toDateKey(date)).getTime() - fromDateKey(habit.startDate).getTime()) / 86_400_000);
  const interval = Math.max(1, habit.schedule.every ?? 1) * (habit.schedule.unit === 'week' ? 7 : 1);
  return elapsed >= 0 && elapsed % interval === 0;
}

function entryFor(state: DaymarkState, habit: Habit, date: Date): HabitEntry | undefined {
  return state.entries[toDateKey(date)]?.[habit.id];
}

function habitStatus(state: DaymarkState, habit: Habit, date: Date): HabitStatus {
  const entries = periodDays(habit.period, date, state.profile.weekStartsOn)
    .filter((day) => isHabitActive(habit, day))
    .map((day) => entryFor(state, habit, day))
    .filter((entry): entry is HabitEntry => Boolean(entry && !entry.skipped && entry.hasValue !== false));
  const value = entries.reduce((sum, entry) => sum + Math.max(0, Number(entry.value) || 0), 0);
  if (habit.direction === 'atMost') {
    const under = entries.length > 0 && value <= habit.target;
    return { habit, value, target: habit.target, complete: under, ratio: entries.length ? Math.min(1, habit.target / Math.max(value, 1)) : 0 };
  }
  return { habit, value, target: habit.target, complete: value >= habit.target, ratio: Math.min(1, value / Math.max(habit.target, 0.0001)) };
}

function deriveHabits(state: DaymarkState | null, today: Date): HabitSummary | null {
  if (!state) return null;
  const active = state.habits.filter((habit) => isHabitActive(habit, today));
  const daily = active.filter((habit) => habit.period === 'day' && isHabitScheduled(habit, today));
  const goals = daily.filter((habit) => habit.direction === 'atLeast');
  const skipped = (habit: Habit) => Boolean(entryFor(state, habit, today)?.skipped);
  const left = goals.filter((habit) => !skipped(habit)).map((habit) => habitStatus(state, habit, today)).filter((status) => !status.complete);
  return {
    left,
    limits: daily.filter((habit) => habit.direction === 'atMost' && !skipped(habit)).map((habit) => habitStatus(state, habit, today)),
    longer: active
      .filter((habit) => habit.period !== 'day' && habit.direction === 'atLeast')
      .map((habit) => habitStatus(state, habit, today))
      .filter((status) => !status.complete),
    done: goals.length - left.length,
    total: goals.length,
  };
}

/* ----------------------------------------------------------------- food */

function foodOn(state: FareState, key: DateKey): { calories: number; protein: number; items: number } {
  const entries = state.entries.filter((entry) => !entry.deleted && entry.dateKey === key);
  const sum = (field: 'calories' | 'proteinG') => entries.reduce((total, entry) => total + Math.max(0, Number(entry.snapshot?.nutrition?.[field]) || 0), 0);
  return { calories: sum('calories'), protein: sum('proteinG'), items: entries.length };
}

function deriveFood(state: FareState | null, key: DateKey): FoodSummary | null {
  // Fare writes its defaults the first time it opens; until goals are chosen there is nothing to compare with.
  if (!state || (!state.profile.onboardingComplete && !state.entries.length)) return null;
  return {
    ...foodOn(state, key),
    calorieGoal: Math.max(0, Number(state.targets.calories) || 0),
    proteinGoal: Math.max(0, Number(state.targets.proteinG) || 0),
  };
}

/* -------------------------------------------------------------- workout */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Gym's home plan by weekday, starting on Sunday. */
const HOME_TITLES = [
  'Mobility',
  'Chest, biceps, triceps, abs',
  'Legs, back, shoulders, abs',
  'Chest, biceps, triceps, shoulders',
  'Legs, back, shoulders, abs',
  'Chest, biceps, triceps, abs',
  'Easy legs and core',
];
const isStretch = (exercise: Exercise) => exercise.kind === 'stretch';

/** The stored program names its sessions "Mon CBAT", "Tue LBSA" and so on; a weekday without one is a rest day. */
export function sessionFor(program: GymState['program'], day: Date): Exercise[] {
  if (!program) return [];
  const key = Object.keys(program).find((name) => name.startsWith(`${WEEKDAYS[day.getDay()]} `));
  return key ? program[key] ?? [] : [];
}

/** Gym labels its sessions with initials; spell out the muscle groups. */
const SESSION_CODES: Record<string, string> = {
  CBAT: 'Chest, biceps, triceps, abs',
  CBTS: 'Chest, biceps, triceps, shoulders',
  LBSA: 'Legs, back, shoulders, abs',
};

function sessionTitle(exercises: Exercise[]): string {
  const label = exercises.find((exercise) => !isStretch(exercise))?.workoutLabel ?? '';
  return SESSION_CODES[label.split(' ').at(-1) ?? ''] ?? (label || 'Workout');
}

function deriveWorkout(gym: GymState | null, today: Date, key: DateKey): WorkoutSummary | null {
  if (!gym) return null;
  if (gym.mode === 'home') {
    const entry = gym.homeLog.find((item) => item.dateKey === key);
    return {
      place: 'home',
      title: entry?.title || HOME_TITLES[today.getDay()],
      rest: false,
      finished: Boolean(entry?.completed),
      skippedDay: false,
      exercises: [],
      done: 0,
    };
  }
  const log: WorkoutLog | undefined = gym.logs[key];
  const planned = log?.exerciseSnapshot?.length ? log.exerciseSnapshot : sessionFor(gym.program, today);
  const lifts = planned.filter((exercise) => !isStretch(exercise));
  const completed = new Set(log?.completed ?? []);
  const skipped = new Set(log?.skipped ?? []);
  const exercises = lifts.map((exercise) => ({
    name: exercise.name,
    state: completed.has(exercise.id) ? 'done' as const : skipped.has(exercise.id) ? 'skipped' as const : 'open' as const,
  }));
  return {
    place: 'gym',
    title: sessionTitle(planned),
    rest: !lifts.length,
    finished: exercises.length > 0 && exercises.every((exercise) => exercise.state !== 'open'),
    skippedDay: Boolean(log?.daySkipped),
    exercises,
    done: exercises.filter((exercise) => exercise.state === 'done').length,
  };
}

/* ------------------------------------------------------ last four weeks */

function closeness(value: number, goal: number): number {
  if (!goal) return 0;
  const ratio = value / goal;
  return Math.max(0, Math.min(1, ratio <= 1 ? ratio : 2 - ratio));
}

function foodScore(state: FareState, key: DateKey): number | null {
  const day = foodOn(state, key);
  if (!day.items) return null;
  return (closeness(day.calories, state.targets.calories) + Math.min(1, state.targets.proteinG ? day.protein / state.targets.proteinG : 0)) / 2;
}

function habitScore(state: DaymarkState, date: Date): number | null {
  const daily = state.habits.filter((habit) => habit.period === 'day' && isHabitScheduled(habit, date) && !entryFor(state, habit, date)?.skipped);
  if (!daily.length) return null;
  return daily.reduce((sum, habit) => sum + habitStatus(state, habit, date).ratio, 0) / daily.length;
}

function workoutScore(gym: GymState, key: DateKey): number | null {
  if (gym.homeLog.some((entry) => entry.dateKey === key && entry.completed)) return 1;
  const log = gym.logs[key];
  if (!log) return null;
  if (log.daySkipped) return 0;
  const all = new Set([...log.completed, ...log.skipped, ...(log.exerciseSnapshot?.map((exercise) => exercise.id) ?? [])]);
  return all.size ? Math.min(1, log.completed.length / all.size) : null;
}

function average(values: Array<number | null>): number | null {
  const present = values.filter((value): value is number => value !== null && Number.isFinite(value));
  return present.length ? present.reduce((sum, value) => sum + value, 0) / present.length : null;
}

function deriveWeeks(sources: TodaySources, today: Date): TrendWeek[] {
  return [3, 2, 1, 0].map((weeksAgo) => {
    const end = addDays(today, -7 * weeksAgo);
    const dates = daysBetween(addDays(end, -6), end);
    const { fare, gym, daymark } = sources;
    return {
      label: weeksAgo === 0 ? 'Last 7 days' : `${formatShortDate(toDateKey(dates[0]))} to ${formatShortDate(toDateKey(end))}`,
      food: fare.state ? average(dates.map((date) => foodScore(fare.state!, toDateKey(date)))) : null,
      workouts: gym.state ? average(dates.map((date) => workoutScore(gym.state!, toDateKey(date)))) : null,
      habits: daymark.state ? average(dates.map((date) => habitScore(daymark.state!, date))) : null,
    };
  });
}

/* ---------------------------------------------------------- the page model */

export function deriveToday(sources: TodaySources, now = new Date()): TodayModel {
  const todayKey = toDateKey(now);
  const tasks = deriveTasks(sources.lists.state, todayKey);
  const habits = deriveHabits(sources.daymark.state, now);
  const food = deriveFood(sources.fare.state, todayKey);
  const workout = deriveWorkout(sources.gym.state, now, todayKey);
  return {
    now,
    todayKey,
    // An app that was opened but never used has nothing to show here yet.
    tasks: tasks && (tasks.overdue.length || tasks.today.length || tasks.next.length || sources.lists.state?.tasks.length) ? tasks : null,
    habits: habits && sources.daymark.state?.habits.length ? habits : null,
    food,
    workout,
    weeks: deriveWeeks(sources, now),
    connectedCount: Object.values(sources).filter((source) => source.connected).length,
  };
}
