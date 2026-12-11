import { describe, expect, it } from "vitest";
import { platformOf } from "./install";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const CHROME_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

describe("platformOf", () => {
  it("knows an iPhone, whatever its browser", () => {
    expect(platformOf(IPHONE, 5)).toBe("ios");
    expect(platformOf(CHROME_IPHONE, 5)).toBe("ios");
  });

  it("knows an iPad by its touch screen, since it asks for desktop pages", () => {
    expect(platformOf(IPAD, 5)).toBe("ios");
    expect(platformOf(IPAD, 0)).toBe("desktop");
  });

  it("knows Android", () => {
    expect(platformOf(ANDROID, 5)).toBe("android");
  });

  it("takes anything else for a computer", () => {
    expect(platformOf(LINUX, 0)).toBe("desktop");
  });
});
