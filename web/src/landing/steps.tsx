import type { ReactNode } from "react";
import { HomeScreen } from "@/app/HomeScreen";
import { HOME, type Route, type Router } from "@/app/router";
import { ExercisePicker } from "@/exercises/ExercisePicker";
import { GymPicker } from "@/gyms/GymPicker";
import { WorkoutScreen } from "@/workout/WorkoutScreen";
import { DEMO_LAST_GYM, DEMO_USER, demoApi, demoOfflineQueue, demoQueue, demoWorkout } from "./demo";
import type { Find } from "./PhoneFrame";

export interface Step {
  eyebrow: string;
  // A verb first, saying what the user does
  title: string;
  lead: string;
  // The app's own screen, with demo data
  screen: ReactNode;
  highlight?: Find;
  focus?: Find[];
  // Ticked off on "Let's start"
  recap?: boolean;
  offline?: boolean;
}

const WORKOUT = demoWorkout(new Date());

export const STEPS: Step[] = [
  {
    eyebrow: "Welcome",
    title: "Log your workouts, one set at a time",
    lead: "Etiya keeps every set you lift, so you always know what to beat next time. Swipe to see how it works.",
    screen: (
      <HomeScreen
        api={demoApi}
        user={DEMO_USER}
        queue={demoQueue}
        persisted
        router={demoRouter(HOME)}
        onSignOut={ignore}
        onStarted={ignore}
      />
    ),
    highlight: byText("button", "Start workout"),
    focus: [byText("button", "History")],
  },
  {
    eyebrow: "Step 1",
    title: "Start where you train",
    lead: "Tap Start workout and pick your gym. The last one is always at the top. Training at home? Start without a gym.",
    screen: (
      <GymPicker
        api={demoApi}
        onStart={ignore}
        onCancel={ignore}
        loadLast={() => Promise.resolve(DEMO_LAST_GYM)}
      />
    ),
    highlight: byText("button", "Last time"),
    recap: true,
  },
  {
    eyebrow: "Step 2",
    title: "Add your exercises",
    lead: "Search by name or filter by Push, Pull, Legs… Tap the picture to see how it's done. Not on the list? Add your own.",
    screen: (
      // More room above the list, so the ring around its first row clears the category chips
      <div className="contents [&_ul]:pt-3">
        <ExercisePicker api={demoApi} router={demoRouter({ name: "exercises" })} onPick={ignore} />
      </div>
    ),
    highlight: byText("li", "Barbell Bench Press"),
    recap: true,
  },
  {
    eyebrow: "Step 3",
    title: "Log every set",
    lead: "Reps and weight start from your previous set. Nudge them with − and +, or tap the number to type it, then Log set.",
    screen: workoutScreen({ name: "logging" }),
    highlight: byText("button", "Log set"),
    recap: true,
  },
  {
    eyebrow: "Step 4",
    title: "Know what to beat",
    lead: "Tap the chart beside an exercise to see your last 30 days: average, max and the heaviest set of each session.",
    screen: workoutScreen({ name: "exerciseHistory", exercise: "barbell-bench-press" }),
    highlight: byText("dl", "Average"),
    recap: true,
  },
  {
    eyebrow: "No signal?",
    title: "Keep training",
    lead: "A gym in a basement is fine. Your workout waits on the phone and is sent by itself once you're back online.",
    screen: (
      <HomeScreen
        api={demoApi}
        user={DEMO_USER}
        queue={demoOfflineQueue(new Date())}
        persisted
        router={demoRouter(HOME)}
        onSignOut={ignore}
        onStarted={ignore}
      />
    ),
    highlight: byText("section", "saved on this phone"),
    offline: true,
  },
];

function workoutScreen(route: Route): ReactNode {
  return (
    <WorkoutScreen
      api={demoApi}
      workout={WORKOUT}
      userName={DEMO_USER.name}
      router={demoRouter(route)}
      pending={[]}
      onChange={ignore}
      onFinish={ignore}
      onDiscard={ignore}
      keepAwake={false}
    />
  );
}

// Shows a screen as if it had been opened, and goes nowhere: the frame is inert anyway
function demoRouter(route: Route): Router {
  return { route, open: ignore, close: ignore, replace: ignore };
}

// The first element matching the selector whose text includes the given one
function byText(selector: string, text: string): Find {
  return (screen) => [...screen.querySelectorAll(selector)].find((el) => el.textContent?.includes(text)) ?? null;
}

function ignore() {}
