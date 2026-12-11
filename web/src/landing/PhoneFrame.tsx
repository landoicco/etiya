import { type ReactNode, useLayoutEffect, useRef } from "react";

// Finds an element of the screen, which is a real component that knows nothing about the landing
export type Find = (screen: Element) => Element | null;

interface Props {
  // The control the step is about, ringed
  highlight?: Find;
  // Anything else that must stay in view when the phone is cropped
  focus?: Find[];
  // "No signal" in the status bar
  offline?: boolean;
  children: ReactNode;
}

// The phone is drawn at its real size, so the screen inside reads like the app
const WIDTH = 380;
const HEIGHT = 780;
// Below this width the frame is cropped around its highlight instead of scaled down whole
const NARROW = "(max-width: 767px)";
const FADE = 56;
// Room left under the whole phone on PC, so its shadow is not cut by the carousel
const SHADOW = 64;
// How far the ring stands off the highlighted element, its 3px line included
const RING = 7;
// For an element with square corners, like a list item around a card
const ROUNDED = 14;
// One array for every frame without focus, so the effect does not rerun on each render
const NONE: Find[] = [];

// A real screen inside a phone frame, inert: on a phone it keeps a legible size and shows the
// part around its highlight, with the cut edges fading; on PC it scales to fit whole
export function PhoneFrame({ highlight, focus = NONE, offline = false, children }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stageEl = stage.current;
    const boxEl = box.current;
    const phoneEl = phone.current;
    const screenEl = screen.current;
    if (!stageEl || !boxEl || !phoneEl || !screenEl) {
      return;
    }

    let ringed: Element | null = null;
    let kept: Element[] = [];

    // Again whenever the screen changes, since some of it renders after loading
    function find() {
      if (!screenEl) {
        return;
      }
      ringed = highlight?.(screenEl) ?? null;
      kept = [ringed, ...focus.map((pick) => pick(screenEl))].filter((el): el is Element => el !== null);
    }

    // Drawn over the screen rather than on the element, so no scrolling list cuts it, and
    // rounded even when the element itself is square
    function ring() {
      const ringEl = ringRef.current;
      if (!ringEl || !screenEl) {
        return;
      }
      ringEl.hidden = ringed === null;
      if (!ringed) {
        return;
      }
      const area = screenEl.getBoundingClientRect();
      const rect = ringed.getBoundingClientRect();
      // Rects come scaled with the phone; the ring is placed in the screen's own pixels
      const scale = area.width / screenEl.offsetWidth;
      ringEl.style.left = `${(rect.left - area.left) / scale - RING}px`;
      ringEl.style.top = `${(rect.top - area.top) / scale - RING}px`;
      ringEl.style.width = `${rect.width / scale + 2 * RING}px`;
      ringEl.style.height = `${rect.height / scale + 2 * RING}px`;
      ringEl.style.borderRadius = `${radiusOf(ringed) + RING}px`;
    }

    function fit() {
      if (!stageEl || !boxEl || !phoneEl) {
        return;
      }
      const narrow = window.matchMedia(NARROW).matches;
      const scale = narrow
        ? Math.min(0.92, stageEl.clientWidth / WIDTH)
        : Math.min(stageEl.clientWidth / WIDTH, (stageEl.clientHeight - SHADOW) / HEIGHT, 1);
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
      ring();
    }

    find();
    fit();
    // The font changes every line's height once it loads
    void document.fonts.ready.then(fit);
    const resizes = new ResizeObserver(fit);
    resizes.observe(stageEl);
    const changes = new MutationObserver(() => {
      find();
      fit();
    });
    changes.observe(screenEl, { childList: true, subtree: true });
    return () => {
      resizes.disconnect();
      changes.disconnect();
    };
  }, [highlight, focus]);

  return (
    // Clipped only on a phone, where the frame is cropped: on PC that would square off its shadow
    <div ref={stage} className="flex min-h-0 justify-center max-md:overflow-hidden md:h-full md:items-center">
      <div ref={box} className="relative shrink-0 max-md:overflow-hidden">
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
            <StatusBar offline={offline} />
            {/* The transform makes this the box the app's fixed sheets fill, instead of the
                window; index.css fits the app's dvh and safe-area sizes to it */}
            <div
              ref={screen}
              data-phone-screen
              className="relative min-h-0 flex-1"
              style={{ transform: "translateZ(0)" }}
            >
              {children}
              <div ref={ringRef} hidden data-ring className="pointer-events-none absolute z-30" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusBar({ offline }: { offline: boolean }) {
  return (
    <div className="flex h-11 shrink-0 items-center justify-between px-7.5 pt-1.5 text-sm font-semibold">
      <span>9:41</span>
      <span className="h-7 w-24 rounded-full bg-black" />
      {offline ? (
        <span className="text-[11px] font-bold">No signal</span>
      ) : (
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-xs bg-current" />
          <span className="h-3 w-5.5 rounded-[3px] bg-current" />
        </span>
      )}
    </div>
  );
}

// The element's corner radius, or its first child's when it is only a wrapper
function radiusOf(el: Element): number {
  const own = Number.parseFloat(getComputedStyle(el).borderTopLeftRadius);
  const child = el.firstElementChild;
  const inner = child ? Number.parseFloat(getComputedStyle(child).borderTopLeftRadius) : 0;
  return own || inner || ROUNDED;
}

function fade(top: boolean, bottom: boolean): string {
  if (!top && !bottom) {
    return "";
  }
  const start = top ? `transparent, #000 ${FADE}px` : "#000";
  const end = bottom ? `#000 calc(100% - ${FADE}px), transparent` : "#000";
  return `linear-gradient(to bottom, ${start}, ${end})`;
}
