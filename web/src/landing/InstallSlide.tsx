import { type ReactNode, useState } from "react";
import { Barbell } from "@/ui/Barbell";
import { platformOf } from "./install";
import { type Find, PhoneFrame } from "./PhoneFrame";
import { Slide } from "./Slide";

type Phone = "ios" | "android";

// Glyphs for the browser's own menus, neutral on purpose: a hint of each, not a copy
const GLYPHS = {
  share: "M12 3v12M8 7l4-4 4 4M6 11H5v9h14v-9h-1",
  addHome: "M5 4h14v16H5zM12 8v8M8 12h8",
  menu: "M12 5h.01M12 12h.01M12 19h.01",
  install: "M12 4v11M8 11l4 4 4-4M5 20h14",
  copy: "M8 8h11v12H8zM5 16V4h11",
  list: "M4 6h16M4 12h16M4 18h10",
  bookmark: "M6 4h12v17l-6-4-6 4z",
};

// Defined once, so the frame does not look for them again on every render
const IOS_ROW = osRow("Add to Home Screen");
const ANDROID_ROW = osRow("Install app");

// How to put the app on the home screen, for the phone this is, or the visitor's pick. Every
// iPhone browser shares through the same sheet, and every Android one has an install entry in
// its menu, so the steps go by phone rather than by browser
export function InstallSlide() {
  const [platform] = useState(() => platformOf(navigator.userAgent, navigator.maxTouchPoints));
  const [phone, setPhone] = useState<Phone>(platform === "android" ? "android" : "ios");
  const desktop = platform === "desktop";

  return (
    <Slide
      eyebrow="Last step"
      title={desktop ? "Made for your phone" : "Put it on your home screen"}
      lead={
        desktop ? (
          <>
            Etiya goes with you to the gym. Open <b className="text-ink">{window.location.host}</b> on your
            phone, then:
          </>
        ) : (
          "Etiya opens like an app, full screen, and keeps your workouts safe on the phone."
        )
      }
      details={<Steps steps={phone === "ios" ? IOS_STEPS : ANDROID_STEPS} />}
      stage={
        <div className="flex min-h-0 flex-col items-center gap-3 md:h-full md:justify-center">
          <div role="tablist" className="flex w-60 shrink-0 gap-1 rounded-btn border border-line bg-surface p-1">
            <Tab label="iPhone" selected={phone === "ios"} onSelect={() => setPhone("ios")} />
            <Tab label="Android" selected={phone === "android"} onSelect={() => setPhone("android")} />
          </div>
          <div className="grid min-h-0 w-full flex-1 grid-rows-[minmax(0,1fr)]">
            {phone === "ios" ? (
              <PhoneFrame key="ios" highlight={IOS_ROW}>
                <Behind />
                <div className="absolute inset-x-2 bottom-2 z-10 overflow-hidden rounded-[20px] bg-raised shadow-[0_10px_40px_rgb(0_0_0/0.3)]">
                  <OsRow label="Copy" glyph="copy" />
                  <OsRow label="Add to Reading List" glyph="list" />
                  <OsRow label="Add to Home Screen" glyph="addHome" />
                  <OsRow label="Add Bookmark" glyph="bookmark" />
                </div>
              </PhoneFrame>
            ) : (
              <PhoneFrame key="android" highlight={ANDROID_ROW}>
                <Behind />
                <div className="absolute top-2 right-2 z-10 w-60 overflow-hidden rounded-[20px] bg-raised shadow-[0_10px_40px_rgb(0_0_0/0.3)]">
                  <OsRow label="New tab" />
                  <OsRow label="Bookmarks" />
                  <OsRow label="Install app" glyph="install" />
                  <OsRow label="Settings" />
                </div>
              </PhoneFrame>
            )}
          </div>
        </div>
      }
    />
  );
}

const IOS_STEPS: ReactNode[] = [
  <>
    Tap Share <Glyph name="share" inline />, in Safari's toolbar or Chrome's address bar
  </>,
  <>
    Choose <b>Add to Home Screen</b>
  </>,
  "Open Etiya from its new icon and sign in",
];

const ANDROID_STEPS: ReactNode[] = [
  <>
    Open the browser menu <Glyph name="menu" inline />
  </>,
  <>
    Choose <b>Install app</b> or <b>Add to Home screen</b>
  </>,
  "Open Etiya from its new icon and sign in",
];

function Steps({ steps }: { steps: ReactNode[] }) {
  return (
    <ol className="mt-2.5 grid gap-1.5 text-sm leading-snug md:mt-3.5 md:gap-2.5 md:text-[17px]">
      {steps.map((step, index) => (
        // oxlint-disable-next-line react/no-array-index-key
        <li key={index} className="flex items-baseline gap-2.5">
          <span className="grid size-5.5 shrink-0 -translate-y-px place-items-center rounded-full bg-soft text-xs font-bold text-accent-ink">
            {index + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

function Tab({ label, selected, onSelect }: { label: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onSelect}
      className={`h-10 flex-1 rounded-[14px] text-sm font-bold ${selected ? "bg-raised text-ink shadow-sm" : "text-muted"}`}
    >
      {label}
    </button>
  );
}

// This very page behind the browser's menu, dimmed
function Behind() {
  return (
    <>
      <div className="px-5 pt-5">
        <div className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
          <span className="grid size-9 place-items-center rounded-[11px] bg-brasa text-on-accent">
            <Barbell className="size-7" />
          </span>
          Etiya
        </div>
        <p className="mt-6 text-[28px] leading-[1.1] font-extrabold tracking-tight">Add it to your home screen</p>
      </div>
      <div className="absolute inset-0 bg-scrim" />
    </>
  );
}

function OsRow({ label, glyph }: { label: string; glyph?: keyof typeof GLYPHS }) {
  return (
    <div data-os-row className="flex items-center justify-between border-line px-4.5 py-3.75 not-first:border-t">
      {label}
      {glyph && <Glyph name={glyph} />}
    </div>
  );
}

function Glyph({ name, inline = false }: { name: keyof typeof GLYPHS; inline?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "menu" ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={inline ? "inline size-4.5 -translate-y-px align-middle text-accent-ink" : "size-5.5 text-muted"}
    >
      <path d={GLYPHS[name]} />
    </svg>
  );
}

function osRow(label: string): Find {
  return (screen) => [...screen.querySelectorAll("[data-os-row]")].find((row) => row.textContent === label) ?? null;
}
