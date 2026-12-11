import { describe, expect, it } from "vitest";
import { dayCategoryLabel } from "@/exercises/dayCategory";
import { ART_KEY } from "@/exercises/artIndex";
import { CATALOG_KEY } from "@/exercises/exerciseCatalog";
import { exerciseStats } from "@/history/exerciseStats";
import { LAST_MONTH_KEY, monthBefore } from "@/history/lastMonth";
import { agoLabel, durationLabel, minutesOf, totalSets } from "@/history/workouts";
import type { Workout } from "@/platform/api";
import { currentExercise } from "@/workout/workout";
import {
  DEMO_CATALOG,
  DEMO_LAST_GYM,
  demoApi,
  demoOfflineQueue,
  demoQueryClient,
  demoWorkout,
  demoWorkouts,
} from "./demo";

const NOW = new Date("2026-12-10T12:00:00Z");

describe("demoWorkouts", () => {
  const workouts = demoWorkouts(NOW);

  it("fits in the last month, newest first", () => {
    const starts = workouts.map((workout) => Date.parse(workout.startedAt));
    expect(starts).toEqual(starts.toSorted((a, b) => b - a));
    expect(Math.min(...starts)).toBeGreaterThan(monthBefore(NOW).getTime());
  });

  it("makes the latest a push day of 58 minutes, 5 exercises and 18 sets, two days ago", () => {
    const [last] = workouts;
    if (!last) {
      throw new Error("No demo workouts");
    }
    expect(dayCategoryLabel(last.exercises, DEMO_CATALOG)).toBe("Push");
    expect(durationLabel(last)).toBe("58 min");
    expect(last.exercises).toHaveLength(5);
    expect(totalSets(last)).toBe(18);
    expect(agoLabel(last.startedAt, NOW)).toMatch(/2 days ago$/);
  });

  it("logs only exercises in the catalog", () => {
    const ids = new Set(DEMO_CATALOG.map((item) => item.id));
    const logged = workouts.flatMap((workout) => workout.exercises);
    expect(logged.every((exercise) => ids.has(exercise.exerciseCatalogItemId ?? ""))).toBe(true);
  });

  it("gives the bench press an average of 63.5 and a max of 70 over four sessions", () => {
    const stats = exerciseStats(workouts, "barbell-bench-press", "KG", monthBefore(NOW));
    expect(stats?.average).toBe(63.5);
    expect(stats?.max).toBe(70);
    expect(stats?.sessions).toHaveLength(4);
  });

  it("writes times in the API's shape", () => {
    expect(workouts[0]?.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  });
});

describe("demoWorkout", () => {
  it("is on the incline press, after a bench press of three sets, at the demo's gym", () => {
    const workout = demoWorkout(NOW);
    expect(currentExercise(workout)?.name).toBe("Incline Dumbbell Bench Press");
    expect(workout.exercises[0]?.sets).toHaveLength(3);
    expect(workout.gymName).toBe(DEMO_LAST_GYM.name);
  });
});

describe("demoOfflineQueue", () => {
  it("holds one push day of an hour, waiting rather than refused, that ended now", () => {
    const [queued, ...rest] = demoOfflineQueue(NOW).pending;
    expect(rest).toHaveLength(0);
    expect(queued?.refusal).toBeNull();
    expect(queued && minutesOf(queued.request)).toBe(64);
    expect(queued && dayCategoryLabel(queued.request.exercises, DEMO_CATALOG)).toBe("Push");
    expect(queued?.request.endedAt).toBe("2026-12-10T12:00:00Z");
  });
});

describe("demoQueryClient", () => {
  it("is seeded and never fetches", () => {
    const client = demoQueryClient(NOW);
    expect(client.getQueryData(CATALOG_KEY)).toBe(DEMO_CATALOG);
    expect(client.getQueryData<Workout[]>(LAST_MONTH_KEY)).toHaveLength(4);
    expect(client.getQueryData<Map<string, string>>(ART_KEY)?.size).toBe(DEMO_CATALOG.length);
    expect(client.getDefaultOptions().queries?.enabled).toBe(false);
  });
});

describe("demoApi", () => {
  it("refuses every call", async () => {
    await expect(demoApi.listWorkouts(10)).rejects.toThrow("does not reach the API");
  });
});
