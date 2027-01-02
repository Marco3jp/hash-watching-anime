import { describe, expect, it } from "vitest";
import { episodeNumberOf } from "./episodeNumber.ts";

const read = (label: string, title = "") => episodeNumberOf({ label, title });

describe("episodeNumberOf", () => {
  it.each([
    ["第1話", 1],
    ["第１２話", 12],
    ["第12.5話", 12.5],
    ["第4回", 4],
    ["3話", 3],
    ["#5", 5],
    ["＃5", 5],
    ["Episode 2", 2],
    ["EP.10", 10],
    ["12", 12],
    ["STAGE 3", 3],
    ["第0話", 0],
  ])("%s を読む", (label, expected) => {
    expect(read(label)).toBe(expected);
  });

  it.each([
    ["第十話", 10],
    ["第十二話", 12],
    ["第二十三話", 23],
    ["第百一話", 101],
    ["第一二話", 12],
    ["第二〇話", 20],
  ])("漢数字の %s を読む", (label, expected) => {
    expect(read(label)).toBe(expected);
  });

  it("数が2つあっても、話数と分かる方を読む", () => {
    expect(read("2期 第3話")).toBe(3);
    expect(read("第12話（最終話）")).toBe(12);
  });

  it("最終話は、どの話よりも後", () => {
    expect(read("最終話")).toBe(Infinity);
    expect(read("最終回")).toBe(Infinity);
  });

  it("話数の欄が空なら、題名の頭から読む", () => {
    expect(read("", "第3話 また明日")).toBe(3);
    expect(read("", "1000年の恋")).toBeNull();
    expect(read("本編", "第3話 また明日")).toBeNull();
  });

  it("決められないものは null", () => {
    for (const label of ["", "本編", "総集編", "OVA1", "番外編2", "SP 1", "S2 E3"]) {
      expect(read(label)).toBeNull();
    }
  });
});
