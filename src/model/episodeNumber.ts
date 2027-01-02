import { splitEpisodeName } from "./episodeName.ts";

const ARABIC = "\\d+(?:\\.\\d+)?";
const KANJI = "[一二三四五六七八九十百千〇零]+";
const UNIT = "[話回幕章夜羽局節]";

/** 話数だと分かる書き方。「2期 第3話」のように数が2つあっても、話数の方を読む */
const PATTERNS = [
  new RegExp(`第\\s*(${ARABIC}|${KANJI})\\s*${UNIT}`),
  new RegExp(`(${ARABIC}|${KANJI})\\s*話`),
  new RegExp(`#\\s*(${ARABIC})`),
  new RegExp(`(?:episode|ep)\\s*\\.?\\s*(${ARABIC})`, "i"),
];

/** 「OVA1」「番外編2」の数は、本編の話数ではない */
const EXTRA = /総集編|特別|番外|特典|スペシャル|OVA|OAD|SP|PV/i;

/**
 * 並べるための話数。読めなければ null。
 * 最終話は何話か書いていなくても最後に来るので Infinity。
 * 話数の欄が空なら、題名の頭の「第1話」を読む
 */
export function episodeNumberOf(episode: { label: string; title: string }): number | null {
  const source = episode.label.trim() || (splitEpisodeName(episode.title)?.label ?? "");
  const label = source.normalize("NFKC");
  for (const pattern of PATTERNS) {
    const found = pattern.exec(label);
    if (found) return toNumber(found[1]);
  }
  if (/最終[話回]/.test(label)) return Infinity;
  if (EXTRA.test(label)) return null;
  // 「STAGE 3」「12」など。数が2つ以上あると、どれが話数か決められない
  const numbers = label.match(new RegExp(ARABIC, "g")) ?? [];
  return numbers.length === 1 ? Number(numbers[0]) : null;
}

function toNumber(text: string): number {
  return /^\d/.test(text) ? Number(text) : kanjiNumber(text);
}

/** 「十二」「二十三」「百一」と、桁を並べた「一二」を読む */
function kanjiNumber(text: string): number {
  const units: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
  let total = 0;
  let digits = "";
  for (const char of text) {
    const unit = units[char];
    if (unit === undefined) {
      digits += char === "零" ? 0 : "〇一二三四五六七八九".indexOf(char);
      continue;
    }
    total += (digits === "" ? 1 : Number(digits)) * unit;
    digits = "";
  }
  return total + Number(digits);
}
