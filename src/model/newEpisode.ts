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
    url: webUrl(params.get("url")),
  };
}

/** http と https だけを通す。画面でリンクにするので、javascript: などは捨てる */
export function webUrl(value: unknown): string | null {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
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
