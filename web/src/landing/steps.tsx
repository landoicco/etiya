import type { ReactNode } from "react";
import { HomeScreen } from "@/app/HomeScreen";
import { HOME, type Router } from "@/app/router";
import { DEMO_USER, demoApi, demoQueue } from "./demo";

export interface Step {
  eyebrow: string;
  // A verb first, saying what the user does
  title: string;
  lead: string;
  // The app's own screen, with demo data
  screen: ReactNode;
  highlight?: string;
  focus?: string[];
  // Ticked off on "Let's start"
  recap?: boolean;
}

// The screens open nothing: the frame is inert, and this router goes nowhere
const DEMO_ROUTER: Router = { route: HOME, open: ignore, close: ignore, replace: ignore };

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
        router={DEMO_ROUTER}
        onSignOut={ignore}
        onStarted={ignore}
      />
    ),
    highlight: "footer button",
    focus: ["nav > button:first-child"],
  },
];

function ignore() {}
