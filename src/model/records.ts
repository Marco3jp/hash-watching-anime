import { episodeNumberOf } from "./episodeNumber.ts";
import type {
  Appearance,
  Character,
  Database,
  Deletion,
  Episode,
  EpisodeSource,
  MemoBlock,
  MemoBody,
  Page,
  Season,
  SeasonCharacter,
  SeasonUnit,
  Series,
  SeriesSeason,
  SeasonTerm,
  Term,
} from "./types.ts";

/**
 * Database を直接書き換える。画面側は複製してから呼ぶ。
 * 先にページを作り、返った id を紐づけ先へ入れる。
 */

function now(): string {
  return new Date().toISOString();
}

export function emptyDatabase(): Database {
  return { series: [], seasons: [], episodes: [], characters: [], terms: [], deleted: [] };
}

export function createSeries(
  db: Database,
  input: { title: string; aliases?: string[]; blocks?: MemoBlock[] },
): Series {
  const stamp = now();
  const title = input.title.trim();
  const series: Series = {
    id: crypto.randomUUID(),
    kind: "series",
    title,
    aliases: cleanAliases(title, input.aliases ?? []),
    body: { blocks: input.blocks ?? [] },
    seasons: [],
    createdAt: stamp,
    updatedAt: stamp,
  };
  db.series.push(series);
  return series;
}

export function createSeason(
  db: Database,
  input: {
    title: string;
    aliases?: string[];
    unit: SeasonUnit;
    blocks?: MemoBlock[];
  },
): Season {
  const stamp = now();
  const title = input.title.trim();
  const season: Season = {
    id: crypto.randomUUID(),
    kind: "season",
    title,
    aliases: cleanAliases(title, input.aliases ?? []),
    body: { blocks: input.blocks ?? [] },
    unit: input.unit,
    characters: [],
    terms: [],
    createdAt: stamp,
    updatedAt: stamp,
  };
  db.seasons.push(season);
  return season;
}

export function createEpisode(
  db: Database,
  input: {
    /** null はシーズン未定 */
    seasonId: string | null;
    title: string;
    label: string;
    sortKey?: number;
    airedOn: string | null;
    blocks?: MemoBlock[];
  },
): Episode {
  if (input.seasonId !== null) mustFind(db.seasons, input.seasonId);
  const stamp = now();
  const sortKey = input.sortKey ?? sortKeyFor(db, input.seasonId, input);
  const episode: Episode = {
    id: crypto.randomUUID(),
    kind: "episode",
    title: input.title.trim(),
    aliases: [],
    body: { blocks: input.blocks ?? [] },
    seasonId: input.seasonId,
    label: input.label.trim(),
    sortKey,
    airedOn: input.airedOn,
    duration: null,
    appearances: [],
    source: null,
    createdAt: stamp,
    updatedAt: stamp,
  };
  db.episodes.push(episode);
  return episode;
}

export function createCharacter(
  db: Database,
  input: { title: string; aliases?: string[]; blocks?: MemoBlock[] },
): Character {
  const stamp = now();
  const title = input.title.trim();
  const character: Character = {
    id: crypto.randomUUID(),
    kind: "character",
    title,
    aliases: cleanAliases(title, input.aliases ?? []),
    body: { blocks: input.blocks ?? [] },
    createdAt: stamp,
    updatedAt: stamp,
  };
  db.characters.push(character);
  return character;
}

export function createTerm(
  db: Database,
  input: { title: string; aliases?: string[]; blocks?: MemoBlock[] },
): Term {
  const stamp = now();
  const title = input.title.trim();
  const term: Term = {
    id: crypto.randomUUID(),
    kind: "term",
    title,
    aliases: cleanAliases(title, input.aliases ?? []),
    body: { blocks: input.blocks ?? [] },
    createdAt: stamp,
    updatedAt: stamp,
  };
  db.terms.push(term);
  return term;
}

/** 同じシーズンの最後の話の sortKey に 10 を足す。シーズン未定の話は並べないので、いつも 10 */
export function nextSortKey(db: Database, seasonId: string | null): number {
  if (seasonId === null) return 10;
  const keys = db.episodes
    .filter((item) => item.seasonId === seasonId)
    .map((item) => item.sortKey);
  return keys.length === 0 ? 10 : Math.max(...keys) + 10;
}

/**
 * シーズンに入れる話の sortKey。話数を読めれば、それより大きい話数の話の手前。
 * 話数を読めないか、大きい話数の話が無ければ最後。
 * 間に入る数が無いときは、入っている話を 10, 20, 30 と振り直す
 */
function sortKeyFor(
  db: Database,
  seasonId: string | null,
  episode: { label: string; title: string },
): number {
  const number = episodeNumberOf(episode);
  if (seasonId === null || number === null) return nextSortKey(db, seasonId);
  const siblings = siblingsIn(db, seasonId);
  const index = siblings.findIndex((item) => {
    const other = episodeNumberOf(item);
    return other !== null && other > number;
  });
  if (index === -1) return nextSortKey(db, seasonId);
  const between = () =>
    index === 0
      ? siblings[0].sortKey - 10
      : (siblings[index - 1].sortKey + siblings[index].sortKey) / 2;
  const sortKey = between();
  const fits =
    sortKey < siblings[index].sortKey &&
    (index === 0 || sortKey > siblings[index - 1].sortKey);
  if (fits) return sortKey;
  renumber(siblings);
  return between();
}

function siblingsIn(db: Database, seasonId: string): Episode[] {
  return db.episodes
    .filter((item) => item.seasonId === seasonId)
    .sort((a, b) => a.sortKey - b.sortKey);
}

/** 渡した順に 10, 20, 30 と振る。変わった話だけ直したことにする */
function renumber(episodes: Episode[]): void {
  setSortKeys(episodes, episodes.map((_, position) => (position + 1) * 10));
}

function setSortKeys(episodes: Episode[], keys: number[]): void {
  episodes.forEach((item, position) => {
    if (item.sortKey === keys[position]) return;
    item.sortKey = keys[position];
    touch(item);
  });
}

/** 名簿の最後に足す。同じキャラクターがもう入っていれば、その行を返す */
export function addSeasonCharacter(
  db: Database,
  seasonId: string,
  input: { characterId: string; role?: string; note?: string },
): SeasonCharacter {
  const season = mustFind(db.seasons, seasonId);
  const existing = season.characters.find((item) => item.characterId === input.characterId);
  if (existing) return existing;
  const row: SeasonCharacter = {
    id: crypto.randomUUID(),
    characterId: input.characterId,
    role: input.role ?? "",
    note: input.note ?? "",
  };
  season.characters.push(row);
  touch(season);
  return row;
}

export function updateSeasonCharacter(
  db: Database,
  seasonId: string,
  rowId: string,
  patch: { note?: string },
): void {
  const season = mustFind(db.seasons, seasonId);
  const row = mustFind(season.characters, rowId);
  Object.assign(row, patch);
  touch(season);
}

export function removeSeasonCharacter(
  db: Database,
  seasonId: string,
  rowId: string,
): void {
  const season = mustFind(db.seasons, seasonId);
  season.characters = season.characters.filter((item) => item.id !== rowId);
  touch(season);
}

/** 用語集の最後に足す。同じ用語がもう入っていれば、その行を返す */
export function addSeasonTerm(
  db: Database,
  seasonId: string,
  input: { termId: string; note?: string },
): SeasonTerm {
  const season = mustFind(db.seasons, seasonId);
  const existing = season.terms.find((item) => item.termId === input.termId);
  if (existing) return existing;
  const row: SeasonTerm = {
    id: crypto.randomUUID(),
    termId: input.termId,
    note: input.note ?? "",
  };
  season.terms.push(row);
  touch(season);
  return row;
}

export function updateSeasonTerm(
  db: Database,
  seasonId: string,
  rowId: string,
  patch: { note: string },
): void {
  const season = mustFind(db.seasons, seasonId);
  const row = mustFind(season.terms, rowId);
  row.note = patch.note;
  touch(season);
}

export function removeSeasonTerm(db: Database, seasonId: string, rowId: string): void {
  const season = mustFind(db.seasons, seasonId);
  season.terms = season.terms.filter((item) => item.id !== rowId);
  touch(season);
}

/** シリーズの並びの最後に足す。同じシリーズにもう入っていれば、その行を返す */
export function addSeriesSeason(
  db: Database,
  seriesId: string,
  input: { seasonId: string; note?: string },
): SeriesSeason {
  const series = mustFind(db.series, seriesId);
  mustFind(db.seasons, input.seasonId);
  const existing = series.seasons.find((item) => item.seasonId === input.seasonId);
  if (existing) return existing;
  const row: SeriesSeason = {
    id: crypto.randomUUID(),
    seasonId: input.seasonId,
    note: input.note ?? "",
  };
  series.seasons.push(row);
  touch(series);
  return row;
}

export function updateSeriesSeason(
  db: Database,
  seriesId: string,
  rowId: string,
  patch: { note: string },
): void {
  const series = mustFind(db.series, seriesId);
  const row = mustFind(series.seasons, rowId);
  row.note = patch.note;
  touch(series);
}

export function removeSeriesSeason(db: Database, seriesId: string, rowId: string): void {
  const series = mustFind(db.series, seriesId);
  series.seasons = series.seasons.filter((item) => item.id !== rowId);
  touch(series);
}

/** シリーズの並びで、隣のシーズンと入れ替える */
export function moveSeriesSeason(
  db: Database,
  seriesId: string,
  rowId: string,
  direction: -1 | 1,
): void {
  const series = mustFind(db.series, seriesId);
  const index = series.seasons.findIndex((item) => item.id === rowId);
  const other = index + direction;
  if (index === -1 || other < 0 || other >= series.seasons.length) return;
  const rows = [...series.seasons];
  [rows[index], rows[other]] = [rows[other], rows[index]];
  series.seasons = rows;
  touch(series);
}

/** 出演の最後に足す。同じキャラクターがもう出ていれば、その行を返す */
export function addAppearance(
  db: Database,
  episodeId: string,
  input: { characterId: string; note?: string },
): Appearance {
  const episode = mustFind(db.episodes, episodeId);
  const existing = episode.appearances.find((item) => item.characterId === input.characterId);
  if (existing) return existing;
  const row: Appearance = {
    id: crypto.randomUUID(),
    characterId: input.characterId,
    note: input.note ?? "",
  };
  episode.appearances.push(row);
  touch(episode);
  return row;
}

export function updateAppearance(
  db: Database,
  episodeId: string,
  rowId: string,
  patch: { note: string },
): void {
  const episode = mustFind(db.episodes, episodeId);
  const row = mustFind(episode.appearances, rowId);
  row.note = patch.note;
  touch(episode);
}

export function removeAppearance(
  db: Database,
  episodeId: string,
  rowId: string,
): void {
  const episode = mustFind(db.episodes, episodeId);
  episode.appearances = episode.appearances.filter((item) => item.id !== rowId);
  touch(episode);
}

export function updateSeries(
  db: Database,
  seriesId: string,
  patch: { title?: string; aliases?: string[] },
): void {
  const series = mustFind(db.series, seriesId);
  applyPageFields(series, patch);
  touch(series);
}

export function updateSeason(
  db: Database,
  seasonId: string,
  patch: { title?: string; aliases?: string[]; unit?: SeasonUnit },
): void {
  const season = mustFind(db.seasons, seasonId);
  applyPageFields(season, patch);
  if (patch.unit) season.unit = patch.unit;
  touch(season);
}

export function updateEpisode(
  db: Database,
  episodeId: string,
  patch: {
    title?: string;
    aliases?: string[];
    label?: string;
    airedOn?: string | null;
    duration?: number | null;
  },
): void {
  const episode = mustFind(db.episodes, episodeId);
  applyPageFields(episode, patch);
  if (patch.label !== undefined) episode.label = patch.label.trim();
  if (patch.airedOn !== undefined) episode.airedOn = patch.airedOn;
  if (patch.duration !== undefined) episode.duration = patch.duration;
  touch(episode);
}

export function setEpisodeSource(
  db: Database,
  episodeId: string,
  source: EpisodeSource | null,
): void {
  const episode = mustFind(db.episodes, episodeId);
  episode.source = source;
  touch(episode);
}

/** 話をシーズンに入れる。位置は sortKeyFor。null ならシーズンから外す。もう入っていれば何もしない */
export function setEpisodeSeason(
  db: Database,
  episodeId: string,
  seasonId: string | null,
): void {
  const episode = mustFind(db.episodes, episodeId);
  if (seasonId !== null) mustFind(db.seasons, seasonId);
  if (episode.seasonId === seasonId) return;
  episode.sortKey = sortKeyFor(db, seasonId, episode);
  episode.seasonId = seasonId;
  touch(episode);
}

export function updateCharacter(
  db: Database,
  characterId: string,
  patch: { title?: string; aliases?: string[] },
): void {
  const character = mustFind(db.characters, characterId);
  applyPageFields(character, patch);
  touch(character);
}

export function updateTerm(
  db: Database,
  termId: string,
  patch: { title?: string; aliases?: string[] },
): void {
  const term = mustFind(db.terms, termId);
  applyPageFields(term, patch);
  touch(term);
}

export function setBody(db: Database, pageId: string, body: MemoBody): void {
  const page = mustFindPage(db, pageId);
  page.body = body;
  touch(page);
}

/**
 * 同じシーズンで隣の話と sortKey を入れ替える。
 * 2台で同時に話を足して同期すると、sortKey が同じ話ができる。入れ替えても動かないので、
 * そのときは並べ替えた後の順に 10, 20, 30 と振り直し、変わった話だけ直したことにする
 */
export function moveEpisode(
  db: Database,
  episodeId: string,
  direction: -1 | 1,
): void {
  const episode = mustFind(db.episodes, episodeId);
  if (episode.seasonId === null) return;
  const siblings = siblingsIn(db, episode.seasonId);
  const index = siblings.indexOf(episode);
  const other = siblings[index + direction];
  if (!other) return;
  if (episode.sortKey !== other.sortKey) {
    [episode.sortKey, other.sortKey] = [other.sortKey, episode.sortKey];
    touch(episode);
    touch(other);
    return;
  }
  siblings[index] = other;
  siblings[index + direction] = episode;
  renumber(siblings);
}

/** 話数の順に並べた話。話数を読めない話は、いま前にある話に付いて動く */
function inNumberOrder(episodes: Episode[]): Episode[] {
  const groups: { number: number; episodes: Episode[] }[] = [];
  for (const episode of episodes) {
    const number = episodeNumberOf(episode);
    const last = groups.at(-1);
    if (number === null && last) last.episodes.push(episode);
    else groups.push({ number: number ?? -Infinity, episodes: [episode] });
  }
  // Infinity 同士の引き算は NaN になるので、大小で比べる
  return groups
    .sort((a, b) => (a.number === b.number ? 0 : a.number < b.number ? -1 : 1))
    .flatMap((group) => group.episodes);
}

export function isInNumberOrder(db: Database, seasonId: string): boolean {
  const siblings = siblingsIn(db, seasonId);
  return inNumberOrder(siblings).every((item, index) => item === siblings[index]);
}

/** シーズンの話を話数の順に並べ直す。位置の変わらない話は、なるべく直したことにしない */
export function sortEpisodesByNumber(db: Database, seasonId: string): void {
  const siblings = siblingsIn(db, seasonId);
  const ordered = inNumberOrder(siblings);
  const keys = siblings.map((item) => item.sortKey);
  if (new Set(keys).size === keys.length) setSortKeys(ordered, keys);
  else renumber(ordered);
}

/** 話もシーズンと一緒に消す。残したい話は、先にシーズンから外す */
export function deleteSeason(db: Database, seasonId: string): void {
  const season = mustFind(db.seasons, seasonId);
  const stamp = now();
  markDeleted(db, season, stamp);
  for (const episode of db.episodes) {
    if (episode.seasonId === seasonId) markDeleted(db, episode, stamp);
  }
  db.seasons = db.seasons.filter((item) => item.id !== seasonId);
  db.episodes = db.episodes.filter((item) => item.seasonId !== seasonId);
  for (const series of db.series) {
    if (!series.seasons.some((item) => item.seasonId === seasonId)) continue;
    series.seasons = series.seasons.filter((item) => item.seasonId !== seasonId);
    touch(series);
  }
}

/** シリーズは束ねるだけの器なので、消してもシーズンは残す */
export function deleteSeries(db: Database, seriesId: string): void {
  markDeleted(db, mustFind(db.series, seriesId), now());
  db.series = db.series.filter((item) => item.id !== seriesId);
}

export function deleteEpisode(db: Database, episodeId: string): void {
  markDeleted(db, mustFind(db.episodes, episodeId), now());
  db.episodes = db.episodes.filter((item) => item.id !== episodeId);
}

/**
 * 名簿と出演の行も外す。残すと、出演が空に見えない話ができる。
 * 本文の pageId は残す。ページが無いので、ただの文字として出る。
 */
export function deleteCharacter(db: Database, characterId: string): void {
  markDeleted(db, mustFind(db.characters, characterId), now());
  db.characters = db.characters.filter((item) => item.id !== characterId);
  // 行を外したシーズンと話も直したことにする。同期で、外す前の版に負けないように
  for (const season of db.seasons) {
    const rows = season.characters.filter((item) => item.characterId !== characterId);
    if (rows.length === season.characters.length) continue;
    season.characters = rows;
    touch(season);
  }
  for (const episode of db.episodes) {
    const rows = episode.appearances.filter((item) => item.characterId !== characterId);
    if (rows.length === episode.appearances.length) continue;
    episode.appearances = rows;
    touch(episode);
  }
}

/** 用語集の行も外す。本文の pageId は残し、ただの文字として出す */
export function deleteTerm(db: Database, termId: string): void {
  markDeleted(db, mustFind(db.terms, termId), now());
  db.terms = db.terms.filter((item) => item.id !== termId);
  // 行を外したシーズンも直したことにする。同期で、外す前の版に負けないように
  for (const season of db.seasons) {
    const rows = season.terms.filter((item) => item.termId !== termId);
    if (rows.length === season.terms.length) continue;
    season.terms = rows;
    touch(season);
  }
}

/** 同じ id の印があれば置き換える */
export function markDeleted(
  db: Database,
  page: { id: string; kind: Deletion["kind"] },
  deletedAt: string,
): void {
  db.deleted = db.deleted.filter((item) => item.id !== page.id);
  db.deleted.push({ id: page.id, kind: page.kind, deletedAt });
}

/** title と同じ文字列、空、重複を落とす */
export function cleanAliases(title: string, aliases: string[]): string[] {
  const seen = new Set<string>([title]);
  const result: string[] = [];
  for (const raw of aliases) {
    const alias = raw.trim();
    if (!alias || seen.has(alias)) continue;
    seen.add(alias);
    result.push(alias);
  }
  return result;
}

function applyPageFields(
  page: Page,
  patch: { title?: string; aliases?: string[] },
): void {
  if (patch.title !== undefined) {
    const title = patch.title.trim();
    if (!title) throw new Error("タイトルが空");
    page.title = title;
  }
  page.aliases = cleanAliases(page.title, patch.aliases ?? page.aliases);
}

function touch(page: Page): void {
  page.updatedAt = now();
}

function mustFindPage(db: Database, id: string): Page {
  const page =
    db.series.find((item) => item.id === id) ??
    db.seasons.find((item) => item.id === id) ??
    db.episodes.find((item) => item.id === id) ??
    db.characters.find((item) => item.id === id) ??
    db.terms.find((item) => item.id === id);
  if (!page) throw new Error(`${id} が見つからない`);
  return page;
}

function mustFind<T extends { id: string }>(items: T[], id: string): T {
  const found = items.find((item) => item.id === id);
  if (!found) throw new Error(`${id} が見つからない`);
  return found;
}
