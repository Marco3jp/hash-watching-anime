/**
 * 1st で保存するもの。
 * 実況は、見ながらのリアクション（「この表情かわいすぎる！」など）。
 * 実況に要るのは話。話はシーズンに入れるが、後から決めてもよい。
 * シリーズは、シーズンを束ねる任意の器。オタクのいう「〇〇シリーズ」で、後から付く呼び名。
 * 「ガンダムシリーズ」のように、派生も含めて大きく束ねる。
 * キャラクターと用語はサイドパネル用。スタッフと楽曲はまだ入れない。
 *
 * 参照は id。相手の中身はコピーしない。
 * 本文中のリンクも、サジェストで選んだページの id を持つ。
 * その id のページが無いときは、ただ文字として出す。
 */

export interface TextRun {
  text: string;
  /** サジェストで選んだページ。無いときはただの文字 */
  pageId?: string;
}

export interface MemoBody {
  blocks: MemoBlock[];
}

/**
 * 本文の1行。行ごとに、話の中のいつか（at）と、現実のいつ書いたか（writtenAt）を持つ。
 */
export interface MemoBlock {
  id: string;
  /**
   * 話の中の位置。秒数ではなく、書いた人が読む表記。「11:10」
   * 一時停止して考察を書いたときなど、話の中の位置が無い行は null
   */
  at: string | null;
  /**
   * 現実で最初に書いた時刻。時差付きの ISO 8601。「2026-10-01T21:12:30+09:00」
   * まだ何も書いていない行と、記録する前に書いた行は null
   */
  writtenAt: string | null;
  runs: TextRun[];
}

export interface PageFields {
  id: string;
  title: string;
  /** 検索の別名。title と同じ文字列は入れない */
  aliases: string[];
  body: MemoBody;
  createdAt: string;
  updatedAt: string;
}

/**
 * シーズンを束ねる器。並びの順が前後。
 * 1つのシーズンが複数のシリーズに入ることは考えにくいが、データの上では止めない
 */
export interface Series extends PageFields {
  kind: "series";
  seasons: SeriesSeason[];
}

export interface SeriesSeason {
  id: string;
  seasonId: string;
  /** 「総集編」「外伝」など。決まった語彙にはしない */
  note: string;
}

/** serial は複数話。single は劇場版や単発で、画面では話1本に畳む */
export type SeasonUnit = "serial" | "single";

export interface Season extends PageFields {
  kind: "season";
  unit: SeasonUnit;
  /** このシーズンのキャラクター。話に出演が無いときのサイドパネル */
  characters: SeasonCharacter[];
  /**
   * このシーズンの用語集。前の版のシーズンには無いので、読むときに空で埋める
   */
  terms: SeasonTerm[];
}

export interface Episode extends PageFields {
  kind: "episode";
  /** 入っているシーズン。まだ決めていなければ null */
  seasonId: string | null;
  /** 表示用の話数。「第1話」「本編」 */
  label: string;
  /** 同じシーズン内の並び。間に足せるよう 10, 20, 30 と空ける。話の間に差し込むと小数や 0 以下にもなる */
  sortKey: number;
  /** 放送日・公開日。視聴日ではない。不明なら null。YYYY-MM-DD */
  airedOn: string | null;
  /**
   * 話の長さ。秒。画面下の時計が数える上限。null は既定の 24:00。
   * 前の版の話には無いので、読むときに null で埋める
   */
  duration: number | null;
  /**
   * この話のサイドパネルに出すキャラクター。
   * 空ならシーズンの characters を出す。
   */
  appearances: Appearance[];
  /** 見ていた場所。視聴ページから作った話には初めから入り、手で作った話には後から付けられる。無ければ null。前の版の話には無いので、読むときに null で埋める */
  source: EpisodeSource | null;
}

export interface EpisodeSource {
  /** 視聴ページの URL。同じ URL から2本作らないためにも使う */
  url: string | null;
  /** 視聴ページでの作品名。シーズンの題名と同じとは限らない */
  workTitle: string;
}

export interface Character extends PageFields {
  kind: "character";
}

/**
 * 作中の用語。キャラクターと同じく、シーズンの用語集に入れてサイドパネルに出す。
 * どの話で出てきたかは持たず、話の本文のリンクから辿る
 */
export interface Term extends PageFields {
  kind: "term";
}

export type Page = Series | Season | Episode | Character | Term;

export interface SeasonCharacter {
  id: string;
  characterId: string;
  /** 「主人公」など。決まった語彙にはしない。画面では出さず、前のデータのために残している */
  role: string;
  note: string;
}

export interface SeasonTerm {
  id: string;
  termId: string;
  note: string;
}

export interface Appearance {
  id: string;
  characterId: string;
  note: string;
}

/**
 * 消したページの印。配列から外すだけだと、同期でほかの端末に残っていたページが新規に見えて戻る。
 * 消した後にほかの端末で直したページは、同期で競合になる（sync.ts）。
 */
export interface Deletion {
  id: string;
  kind: Page["kind"];
  deletedAt: string;
}

export interface Database {
  series: Series[];
  seasons: Season[];
  episodes: Episode[];
  characters: Character[];
  /** 前の版には無い。読むときに空で埋める */
  terms: Term[];
  deleted: Deletion[];
}
