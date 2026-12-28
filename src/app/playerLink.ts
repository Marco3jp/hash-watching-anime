import { useEffect } from "react";
import { parsePlayerMessage, playerChannel } from "../model/playerState.ts";
import type { Episode } from "../model/types.ts";
import { onPlayerMessage, watchPlayer } from "./playback.ts";

if (typeof window !== "undefined") {
  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const message = parsePlayerMessage(event.data);
    if (message) onPlayerMessage(message);
  });
}

/**
 * 話の視聴ページが再生中なら、時計をその動画に合わせる。拡張機能が無ければ何も起きない。
 * 状態は変わるたびに届く。開いたときと、タブに戻ったときは、いまの状態を聞く
 */
export function useFollowPlayer(episode: Episode): void {
  const { id } = episode;
  const url = episode.source?.url ?? null;
  useEffect(() => {
    watchPlayer(id, url);
    if (url === null) return;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      window.postMessage({ channel: playerChannel, to: "extension", url }, window.location.origin);
    };
    window.postMessage({ channel: playerChannel, to: "extension", url }, window.location.origin);
    document.addEventListener("visibilitychange", ask);
    return () => document.removeEventListener("visibilitychange", ask);
  }, [id, url]);
}
