import { deriveToday, formatShortDate, type FoodSummary, type HabitSummary, type TaskRow, type TaskSummary, type TodayModel, type WorkoutSummary } from './derive';
import { readTodaySources } from './data';
import type { HabitStatus, TrendWeek } from './types';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function number(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
}

function count(amount: number, one: string, many = `${one}s`): string {
  return `${amount} ${amount === 1 ? one : many}`;
}

/* --------------------------------------------------------------- theme */

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const themeSelect = byId<HTMLSelectElement>('theme');

function savedTheme(): string {
  try {
    const saved = window.localStorage.getItem('harsh-theme');
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

function applyTheme(choice: string): void {
  const dark = choice === 'dark' || (choice === 'system' && systemDark.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101113' : '#ffffff');
}

if (themeSelect) {
  themeSelect.value = savedTheme();
  themeSelect.addEventListener('change', () => {
    try { window.localStorage.setItem('harsh-theme', themeSelect.value); } catch { /* applies to this visit only */ }
    applyTheme(themeSelect.value);
  });
}
systemDark.addEventListener('change', () => applyTheme(themeSelect?.value ?? 'system'));

/* ------------------------------------------------------------ sections */

const APPS = {
  slate: { name: 'Slate', href: '/slate/', what: 'Your to-do list. Tasks that are due show up here.' },
  daymark: { name: 'Daymark', href: '/daymark/', what: 'Habits, and which ones are left today.' },
  fare: { name: 'Fare', href: '/fare/', what: 'What you ate, against your calorie and protein goals.' },
  gym: { name: 'Gym', href: '/gym/', what: 'Today’s workout and what you have finished.' },
} as const;
type AppId = keyof typeof APPS;

function section(id: AppId, title: string, status: string, body: string): string {
  const app = APPS[id];
  return `
    <section class="block" aria-labelledby="${id}-title">
      <a class="block-head" href="${app.href}">
        <img src="/app-icons/${id}.webp" width="48" height="48" alt="" />
        <span><strong id="${id}-title">${title}</strong><small>${escapeHtml(status)}</small></span>
        <span class="open">Open ${app.name}</span>
      </a>
      ${body}
    </section>`;
}

function taskRow(task: TaskRow, note: string, late = false): string {
  return `<li><span>${escapeHtml(task.title)}</span><small${late ? ' class="late"' : ''}>${escapeHtml(note)}</small></li>`;
}

const NEXT_TASKS = 4;

function tasksSection(tasks: TaskSummary): string {
  const due = tasks.overdue.length + tasks.today.length;
  const rows = [
    ...tasks.overdue.map((task) => taskRow(task, `Was due ${formatShortDate(task.due!)}`, true)),
    ...tasks.today.map((task) => taskRow(task, 'Due today')),
    ...tasks.next.slice(0, Math.max(0, NEXT_TASKS - due)).map((task) => taskRow(task, task.due ? `Due ${formatShortDate(task.due)}` : task.list)),
  ];
  const shown = rows.length;
  const more = due + tasks.next.length - shown;
  const status = due ? `${due} due today` : tasks.next.length ? 'Nothing due today' : 'All done';
  return section('slate', 'To do', status, `${rows.length ? `<ul class="rows">${rows.join('')}</ul>` : ''}${more > 0 ? `<p class="more">${more} more in Slate</p>` : ''}`);
}

function habitAmount(status: HabitStatus): string {
  const { habit, value, target } = status;
  const unit = habit.unit ? ` ${habit.unit}` : '';
  const when = habit.period === 'week' ? ' this week' : habit.period === 'month' ? ' this month' : '';
  if (habit.direction === 'atMost') return `${number(value)} of ${number(target)}${unit} at most`;
  if (habit.metric === 'check' && habit.period === 'day') return 'Not yet';
  return `${number(value)} of ${number(target)}${unit}${when}`;
}

function habitRow(status: HabitStatus): string {
  const over = status.habit.direction === 'atMost' && status.value > status.target;
  return `<li><span>${escapeHtml(status.habit.name)}</span><small${over ? ' class="late"' : ''}>${escapeHtml(habitAmount(status))}</small></li>`;
}

function habitsSection(habits: HabitSummary): string {
  const rows = [...habits.left, ...habits.limits, ...habits.longer].map(habitRow).join('');
  const status = habits.total ? `${habits.done} of ${habits.total} done` : 'None scheduled today';
  return section('daymark', 'Habits', status, rows ? `<ul class="rows">${rows}</ul>` : '');
}

function meter(label: string, value: number, goal: number, unit: string): string {
  if (!goal) return `<li class="meter"><span>${label}</span><small>${number(value)}${unit}</small></li>`;
  const left = goal - value;
  const note = left >= 0 ? `${number(left)}${unit} left` : `${number(-left)}${unit} over`;
  return `
    <li class="meter">
      <span>${label}</span><small>${number(value)} of ${number(goal)}${unit}, ${note}</small>
      <progress max="${goal}" value="${Math.min(value, goal)}" aria-label="${label}"></progress>
    </li>`;
}

function foodSection(food: FoodSummary): string {
  const status = food.items ? `${count(food.items, 'item')} logged` : 'Nothing logged yet';
  return section('fare', 'Food', status, `<ul class="rows">${meter('Calories', food.calories, food.calorieGoal, '')}${meter('Protein', food.protein, food.proteinGoal, ' g')}</ul>`);
}

function workoutStatus(workout: WorkoutSummary): string {
  if (workout.finished) return 'Done';
  if (workout.skippedDay) return 'Skipped today';
  if (workout.rest) return 'Rest day';
  if (workout.done) return `${workout.done} of ${workout.exercises.length} done`;
  return 'Not started';
}

function workoutSection(workout: WorkoutSummary): string {
  const words = { open: '', done: 'Done', skipped: 'Skipped' } as const;
  const rows = workout.exercises.map((exercise) => `<li class="is-${exercise.state}"><span>${escapeHtml(exercise.name)}</span><small>${words[exercise.state]}</small></li>`).join('');
  const intro = workout.rest ? '' : `<p class="lead">${escapeHtml(workout.title)}${workout.place === 'home' ? ', at home' : ''}</p>`;
  return section('gym', 'Workout', workoutStatus(workout), `${intro}${rows ? `<ul class="rows">${rows}</ul>` : ''}`);
}

function weeksSection(weeks: TrendWeek[]): string {
  const lines = ([['Habits', 'habits'], ['Food', 'food'], ['Workouts', 'workouts']] as const)
    .filter(([, key]) => weeks.filter((week) => week[key] !== null).length >= 2);
  if (!lines.length) return '';
  const cell = (value: number | null) => (value === null ? '<td>None</td>' : `<td>${Math.round(value * 100)}%</td>`);
  return `
    <section class="block weeks" aria-labelledby="weeks-title">
      <h2 id="weeks-title">Last four weeks</h2>
      <p class="lead">How much of your goals you hit on the days you logged.</p>
      <div class="table-scroll"><table>
        <thead><tr><td></td>${weeks.map((week) => `<th scope="col">${escapeHtml(week.label)}</th>`).join('')}</tr></thead>
        <tbody>${lines.map(([label, key]) => `<tr><th scope="row">${label}</th>${weeks.map((week) => cell(week[key])).join('')}</tr>`).join('')}</tbody>
      </table></div>
    </section>`;
}

/* -------------------------------------------------------------- summary */

function summaryLine(model: TodayModel): string {
  const parts: string[] = [];
  if (model.tasks) {
    const due = model.tasks.overdue.length + model.tasks.today.length;
    parts.push(due ? `${count(due, 'task')} due` : 'no tasks due');
  }
  if (model.habits?.total) parts.push(model.habits.left.length ? `${count(model.habits.left.length, 'habit')} left` : 'habits done');
  if (model.food?.calorieGoal) {
    const left = model.food.calorieGoal - model.food.calories;
    parts.push(left >= 0 ? `${number(left)} calories left` : `${number(-left)} calories over`);
  }
  if (model.workout) {
    parts.push(model.workout.finished ? 'workout done' : model.workout.rest || model.workout.skippedDay ? 'no workout' : model.workout.done ? 'workout started' : 'workout to do');
  }
  const text = parts.join(', ');
  return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}.` : '';
}

const isInstalledOnPhone = (navigator as Navigator & { standalone?: boolean }).standalone === true;

function setUp(missing: AppId[], nothing: boolean): string {
  if (!missing.length) return '';
  const intro = nothing
    ? isInstalledOnPhone
      ? '<h2>Nothing to show in this icon yet</h2><p class="lead">An iPhone keeps each Home Screen icon’s data apart, so this one can’t see your other icons. Open your apps from here once, or use Today inside the Apps icon.</p>'
      : '<h2>Use any of these apps and your day shows up here</h2><p class="lead">Today reads what they save in this browser. It never changes anything in them.</p>'
    : '<h2>Not used in this browser yet</h2>';
  return `
    <section class="setup">
      ${intro}
      <ul>${missing.map((id) => `<li><a href="${APPS[id].href}"><img src="/app-icons/${id}.webp" width="56" height="56" alt="" /><span><strong>${APPS[id].name}</strong><small>${APPS[id].what}</small></span></a></li>`).join('')}</ul>
    </section>`;
}

function render(model: TodayModel): void {
  const date = byId('today-date');
  if (date) date.textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(model.now);

  const sections: Array<[AppId, string]> = [
    ['slate', model.tasks ? tasksSection(model.tasks) : ''],
    ['daymark', model.habits ? habitsSection(model.habits) : ''],
    ['fare', model.food ? foodSection(model.food) : ''],
    ['gym', model.workout ? workoutSection(model.workout) : ''],
  ];
  const html = Object.fromEntries(sections) as Record<AppId, string>;
  const missing = sections.filter(([, body]) => !body).map(([id]) => id);

  const summary = byId('summary');
  if (summary) summary.textContent = summaryLine(model);
  byId('column-one')!.innerHTML = html.slate + html.daymark;
  byId('column-two')!.innerHTML = html.gym + html.fare + weeksSection(model.weeks);
  byId('not-set-up')!.innerHTML = setUp(missing, missing.length === sections.length);
  byId('day')?.setAttribute('aria-busy', 'false');
}

let reading = false;
async function refresh(): Promise<void> {
  if (reading) return;
  reading = true;
  try {
    render(deriveToday(await readTodaySources()));
  } catch {
    const summary = byId('summary');
    if (summary) summary.textContent = 'Today could not read your apps. Reload the page to try again.';
  } finally {
    reading = false;
  }
}

// Another tab saved something, or the page came back into view (maybe on a new day).
window.addEventListener('storage', () => void refresh());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void refresh();
});

void refresh();
