import { describe, expect, it } from "vitest";
import { parsePlayerMessage, playerChannel } from "./playerState.ts";

const state = {
  playerId: 1,
  url: "https://animestore.docomo.ne.jp/animestore/sc_d_pc?partId=1",
  position: 1.5,
  playing: true,
  rate: 1,
  duration: 1421.08,
  at: 1000,
};
const wrap = (body: unknown) => ({ channel: playerChannel, to: "page", body });

describe("parsePlayerMessage", () => {
  it("拡張機能からの知らせを読む", () => {
    expect(parsePlayerMessage(wrap({ type: "state", state }))).toEqual({ type: "state", state });
    expect(parsePlayerMessage(wrap({ type: "gone", playerId: 1 }))).toEqual({
      type: "gone",
      playerId: 1,
    });
  });

  it("形の違うものは読まない", () => {
    expect(parsePlayerMessage(null)).toBeNull();
    expect(parsePlayerMessage("text")).toBeNull();
    expect(parsePlayerMessage({ type: "state", state })).toBeNull();
    for (const bad of [{ position: Number.NaN }, { rate: 0 }, { url: "javascript:1" }, { at: "1" }]) {
      expect(parsePlayerMessage(wrap({ type: "state", state: { ...state, ...bad } }))).toBeNull();
    }
  });
});
