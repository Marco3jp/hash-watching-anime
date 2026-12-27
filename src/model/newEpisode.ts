import { createEpisode, setEpisodeSource } from "./records.ts";
import type { Database, Episode, Season } from "./types.ts";

/**
 * /episodes/new の問い合わせから、シーズン未定の話を作る。
 * 拡張機能やブックマークレットなど、アプリの外から開かれる
 */
export interface NewEpisodeInput {
  title: string;
  label: string;
  /** 視聴ページでの作品名 */
  workTitle: string;
  url: string | null;
}

export function episodeInputOf(params: URLSearchParams): NewEpisodeInput {
  const text = (name: string) => (params.get(name) ?? "").replace(/\s+/g, " ").trim();
  return {
    title: text("title"),
    label: text("label"),
    workTitle: text("work"),
    url: watchUrlOf(params.get("url")),
  };
}

/**
 * 視聴ページの URL。同じ話かどうかを文字列で比べるので、同じ話を指す URL は1つの形に揃える。
 * http と https だけを通す。画面でリンクにするので、javascript: などは捨てる
 */
export function watchUrlOf(value: unknown): string | null {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return danimeUrl(url) ?? url.href;
}

/**
 * dアニメストアは、作品のページ（ci_pc、cd）も再生画面（sc_pc、sc_d_pc）も partId で話を指す。
 * 再生位置などが付いていても、再生画面の URL に揃える
 */
function danimeUrl(url: URL): string | null {
  if (url.hostname !== "animestore.docomo.ne.jp") return null;
  const partId = url.searchParams.get("partId");
  if (!partId) return null;
  return `https://animestore.docomo.ne.jp/animestore/sc_d_pc?partId=${encodeURIComponent(partId)}`;
}

export function findEpisodeBySource(db: Database, url: string | null): Episode | undefined {
  if (url === null) return undefined;
  return db.episodes.find((item) => item.source?.url === url);
}

export function startEpisode(db: Database, input: NewEpisodeInput): Episode {
  const episode = createEpisode(db, {
    seasonId: null,
    title: input.title,
    label: input.label,
    airedOn: null,
  });
  if (input.url !== null || input.workTitle) {
    setEpisodeSource(db, episode.id, { url: input.url, workTitle: input.workTitle });
  }
  return episode;
}

/** 手で作った話にも、後から視聴ページを付ける。空なら外す。URL として読めないものは入れない */
export function setWatchUrl(db: Database, episodeId: string, value: string): void {
  const source = db.episodes.find((item) => item.id === episodeId)?.source ?? null;
  const url = watchUrlOf(value);
  if (url === null && value.trim()) return;
  if (url === (source?.url ?? null)) return;
  const workTitle = source?.workTitle ?? "";
  setEpisodeSource(db, episodeId, url !== null || workTitle ? { url, workTitle } : null);
}

/**
 * 視聴ページでの作品名から、入れるシーズンの候補を出す。
 * 題名か別名が同じシーズンと、同じ作品名の話がもう入っているシーズン。
 * 配信の作品とシーズンの分け方は同じとは限らないので、勝手には入れない
 */
export function seasonCandidates(db: Database, workTitle: string): Season[] {
  const key = normalize(workTitle);
  if (!key) return [];
  const used = new Set(
    db.episodes
      .filter((item) => item.source && normalize(item.source.workTitle) === key)
      .map((item) => item.seasonId),
  );
  return db.seasons.filter(
    (season) =>
      used.has(season.id) ||
      [season.title, ...season.aliases].some((name) => normalize(name) === key),
  );
}

/** 全角と半角、大文字と小文字、空白の違いは同じとみなす */
function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/\s+/g, "");
}
