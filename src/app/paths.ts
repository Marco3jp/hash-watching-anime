import type { Database, Page, SeasonUnit } from "../model/types.ts";
import { openSeason } from "../model/views.ts";

export const paths = {
  home: "/",
  search: (text: string) => `/search?text=${encodeURIComponent(text)}`,
  settings: "/settings",
  series: (id: string) => `/series/${id}`,
  season: (id: string) => `/seasons/${id}`,
  newEpisode: "/episodes/new",
  episode: (id: string) => `/episodes/${id}`,
  character: (id: string) => `/characters/${id}`,
  term: (id: string) => `/terms/${id}`,
};

/** シーズンへのリンクは openSeason に従う。single で話が1本なら、その話を開く */
export function pathOf(db: Database, page: Page): string {
  if (page.kind === "episode") return paths.episode(page.id);
  if (page.kind === "character") return paths.character(page.id);
  if (page.kind === "term") return paths.term(page.id);
  if (page.kind === "series") return paths.series(page.id);
  const target = openSeason(db, page.id);
  return target.kind === "episode"
    ? paths.episode(target.id)
    : paths.season(target.id);
}

export const kindLabel: Record<Page["kind"], string> = {
  series: "シリーズ",
  season: "シーズン",
  episode: "話",
  character: "キャラクター",
  term: "用語",
};

export const unitLabel: Record<SeasonUnit, string> = {
  serial: "複数話",
  single: "劇場版・単発",
};

/**
 * シリーズ名とシーズン名は、実況のハッシュタグのように # を付けて出す。保存する題名には付けない。
 * 題名が # で始まっていれば、重ねて付けない
 */
export function hashName(page: Pick<Page, "title">): string {
  return /^[#＃]/.test(page.title) ? page.title : `#${page.title}`;
}

/** 話は「第1話 題名」。話数も題名も空なら「題名なし」。シリーズとシーズンは「#題名」。キャラクターと用語は題名だけ */
export function pageName(page: Page): string {
  if (page.kind === "series" || page.kind === "season") return hashName(page);
  if (page.kind !== "episode") return page.title;
  return [page.label, page.title].filter(Boolean).join(" ") || "題名なし";
}

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

/** YYYY-MM-DD の曜日。「水」 */
export function weekdayOf(date: string): string {
  return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
}

/** YYYY-MM-DD を「2012/10/03(水)」に */
export function dateLabel(date: string): string {
  return `${date.replaceAll("-", "/")}(${weekdayOf(date)})`;
}
