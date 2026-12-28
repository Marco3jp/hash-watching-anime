import { useSyncExternalStore } from "react";
import {
  STOPPED,
  durationOf,
  formatPosition,
  isUntouched,
  pause,
  play,
  positionOf,
  seek,
  type Clock,
} from "../model/playback.ts";
import { clockOfPlayer, type PlayerMessage, type PlayerState } from "../model/playerState.ts";
import type { Episode } from "../model/types.ts";

/**
 * 話ごとの時計。保存はしないが、本文のリンクで別のページへ行って戻っても数え続けるよう、
 * 画面の外に置く。再生できるのは一度に1話だけで、別の話を再生すると前の話は止める。
 */
const clocks = new Map<string, Clock>();
const listeners = new Set<() => void>();

/** 時計を合わせている再生画面 */
export interface Follow {
  playerId: number;
  duration: number | null;
}

/** 話ごとの視聴ページの URL。一度開いた話は、別のページへ行っている間も合わせ続ける */
const urls = new Map<string, string>();
const follows = new Map<string, Follow>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function set(episodeId: string, clock: Clock): void {
  if (clocks.get(episodeId) === clock) return;
  clocks.set(episodeId, clock);
  emit();
}

function emit(): void {
  for (const listener of listeners) listener();
}

function clockOf(episodeId: string): Clock {
  return clocks.get(episodeId) ?? STOPPED;
}

export function useClock(episodeId: string): Clock {
  return useSyncExternalStore(subscribe, () => clockOf(episodeId));
}

/** 再生画面に合わせている間はその画面。手で動かす時計なら undefined */
export function useFollow(episodeId: string): Follow | undefined {
  return useSyncExternalStore(subscribe, () => follows.get(episodeId));
}

export function watchPlayer(episodeId: string, url: string | null): void {
  if ((urls.get(episodeId) ?? null) === url) return;
  release(episodeId);
  if (url === null) urls.delete(episodeId);
  else urls.set(episodeId, url);
}

export function onPlayerMessage(message: PlayerMessage): void {
  if (message.type === "state") {
    follow(message.state);
  } else if (message.type === "gone") {
    for (const [id, item] of [...follows]) {
      if (item.playerId === message.playerId) release(id);
    }
  } else {
    // 閉じた知らせが届いていなかったときのため、返事に無い画面からは離れる
    const found = new Set(message.states.map((state) => state.playerId));
    for (const [id, item] of [...follows]) {
      if (urls.get(id) === message.url && !found.has(item.playerId)) release(id);
    }
    for (const state of message.states) follow(state);
  }
}

function follow(state: PlayerState): void {
  for (const [id, url] of urls) {
    const current = follows.get(id);
    if (url !== state.url) {
      // 次の話へ移った。前の話は、最後の位置で止めて手で動かす時計に戻す
      if (current?.playerId === state.playerId) release(id);
      continue;
    }
    // 同じ話を2画面で開いているときは、後から再生した方に合わせる
    if (current && current.playerId !== state.playerId && !state.playing) continue;
    if (current?.playerId !== state.playerId || current.duration !== state.duration) {
      follows.set(id, { playerId: state.playerId, duration: state.duration });
    }
    if (state.playing) pauseOthers(id);
    clocks.set(id, clockOfPlayer(state));
    emit();
  }
}

function release(episodeId: string): void {
  if (!follows.delete(episodeId)) return;
  clocks.set(episodeId, pause(clockOf(episodeId), Date.now(), Number.POSITIVE_INFINITY));
  emit();
}

/** 話の長さ。再生画面に合わせている間は、そちらが長ければそこまで数える */
export function limitOf(episode: Episode, follow: Follow | undefined): number {
  return Math.max(durationOf(episode), follow?.duration ?? 0);
}

export function playEpisode(episodeId: string, duration: number): void {
  pauseOthers(episodeId);
  set(episodeId, play(clockOf(episodeId), Date.now(), duration));
}

/** 再生画面に合わせている時計は、動画が進んでいる限り止めない */
function pauseOthers(episodeId: string): void {
  const now = Date.now();
  for (const [id, clock] of clocks) {
    if (id !== episodeId && clock.startedAt !== null && !follows.has(id)) {
      // 止める話の長さは分からないので、上限なしで止め、読むときに長さで切る
      set(id, pause(clock, now, Number.POSITIVE_INFINITY));
    }
  }
}

export function pauseEpisode(episodeId: string, duration: number): void {
  set(episodeId, pause(clockOf(episodeId), Date.now(), duration));
}

export function seekEpisode(episodeId: string, position: number, duration: number): void {
  set(episodeId, seek(clockOf(episodeId), position, Date.now(), duration));
}

/** 本文の行に入れる、いまの位置。一度も動かしていなければ null */
export function currentTime(episode: Episode): string | null {
  const clock = clockOf(episode.id);
  if (isUntouched(clock)) return null;
  return formatPosition(positionOf(clock, Date.now(), limitOf(episode, follows.get(episode.id))));
}
