export type DateKey = string;
export type GoalPeriod = 'day' | 'week' | 'month';
export type GoalDirection = 'atLeast' | 'atMost';
export type TimeSlot = 'morning' | 'afternoon' | 'evening' | 'anytime';

export interface HabitSchedule {
  type: 'everyday' | 'selectedDays' | 'interval';
  days?: number[];
  every?: number;
  unit?: 'day' | 'week';
}

export interface Habit {
  id: string;
  name: string;
  metric: 'check' | 'count' | 'duration' | 'quantity' | 'distance';
  target: number;
  unit: string;
  period: GoalPeriod;
  direction: GoalDirection;
  schedule: HabitSchedule;
  timeSlot: TimeSlot;
  increment: number;
  startDate: DateKey;
  archivedAt?: string;
  pauses?: Array<{ start: DateKey; end?: DateKey }>;
}

export interface HabitEntry {
  value: number;
  hasValue?: boolean;
  skipped?: boolean;
}

export interface DaymarkState {
  profile: { weekStartsOn: 0 | 1 };
  habits: Habit[];
  entries: Record<DateKey, Record<string, HabitEntry>>;
}

export interface Task {
  id: string;
  sectionId: string;
  title: string;
  notes: string;
  done: boolean;
  completedAt?: string;
  due?: DateKey;
  order: number;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
}

export interface TaskList {
  id: string;
  title: string;
  order: number;
  /** A `routine` list starts unchecked every day. */
  kind?: 'routine' | 'timeline';
  deleted?: boolean;
}

// Daymark saves its lists as `{ storageFormat, savedAt, state }`; this is the
// `state`. The field names come from Slate, the to-do app Daymark took over from.
export interface ListsState {
  version: 1;
  tasks: Task[];
  sections: TaskList[];
}

export interface NutritionValue {
  calories: number;
  proteinG: number;
}

export interface FareEntry {
  id: string;
  dateKey: DateKey;
  snapshot: { nutrition: NutritionValue };
  deleted?: boolean;
}

export interface FareState {
  profile: { onboardingComplete: boolean };
  targets: NutritionValue;
  entries: FareEntry[];
}

export interface Exercise {
  id: string;
  name: string;
  kind: string;
  workoutLabel?: string;
}

export interface WorkoutLog {
  date: DateKey;
  completed: string[];
  skipped: string[];
  daySkipped: boolean;
  exerciseSnapshot?: Exercise[];
}

export type TrainingMode = 'gym' | 'home';

export interface HomeLogEntry {
  dateKey: DateKey;
  title: string;
  completed: boolean;
}

/** Keyed by Gym's session names, which start with the weekday: "Mon CBAT", "Tue LBSA". */
export type ProgramByDay = Record<string, Exercise[]>;
export type LogsByDate = Record<DateKey, WorkoutLog>;

export interface GymState {
  program: ProgramByDay | null;
  logs: LogsByDate;
  mode: TrainingMode;
  homeLog: HomeLogEntry[];
}

export interface AppData<T> {
  state: T | null;
  connected: boolean;
  source: 'indexeddb' | 'localstorage' | 'none';
}

export interface TodaySources {
  daymark: AppData<DaymarkState>;
  lists: AppData<ListsState>;
  fare: AppData<FareState>;
  gym: AppData<GymState>;
}

export interface HabitStatus {
  habit: Habit;
  value: number;
  target: number;
  ratio: number;
  complete: boolean;
}

export interface TrendWeek {
  label: string;
  food: number | null;
  workouts: number | null;
  habits: number | null;
}
