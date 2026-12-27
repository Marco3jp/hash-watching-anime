import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { episodeInputOf, findEpisodeBySource, startEpisode } from "../../model/newEpisode.ts";
import { paths } from "../paths.ts";
import { useStore } from "../store.ts";

/** 開くと話を1本作り、その話のページへ移る。同じ視聴ページの話がもうあれば、作らずに開く */
export function NewEpisodePage() {
  const store = useStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // 開発中の StrictMode は effect を2度呼ぶので、2本作らないようにする
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const input = episodeInputOf(params);
    const episode =
      findEpisodeBySource(store.getSnapshot(), input.url) ??
      store.update((draft) => startEpisode(draft, input));
    // 戻るボタンでここに来て、また作らないように
    navigate(paths.episode(episode.id), { replace: true });
  }, [store, navigate, params]);

  return null;
}
