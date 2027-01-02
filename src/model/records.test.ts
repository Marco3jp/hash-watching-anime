import { describe, expect, it, vi } from "vitest";
import { buildExample } from "./example.ts";
import {
  addAppearance,
  addSeasonCharacter,
  cleanAliases,
  createEpisode,
  createSeason,
  deleteCharacter,
  deleteSeason,
  emptyDatabase,
  isInNumberOrder,
  moveEpisode,
  nextSortKey,
  setEpisodeSeason,
  sortEpisodesByNumber,
  updateCharacter,
} from "./records.ts";
import { hasExactName, matchedName, searchPages, suggestPages } from "./search.ts";
import { buildEpisodeSidePanel, episodesIn, episodesWithoutSeason, mentionsOf } from "./views.ts";

const missingSeasonId = "無いシーズン";
const firstTitle = "邂逅の…邪王真眼";

function example() {
  const db = buildExample();
  const tv1 = db.seasons.find((item) => item.title === "中二病でも恋がしたい！")!;
  const rikka = db.characters.find((item) => item.title === "小鳥遊六花")!;
  const first = db.episodes.find((item) => item.title === firstTitle)!;
  return { db, tv1, rikka, first };
}

describe("createEpisode", () => {
  it("sortKey を省くと、シーズンの最後に 10 空けて足す", () => {
    const { db, tv1 } = example();
    expect(nextSortKey(db, tv1.id)).toBe(130);
    const episode = createEpisode(db, {
      seasonId: tv1.id,
      title: "",
      label: "番外",
      airedOn: null,
    });
    expect(episodesIn(db, tv1.id).at(-1)?.id).toBe(episode.id);
  });

  it("無いシーズンには足せない", () => {
    const { db } = example();
    expect(() =>
      createEpisode(db, { seasonId: missingSeasonId, title: "", label: "", airedOn: null }),
    ).toThrow();
  });
});

describe("シーズン未定の話", () => {
  function loose() {
    const found = example();
    const episode = createEpisode(found.db, {
      seasonId: null,
      title: "題名",
      label: "第3話",
      airedOn: null,
    });
    return { ...found, episode };
  }

  it("シーズン無しで作れて、サイドパネルを組める", () => {
    const { db, episode } = loose();
    expect(episodesWithoutSeason(db).map((item) => item.id)).toEqual([episode.id]);
    expect(buildEpisodeSidePanel(db, episode.id)).toMatchObject({
      season: null,
      collapsed: false,
      previous: null,
      next: null,
      characters: [],
      terms: [],
      places: [],
    });
  });

  it("後からシーズンの話数の位置に入れられ、外すと未定に戻る", () => {
    const { db, tv1, episode } = loose();
    setEpisodeSeason(db, episode.id, tv1.id);
    expect(episodesIn(db, tv1.id).map((item) => item.label)).toEqual([
      "第1話",
      "第2話",
      "第3話",
      "最終話",
    ]);
    expect(episodesWithoutSeason(db)).toEqual([]);
    setEpisodeSeason(db, episode.id, null);
    expect(episode.seasonId).toBeNull();
    expect(episodesIn(db, tv1.id).some((item) => item.id === episode.id)).toBe(false);
  });

  it("同じシーズンを選び直しても並びは変わらない", () => {
    const { db, tv1, first } = example();
    const before = { ...first };
    setEpisodeSeason(db, first.id, tv1.id);
    expect(first).toEqual(before);
  });

  it("無いシーズンには入れられない", () => {
    const { db, episode } = loose();
    expect(() => setEpisodeSeason(db, episode.id, missingSeasonId)).toThrow();
    expect(episode.seasonId).toBeNull();
  });

  it("ほかの未定の話とは並べ替えない", () => {
    const { db, episode } = loose();
    const other = createEpisode(db, { seasonId: null, title: "", label: "", airedOn: null });
    const keys = [episode.sortKey, other.sortKey];
    moveEpisode(db, episode.id, 1);
    expect([episode.sortKey, other.sortKey]).toEqual(keys);
  });

  it("本文のリンクから辿れる", () => {
    const { db, rikka, episode } = loose();
    episode.body = {
      blocks: [
        { id: "b", at: "01:00", writtenAt: null, runs: [{ text: "六花", pageId: rikka.id }] },
      ],
    };
    expect(mentionsOf(db, rikka.id)).toContainEqual({ episode, season: null, times: ["01:00"] });
  });
});

describe("addAppearance と addSeasonCharacter", () => {
  it("同じキャラクターは2度入れず、入っている行を返す", () => {
    const { db, tv1, rikka, first } = example();
    const roster = tv1.characters.find((item) => item.characterId === rikka.id)!;
    expect(addSeasonCharacter(db, tv1.id, { characterId: rikka.id }).id).toBe(roster.id);
    expect(tv1.characters.filter((item) => item.characterId === rikka.id)).toHaveLength(1);
    const row = addAppearance(db, first.id, { characterId: rikka.id });
    expect(addAppearance(db, first.id, { characterId: rikka.id }).id).toBe(row.id);
    expect(first.appearances.filter((item) => item.characterId === rikka.id)).toHaveLength(1);
  });
});

describe("moveEpisode", () => {
  it("隣の話と sortKey を入れ替える", () => {
    const { db, tv1, first } = example();
    moveEpisode(db, first.id, 1);
    expect(episodesIn(db, tv1.id).map((item) => item.label)).toEqual([
      "第2話",
      "第1話",
      "最終話",
    ]);
    moveEpisode(db, first.id, 1);
    moveEpisode(db, first.id, 1);
    expect(episodesIn(db, tv1.id).at(-1)?.id).toBe(first.id);
  });

  it("sortKey が同じ話（2台で同時に足して同期したなど）も入れ替わる", () => {
    const { db, tv1 } = example();
    const a = createEpisode(db, { seasonId: tv1.id, title: "", label: "A", airedOn: null });
    const b = createEpisode(db, {
      seasonId: tv1.id,
      title: "",
      label: "B",
      sortKey: a.sortKey,
      airedOn: null,
    });
    moveEpisode(db, b.id, -1);
    expect(episodesIn(db, tv1.id).slice(-2).map((item) => item.label)).toEqual(["B", "A"]);
    const keys = episodesIn(db, tv1.id).map((item) => item.sortKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("話数の順", () => {
  function season(labels: string[], keys?: number[]) {
    const db = emptyDatabase();
    const { id } = createSeason(db, { title: "作品", unit: "serial" });
    labels.forEach((label, index) =>
      createEpisode(db, {
        seasonId: id,
        title: "",
        label,
        sortKey: keys?.[index] ?? (index + 1) * 10,
        airedOn: null,
      }),
    );
    const add = (label: string) => {
      const episode = createEpisode(db, { seasonId: null, title: "", label, airedOn: null });
      setEpisodeSeason(db, episode.id, id);
    };
    const labelsNow = () => episodesIn(db, id).map((item) => item.label);
    return { db, id, add, labelsNow };
  }

  it("どの順に入れても話数の順に並ぶ", () => {
    const { add, labelsNow } = season([]);
    for (const label of ["第10話", "第2話", "最終話", "第1話", "第3話", "第2.5話"]) add(label);
    expect(labelsNow()).toEqual(["第1話", "第2話", "第2.5話", "第3話", "第10話", "最終話"]);
  });

  it("話数を読めない話は最後に入り、同じ話数は後ろに入る", () => {
    const { add, labelsNow } = season(["第1話", "第2話"]);
    add("総集編");
    add("#1");
    expect(labelsNow()).toEqual(["第1話", "#1", "第2話", "総集編"]);
  });

  it("差し込むとき、ほかの話は直したことにしない", () => {
    const { db, add } = season(["第1話", "第3話"]);
    const before = structuredClone(db.episodes);
    add("第2話");
    expect(db.episodes.slice(0, 2)).toEqual(before);
  });

  it("前後の sortKey が同じでも間に入る", () => {
    const { add, labelsNow } = season(["第1話", "第3話"], [10, 10]);
    add("第2話");
    expect(labelsNow()).toEqual(["第1話", "第2話", "第3話"]);
  });

  it("崩れた並びを直す。話数を読めない話は前の話に付いて動く", () => {
    const { db, id, labelsNow } = season(["第3話", "総集編", "最終話", "第1話", "第2話"]);
    expect(isInNumberOrder(db, id)).toBe(false);
    sortEpisodesByNumber(db, id);
    expect(labelsNow()).toEqual(["第1話", "第2話", "第3話", "総集編", "最終話"]);
    expect(isInNumberOrder(db, id)).toBe(true);
  });

  it("sortKey が重なっていても直す", () => {
    const { db, id, labelsNow } = season(["第2話", "第1話", "第3話"], [10, 10, 10]);
    sortEpisodesByNumber(db, id);
    expect(labelsNow()).toEqual(["第1話", "第2話", "第3話"]);
  });
});

describe("deleteCharacter", () => {
  it("名簿と出演の行も外し、本文の pageId は残す", () => {
    const { db, tv1, rikka, first } = example();
    deleteCharacter(db, rikka.id);
    expect(tv1.characters.some((item) => item.characterId === rikka.id)).toBe(false);
    expect(first.appearances.some((item) => item.characterId === rikka.id)).toBe(false);
    const runs = first.body.blocks.flatMap((block) => block.runs);
    expect(runs.some((run) => run.pageId === rikka.id)).toBe(true);
  });

  it("消した印を残し、行を外したシリーズと話の updatedAt を進める", () => {
    const { db, tv1, rikka, first } = example();
    const before = { series: tv1.updatedAt, episode: first.updatedAt };
    vi.useFakeTimers({ now: new Date("2030-01-01T00:00:00Z") });
    try {
      deleteCharacter(db, rikka.id);
    } finally {
      vi.useRealTimers();
    }
    expect(db.deleted).toEqual([
      { id: rikka.id, kind: "character", deletedAt: "2030-01-01T00:00:00.000Z" },
    ]);
    expect(tv1.updatedAt).not.toBe(before.series);
    expect(first.updatedAt).not.toBe(before.episode);
  });
});

describe("deleteSeason", () => {
  it("そのシーズンの話も一緒に消す", () => {
    const { db, tv1 } = example();
    deleteSeason(db, tv1.id);
    expect(db.episodes.some((item) => item.seasonId === tv1.id)).toBe(false);
    expect(db.episodes).toHaveLength(2);
  });

  it("シーズンと、その話の消した印を残す", () => {
    const { db, tv1 } = example();
    const episodeIds = db.episodes
      .filter((item) => item.seasonId === tv1.id)
      .map((item) => item.id);
    deleteSeason(db, tv1.id);
    expect(db.deleted.map((item) => item.id).sort()).toEqual([tv1.id, ...episodeIds].sort());
  });
});

describe("cleanAliases", () => {
  it("題名と同じもの、空、重複を落とす", () => {
    expect(cleanAliases("六花", ["六花", " りっか ", "", "りっか", "邪王真眼"])).toEqual([
      "りっか",
      "邪王真眼",
    ]);
  });

  it("題名を変えたとき、新しい題名と同じ別名は落ちる", () => {
    const { db, rikka } = example();
    updateCharacter(db, rikka.id, { title: "六花" });
    expect(rikka.aliases).toEqual([]);
  });
});

describe("searchPages", () => {
  it("題名、別名、本文で当てる", () => {
    const { db } = example();
    expect(searchPages(db, "take on").map((hit) => hit.page.kind)).toEqual([
      "season",
      "episode",
    ]);
    expect(searchPages(db, "ロープ")).toEqual([
      expect.objectContaining({ excerpt: expect.stringContaining("ロープで降りてくる") }),
    ]);
    expect(searchPages(db, "  ")).toEqual([]);
  });
});

describe("suggestPages", () => {
  it("前方一致を部分一致より先に出す", () => {
    const { db } = example();
    expect(suggestPages(db.characters, "六花").map((item) => item.title)).toEqual([
      "小鳥遊六花",
    ]);
    expect(suggestPages(db.seasons, "中二病").map((item) => item.title)).toEqual([
      "中二病でも恋がしたい！",
      "中二病でも恋がしたい！戀",
      "小鳥遊六花・改 〜劇場版 中二病でも恋がしたい！〜",
      "映画 中二病でも恋がしたい！ -Take On Me-",
    ]);
  });
});

describe("matchedName", () => {
  it("別名でだけ当たれば、その別名を差し込む", () => {
    const { db } = example();
    const rikka = db.characters.find((item) => item.title === "小鳥遊六花");
    if (!rikka) throw new Error("小鳥遊六花");
    expect(matchedName(rikka, "六")).toBe("六花");
    expect(matchedName(rikka, "小鳥遊")).toBe("小鳥遊六花");
    expect(matchedName(rikka, "鳥遊")).toBe("小鳥遊六花");
    expect(matchedName(rikka, "")).toBe("小鳥遊六花");
  });

  it("別名がちょうど同じなら、作る候補を出さない", () => {
    const { db } = example();
    expect(hasExactName(db.characters, "六花")).toBe(true);
    expect(hasExactName(db.characters, "六")).toBe(false);
  });
});
