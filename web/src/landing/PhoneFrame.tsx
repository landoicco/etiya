import { type ReactNode, useLayoutEffect, useRef } from "react";

interface Props {
  // The control the step is about, ringed; a CSS selector inside the screen
  highlight?: string;
  // Anything else that must stay in view when the phone is cropped
  focus?: string[];
  children: ReactNode;
}

// The phone is drawn at its real size, so the screen inside reads like the app
const WIDTH = 380;
const HEIGHT = 780;
// Below this width the frame is cropped around its highlight instead of scaled down whole
const NARROW = "(max-width: 767px)";
const FADE = 56;
// One array for every frame without focus, so the effect does not rerun on each render
const NONE: string[] = [];

// A real screen inside a phone frame, inert: on a phone it keeps a legible size and shows the
// part around its highlight, with the cut edges fading; on PC it scales to fit whole
export function PhoneFrame({ highlight, focus = NONE, children }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stageEl = stage.current;
    const boxEl = box.current;
    const phoneEl = phone.current;
    if (!stageEl || !boxEl || !phoneEl) {
      return;
    }

    // Set by hand, since the screen is a real component that knows nothing about the landing
    const ringed = highlight ? phoneEl.querySelector(highlight) : null;
    ringed?.setAttribute("data-highlight", "");
    const kept = [ringed, ...focus.map((selector) => phoneEl.querySelector(selector))].filter(
      (el): el is Element => el !== null,
    );

    function fit() {
      if (!stageEl || !boxEl || !phoneEl) {
        return;
      }
      const narrow = window.matchMedia(NARROW).matches;
      const scale = narrow
        ? Math.min(0.92, stageEl.clientWidth / WIDTH)
        : Math.min(stageEl.clientWidth / WIDTH, stageEl.clientHeight / HEIGHT, 1);
      const full = HEIGHT * scale;
      const shown = Math.min(full, stageEl.clientHeight);

      // Bottom by default, where the app keeps its actions
      let offset = full - shown;
      if (shown < full && kept.length > 0) {
        phoneEl.style.transform = `scale(${scale})`;
        const origin = phoneEl.getBoundingClientRect().top;
        const rects = kept.map((el) => el.getBoundingClientRect());
        const top = Math.min(...rects.map((rect) => rect.top)) - origin - 24;
        const bottom = Math.max(...rects.map((rect) => rect.bottom)) - origin + 24;
        // Centred when it fits; when it does not, its bottom wins
        const wanted = bottom - top <= shown ? (top + bottom) / 2 - shown / 2 : bottom - shown;
        offset = Math.max(0, Math.min(full - shown, wanted));
      }

      boxEl.style.width = `${WIDTH * scale}px`;
      boxEl.style.height = `${shown}px`;
      boxEl.style.maskImage = fade(offset > 1, offset < full - shown - 1);
      phoneEl.style.transform = `translateY(${-offset}px) scale(${scale})`;
    }

    fit();
    // The font changes every line's height once it loads
    void document.fonts.ready.then(fit);
    const observer = new ResizeObserver(fit);
    observer.observe(stageEl);
    return () => {
      observer.disconnect();
      ringed?.removeAttribute("data-highlight");
    };
  }, [highlight, focus]);

  return (
    <div ref={stage} className="flex min-h-0 justify-center overflow-hidden md:h-full md:items-center">
      <div ref={box} className="relative shrink-0 overflow-hidden">
        <div
          ref={phone}
          className="absolute top-0 left-0 origin-top-left rounded-[54px] bg-bezel p-2.5 shadow-[0_30px_60px_rgb(0_0_0/0.18)]"
          style={{ width: WIDTH, height: HEIGHT }}
        >
          <div
            inert
            aria-hidden
            className="flex h-full flex-col overflow-hidden rounded-[44px] bg-surface select-none"
          >
            <StatusBar />
            {/* The app's screens fill the window and pad for the notch; here the frame does both */}
            <div className="relative min-h-0 flex-1 [&_main]:min-h-full [&_main]:px-5 [&_main]:pt-3 [&_main]:pb-6.5">
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusBar() {
  return (
    <div className="flex h-11 shrink-0 items-center justify-between px-7.5 pt-1.5 text-sm font-semibold">
      <span>9:41</span>
      <span className="h-7 w-24 rounded-full bg-black" />
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-4 rounded-xs bg-current" />
        <span className="h-3 w-5.5 rounded-[3px] bg-current" />
      </span>
    </div>
  );
}

function fade(top: boolean, bottom: boolean): string {
  if (!top && !bottom) {
    return "";
  }
  const start = top ? `transparent, #000 ${FADE}px` : "#000";
  const end = bottom ? `#000 calc(100% - ${FADE}px), transparent` : "#000";
  return `linear-gradient(to bottom, ${start}, ${end})`;
}
