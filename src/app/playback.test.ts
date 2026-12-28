import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEpisode, emptyDatabase } from "../model/records.ts";
import type { PlayerState } from "../model/playerState.ts";
import { currentTime, onPlayerMessage, pauseEpisode, playEpisode, watchPlayer } from "./playback.ts";

const urlOf = (part: number) =>
  `https://animestore.docomo.ne.jp/animestore/sc_d_pc?partId=${part}`;

function episode(url: string | null) {
  const made = createEpisode(emptyDatabase(), {
    seasonId: null,
    title: "",
    label: "",
    airedOn: null,
  });
  watchPlayer(made.id, url);
  return made;
}

function state(patch: Partial<PlayerState>): void {
  onPlayerMessage({
    type: "state",
    state: {
      playerId: 1,
      url: urlOf(1),
      position: 0,
      playing: true,
      rate: 1,
      duration: 1421,
      at: Date.now(),
      ...patch,
    },
  });
}

let part = 100;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-29T00:00:00Z") });
  part += 1;
});
afterEach(() => {
  onPlayerMessage({ type: "gone", playerId: 1 });
  onPlayerMessage({ type: "gone", playerId: 2 });
  vi.useRealTimers();
});

describe("再生画面に合わせる時計", () => {
  it("動画の位置と速さについていき、止まれば止まる", () => {
    const url = urlOf(part);
    const target = episode(url);
    expect(currentTime(target)).toBeNull();
    state({ url, position: 60, rate: 2 });
    vi.advanceTimersByTime(10_000);
    expect(currentTime(target)).toBe("1:20");
    state({ url, position: 80, playing: false });
    vi.advanceTimersByTime(10_000);
    expect(currentTime(target)).toBe("1:20");
  });

  it("シークした先へ移る。前にも後ろにも、止めたままでも", () => {
    const url = urlOf(part);
    const target = episode(url);
    state({ url, position: 600 });
    state({ url, position: 1200 });
    expect(currentTime(target)).toBe("20:00");
    state({ url, position: 30, playing: false });
    vi.advanceTimersByTime(5000);
    expect(currentTime(target)).toBe("0:30");
  });

  it("次の話へ移るか画面が閉じたら、最後の位置で止めて手で動かせる", () => {
    const url = urlOf(part);
    const target = episode(url);
    state({ url, position: 100, rate: 2 });
    vi.advanceTimersByTime(5000);
    state({ url: urlOf(9999), position: 0 });
    vi.advanceTimersByTime(5000);
    expect(currentTime(target)).toBe("1:50");
    playEpisode(target.id, 1440);
    vi.advanceTimersByTime(5000);
    expect(currentTime(target)).toBe("1:55");
    pauseEpisode(target.id, 1440);
  });

  it("2画面で開いていれば、後から再生した方に合わせる", () => {
    const url = urlOf(part);
    const target = episode(url);
    state({ url, position: 100 });
    state({ url, playerId: 2, position: 500, playing: false });
    expect(currentTime(target)).toBe("1:40");
    state({ url, playerId: 2, position: 500 });
    expect(currentTime(target)).toBe("8:20");
    onPlayerMessage({ type: "gone", playerId: 1 });
    vi.advanceTimersByTime(1000);
    expect(currentTime(target)).toBe("8:21");
  });

  it("聞いた返事に無ければ離れる", () => {
    const url = urlOf(part);
    const target = episode(url);
    state({ url, position: 100 });
    onPlayerMessage({ type: "answer", url, states: [] });
    vi.advanceTimersByTime(5000);
    expect(currentTime(target)).toBe("1:40");
  });

  it("視聴ページの違う話と、視聴ページの無い話は動かさない", () => {
    const other = episode(urlOf(part + 1000));
    const none = episode(null);
    state({ url: urlOf(part), position: 100 });
    expect(currentTime(other)).toBeNull();
    expect(currentTime(none)).toBeNull();
  });

  it("24:00 より長い動画でも、長さで止まらない", () => {
    const url = urlOf(part);
    const target = episode(url);
    state({ url, position: 5000, duration: 5700 });
    expect(currentTime(target)).toBe("1:23:20");
  });
});
