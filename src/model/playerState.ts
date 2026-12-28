import { watchUrlOf } from "./newEpisode.ts";
import type { Clock } from "./playback.ts";

/** 拡張機能が伝える、再生画面の動画の状態 */
export interface PlayerState {
  /** 再生画面のタブ。同じ話を2画面で開いているときに見分ける */
  playerId: number;
  url: string;
  /** at の時点の位置。秒 */
  position: number;
  /** 映像が進んでいるか。読み込みやシークで待っている間は false */
  playing: boolean;
  rate: number;
  duration: number | null;
  /** 読み取った現実の時刻。ミリ秒 */
  at: number;
}

export type PlayerMessage =
  | { type: "state"; state: PlayerState }
  /** 再生画面が閉じたか、別のページへ移った */
  | { type: "gone"; playerId: number }
  /** ページから聞いたときの返事。その話を再生している画面が無ければ空 */
  | { type: "answer"; url: string; states: PlayerState[] };

/** 拡張機能とページの間の postMessage の印。extension/bridge.js と同じ文字列にする */
export const playerChannel = "hash-watching-anime:player";

/** postMessage は誰でも送れるので、形を確かめてから使う。読めなければ null */
export function parsePlayerMessage(data: unknown): PlayerMessage | null {
  const message = data as { channel?: unknown; to?: unknown; body?: Record<string, unknown> } | null;
  if (message?.channel !== playerChannel || message.to !== "page" || !message.body) return null;
  const { type, state, playerId, url, states } = message.body;
  if (type === "state") {
    const parsed = parseState(state);
    return parsed && { type, state: parsed };
  }
  if (type === "gone" && typeof playerId === "number") return { type, playerId };
  if (type === "answer" && typeof url === "string" && Array.isArray(states)) {
    return { type, url, states: states.flatMap((item) => parseState(item) ?? []) };
  }
  return null;
}

function parseState(value: unknown): PlayerState | null {
  const state = value as Partial<PlayerState> | null;
  const url = watchUrlOf(state?.url);
  if (!state || url === null) return null;
  const { playerId, position, playing, rate, duration, at } = state;
  if (typeof playerId !== "number" || typeof playing !== "boolean") return null;
  if (!isAmount(position) || !isAmount(rate) || rate === 0 || !isAmount(at)) return null;
  return {
    playerId,
    url,
    position,
    playing,
    rate,
    duration: isAmount(duration) && duration > 0 ? duration : null,
    at,
  };
}

function isAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function clockOfPlayer(state: PlayerState): Clock {
  return { base: state.position, startedAt: state.playing ? state.at : null, rate: state.rate };
}
