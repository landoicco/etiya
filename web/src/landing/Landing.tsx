import { QueryClientProvider } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { AboutScreen } from "@/app/AboutScreen";
import type { Router } from "@/app/router";
import type { Auth, User } from "@/auth/auth";
import { LoginScreen } from "@/auth/LoginScreen";
import { Barbell } from "@/ui/Barbell";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { demoQueryClient } from "./demo";
import { InstallSlide } from "./InstallSlide";
import { isInstalled } from "./install";
import { PhoneFrame } from "./PhoneFrame";
import { Slide } from "./Slide";
import { STEPS } from "./steps";

interface Props {
  auth: Auth;
  router: Router;
  onSignedIn: (user: User) => void;
}

// What a visitor without a session sees: a carousel that teaches the app on its own screens,
// with Sign in always in reach. About keeps its own URL; signing in, like before, does not
export function Landing({ auth, router, onSignedIn }: Props) {
  const [signingIn, setSigningIn] = useState(false);
  const [demo] = useState(() => demoQueryClient(new Date()));
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  // For the resize observer, which outlives the render that set it up
  const current = useRef(index);
  // Where a smooth scroll started by an arrow or a dot is headed, until it gets there
  const heading = useRef<number | null>(null);
  const [installed] = useState(isInstalled);
  const showing = !signingIn && router.route.name !== "about";
  // The steps, how to install unless it already is, then "Let's start"
  const count = STEPS.length + (installed ? 0 : 1) + 1;
  const atLast = index === count - 1;

  const go = useCallback(
    (next: number) => {
      const target = Math.max(0, Math.min(count - 1, next));
      heading.current = target;
      track.current?.scrollTo({ left: target * track.current.clientWidth, behavior: "smooth" });
      setIndex(target);
    },
    [count],
  );

  useEffect(() => {
    current.current = index;
  }, [index]);

  // Back on the step it was on whenever the carousel mounts, after sign-in or About, and on it
  // again after a resize
  const attachTrack = useCallback((el: HTMLDivElement) => {
    track.current = el;
    const keep = () => {
      el.scrollLeft = current.current * el.clientWidth;
    };
    keep();
    const observer = new ResizeObserver(keep);
    observer.observe(el);
    return () => {
      observer.disconnect();
      track.current = null;
    };
  }, []);

  useEffect(() => {
    if (!showing) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") {
        go(index + 1);
      } else if (event.key === "ArrowLeft") {
        go(index - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showing, index, go]);

  if (router.route.name === "about") {
    return <AboutScreen router={router} />;
  }

  if (signingIn) {
    return <LoginScreen auth={auth} onSignedIn={onSignedIn} onBack={() => setSigningIn(false)} />;
  }

  const signIn = () => setSigningIn(true);

  return (
    <main className="flex h-dvh flex-col">
      <header className="safe-x flex items-center justify-between gap-3 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5 md:px-10 md:pt-6 md:pb-2">
        <div className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
          <span className="grid size-9 place-items-center rounded-[11px] bg-brasa text-on-accent shadow-glow">
            <Barbell className="size-7" />
          </span>
          Etiya
        </div>
        <SignInButton onClick={signIn} hidden={atLast} className="max-md:hidden" />
      </header>

      <QueryClientProvider client={demo}>
        <div
          ref={attachTrack}
          onScroll={(event) => {
            const el = event.currentTarget;
            const shown = Math.round(el.scrollLeft / el.clientWidth);
            // The steps a smooth scroll passes through are not where it is going
            if (heading.current !== null) {
              if (shown === heading.current) {
                heading.current = null;
              }
              return;
            }
            if (shown !== index) {
              setIndex(shown);
            }
          }}
          // A swipe or a wheel takes over from an arrow's scroll
          onPointerDown={() => {
            heading.current = null;
          }}
          onWheel={() => {
            heading.current = null;
          }}
          className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
        >
          {STEPS.map((step) => (
            <Slide
              key={step.title}
              eyebrow={step.eyebrow}
              title={step.title}
              lead={step.lead}
              stage={
                <PhoneFrame highlight={step.highlight} focus={step.focus} offline={step.offline}>
                  {step.screen}
                </PhoneFrame>
              }
            />
          ))}
          {!installed && <InstallSlide />}
          <LetsStart onSignIn={signIn} onAbout={() => router.open({ name: "about" })} />
        </div>
      </QueryClientProvider>

      <footer className="flex items-center justify-between gap-4 px-5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:justify-center md:px-10 md:pt-2 md:pb-7">
        <nav className="flex items-center gap-4" aria-label="Steps">
          <Arrow label="Previous" onClick={() => go(index - 1)} disabled={index === 0}>
            ‹
          </Arrow>
          <div className="flex gap-2">
            {Array.from({ length: count }, (_, dot) => (
              <button
                key={dot}
                type="button"
                aria-label={`Go to step ${dot + 1}`}
                aria-current={dot === index}
                onClick={() => go(dot)}
                className="h-2 w-2 rounded-full bg-line transition-[width,background-color] aria-[current=true]:w-6 aria-[current=true]:bg-accent"
              />
            ))}
          </div>
          <Arrow label="Next" onClick={() => go(index + 1)} disabled={atLast}>
            ›
          </Arrow>
        </nav>
        <SignInButton onClick={signIn} hidden={atLast} className="md:hidden" />
      </footer>
    </main>
  );
}

// What the carousel taught, ticked off, and the two ways out
function LetsStart({ onSignIn, onAbout }: { onSignIn: () => void; onAbout: () => void }) {
  const learned = STEPS.filter((step) => step.recap);

  return (
    <section className="flex min-w-0 flex-[0_0_100%] snap-start snap-always items-center justify-center px-5 pb-2 md:px-10">
      <div className="w-full max-w-[520px] rounded-card border border-line bg-raised px-6 pt-7 pb-6 shadow-card md:p-10">
        <p className="text-xs font-bold tracking-wider text-accent-ink uppercase">You're all set</p>
        <h2 className="mt-1.5 text-[40px] leading-none font-extrabold tracking-tight md:text-[52px]">
          Let's start
        </h2>
        {learned.length > 0 && (
          <ul className="mt-5.5 grid gap-1">
            {learned.map((step) => (
              <li
                key={step.title}
                className="flex items-center gap-3 py-2.5 text-[17px] font-semibold not-first:border-t not-first:border-line"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brasa text-on-accent">
                  <Icon name="check" className="size-4.5" />
                </span>
                {step.title}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6 grid gap-1.5">
          <Button onClick={onSignIn}>Sign in</Button>
          <button
            type="button"
            onClick={onAbout}
            className="flex h-12 items-center justify-center gap-2 font-semibold text-accent-ink"
          >
            <Icon name="info" />
            About Etiya
          </button>
        </div>
      </div>
    </section>
  );
}

function SignInButton({ onClick, hidden, className }: { onClick: () => void; hidden: boolean; className: string }) {
  // On "Let's start" its own Sign in takes over; invisible rather than gone, so nothing shifts
  return (
    <Button
      onClick={onClick}
      tabIndex={hidden ? -1 : undefined}
      // The ! wins over the primary variant's full-width, 64px-high button
      className={`h-13! w-auto! px-7.5! text-base! md:h-12! md:px-7! ${hidden ? "invisible" : ""} ${className}`}
    >
      Sign in
    </Button>
  );
}

function Arrow({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-11 place-items-center rounded-full border border-line bg-raised text-[22px] leading-none disabled:opacity-35 max-md:hidden"
    >
      {children}
    </button>
  );
}
