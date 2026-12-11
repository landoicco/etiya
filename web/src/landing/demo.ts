import { QueryClient } from "@tanstack/react-query";
import type { User } from "@/auth/auth";
import { ART_KEY } from "@/exercises/artIndex";
import { CATALOG_KEY } from "@/exercises/exerciseCatalog";
import { GYMS_KEY, gymLabel, toWorkoutGym } from "@/gyms/gyms";
import { LAST_MONTH_KEY } from "@/history/lastMonth";
import type { Api, CatalogExercise, Exercise, Gym, GymSet, Workout } from "@/platform/api";
import type { PendingWorkout, useSendQueue } from "@/platform/sendQueue";
import { slugOf } from "@/platform/slugs";
import type { ActiveWorkout, WorkoutGym } from "@/workout/workout";

// What the landing's phone shows: an invented lifter at invented gyms, with real catalog
// exercises. It lives in its own QueryClient and never reaches the API or the phone's storage

export const DEMO_USER: User = { email: null, name: "Ana" };

const exercise = (name: string, muscleGroup: CatalogExercise["muscleGroup"]): CatalogExercise => ({
  id: slugOf(name),
  name,
  muscleGroup,
  category: "PUSH",
});

export const DEMO_CATALOG: CatalogExercise[] = [
  exercise("Barbell Bench Press", "CHEST"),
  exercise("Incline Dumbbell Bench Press", "CHEST"),
  exercise("Machine Chest Press", "CHEST"),
  exercise("Seated Dumbbell Shoulder Press", "SHOULDERS"),
  exercise("Dumbbell Lateral Raise", "SHOULDERS"),
  exercise("Rope Triceps Pushdown", "TRICEPS"),
];

const gym = (name: string, branch: string | null, city: string): Gym => ({
  id: slugOf(name, branch, city),
  name,
  branch,
  city,
});

// Where every demo workout was logged
const HOME_GYM = gym("Forja Gym", "Centro", "Querétaro");

export const DEMO_GYMS: Gym[] = [
  HOME_GYM,
  gym("Forja Gym", "Juriquilla", "Querétaro"),
  gym("Hierro Fitness", null, "Querétaro"),
];

// The heaviest bench set of each push day, oldest first: an average of 63.5 and a max of 70
const BENCH_TOPS = [60, 62.5, 61.5, 70];

// What the gym picker offers as "Last time"
export const DEMO_LAST_GYM: WorkoutGym = toWorkoutGym(HOME_GYM);

// Today's push day, 24 minutes in: the bench press done, the incline press on its second set
export function demoWorkout(now: Date): ActiveWorkout {
  return {
    id: "demo-today",
    startedAt: iso(new Date(now.getTime() - 24 * MINUTE)),
    gymId: DEMO_LAST_GYM.id,
    gymName: DEMO_LAST_GYM.name,
    exercises: [
      logged("Barbell Bench Press", [[10, 60], [8, 65], [8, 65]]),
      logged("Incline Dumbbell Bench Press", [[10, 22]]),
    ],
    currentExerciseIndex: 1,
  };
}

// A push day a week for the last four weeks, the latest two days ago: 5 exercises, 18 sets
export function demoWorkouts(now: Date): Workout[] {
  return BENCH_TOPS.map((top, week) => {
    const daysAgo = 2 + 7 * (BENCH_TOPS.length - 1 - week);
    const start = new Date(now.getTime() - daysAgo * DAY);
    start.setHours(18, 30, 0, 0);
    const end = new Date(start.getTime() + 58 * MINUTE);
    return {
      id: `demo-${week}`,
      userId: "demo",
      startedAt: iso(start),
      endedAt: iso(end),
      gymId: HOME_GYM.id,
      gymName: gymLabel(HOME_GYM),
      exercises: pushDay(top),
    };
  }).toReversed();
}

// 5 exercises and 18 sets, the bench press topping out at the given weight
function pushDay(benchTop: number): Exercise[] {
  return [
    logged("Barbell Bench Press", [[10, benchTop - 10], [8, benchTop - 5], [6, benchTop], [6, benchTop]]),
    logged("Incline Dumbbell Bench Press", [[10, 20], [10, 22], [8, 24], [8, 24]]),
    logged("Seated Dumbbell Shoulder Press", [[10, 16], [10, 18], [8, 18]]),
    logged("Dumbbell Lateral Raise", [[12, 8], [12, 8], [10, 10]]),
    logged("Rope Triceps Pushdown", [[12, 25], [12, 25], [10, 30], [10, 30]]),
  ];
}

// Every query the demo screens read, filled in before they render
export function demoQueryClient(now: Date): QueryClient {
  const client = new QueryClient({
    // Nothing is ever fetched: a query without seeded data stays empty rather than calling the
    // demo API, and no query function runs to save its result on the phone
    defaultOptions: { queries: { enabled: false, staleTime: Infinity, retry: false } },
  });
  client.setQueryData(CATALOG_KEY, DEMO_CATALOG);
  client.setQueryData(GYMS_KEY, DEMO_GYMS);
  client.setQueryData(LAST_MONTH_KEY, demoWorkouts(now));
  // Every demo exercise has a picture, served without a session like the rest of the art
  client.setQueryData(ART_KEY, new Map(DEMO_CATALOG.map((item) => [item.id, ""])));
  return client;
}

// The screens take an API, which the demo must never use: the frame is inert, and every
// query is seeded
export const demoApi: Api = {
  listExercises: refuse,
  listGyms: refuse,
  registerGym: refuse,
  registerExercise: refuse,
  saveWorkout: refuse,
  listWorkouts: refuse,
  getWorkout: refuse,
};

type SendQueue = ReturnType<typeof useSendQueue>;

export const demoQueue: SendQueue = queueOf([]);

// A push day of an hour, just finished in a basement and waiting on the phone for a connection
export function demoOfflineQueue(now: Date): SendQueue {
  const request = {
    id: "demo-queued",
    startedAt: iso(new Date(now.getTime() - 64 * MINUTE)),
    endedAt: iso(now),
    gymId: DEMO_LAST_GYM.id,
    gymName: DEMO_LAST_GYM.name,
    exercises: pushDay(72.5),
  };
  return queueOf([{ request, refusal: null }]);
}

function queueOf(pending: PendingWorkout[]): SendQueue {
  return {
    pending,
    sending: false,
    add: () => Promise.resolve(),
    flush: () => Promise.resolve(),
    drop: () => Promise.resolve(),
  };
}

function refuse(): Promise<never> {
  return Promise.reject(new Error("The demo does not reach the API"));
}

function logged(name: string, sets: [count: number, weight: number][]): Exercise {
  return {
    exerciseCatalogItemId: slugOf(name),
    name,
    sets: sets.map(([count, weight]): GymSet => ({ count, weight, unit: "KG" })),
  };
}

// The API's shape, yyyy-MM-ddTHH:mm:ssZ, without milliseconds
function iso(date: Date): string {
  return `${date.toISOString().slice(0, 19)}Z`;
}

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
