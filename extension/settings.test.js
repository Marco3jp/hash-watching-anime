import { describe, expect, it } from "vitest";
import { appUrlOf, defaultAppUrl } from "./settings.js";

describe("appUrlOf", () => {
  it("末尾の / を揃え、問い合わせは外す", () => {
    expect(appUrlOf("http://localhost:43123")).toBe("http://localhost:43123/");
    expect(appUrlOf(" https://example.com/app?x=1#y ")).toBe("https://example.com/app/");
    expect(appUrlOf(defaultAppUrl)).toBe(defaultAppUrl);
  });

  it("空なら初めの値に戻す", () => {
    expect(appUrlOf(" ")).toBe(defaultAppUrl);
  });

  it("http と https の URL だけを通す", () => {
    expect(appUrlOf("localhost:43123")).toBeNull();
    expect(appUrlOf("javascript:alert(1)")).toBeNull();
    expect(appUrlOf("メモ")).toBeNull();
  });
});
