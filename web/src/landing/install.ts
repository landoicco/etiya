// The phone the install step opens on; the visitor can switch it. "desktop" still shows a
// phone's steps, under "Made for your phone"
export type Platform = "ios" | "android" | "desktop";

// iPadOS asks for desktop pages, so an iPad only tells itself apart by its touch screen
export function platformOf(userAgent: string, touchPoints: number): Platform {
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) {
    return "ios";
  }
  return /Android/.test(userAgent) ? "android" : "desktop";
}

// Opened from its home screen icon, so there is nothing left to install
export function isInstalled(): boolean {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standalone || window.matchMedia("(display-mode: standalone)").matches;
}
