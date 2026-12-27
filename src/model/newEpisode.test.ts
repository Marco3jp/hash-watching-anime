import { describe, expect, it } from "vitest";
import {
  episodeInputOf,
  findEpisodeBySource,
  seasonCandidates,
  setWatchUrl,
  startEpisode,
  watchUrlOf,
} from "./newEpisode.ts";
import { createEpisode, createSeason, emptyDatabase, setEpisodeSeason } from "./records.ts";
import { exportJson, parseExport } from "./storage.ts";

const url = "https://animestore.docomo.ne.jp/animestore/sc_d_pc?partId=10153001";
const input = {
  title: "魔王が誕生しちゃった!",
  label: "第1話",
  workTitle: "いちばんうしろの大魔王",
  url,
};

describe("episodeInputOf", () => {
  it("問い合わせを読み、前後の空白を外す", () => {
    const params = new URLSearchParams({
      title: ` ${input.title}　`,
      label: input.label,
      work: input.workTitle,
      url,
    });
    expect(episodeInputOf(params)).toEqual(input);
  });

  it("何も無くてもよい", () => {
    expect(episodeInputOf(new URLSearchParams())).toEqual({
      title: "",
      label: "",
      workTitle: "",
      url: null,
    });
  });
});

describe("watchUrlOf", () => {
  it("http と https だけを通す", () => {
    expect(watchUrlOf(url)).toBe(url);
    expect(watchUrlOf("javascript:alert(1)")).toBeNull();
    expect(watchUrlOf("/episodes/1")).toBeNull();
    expect(watchUrlOf(null)).toBeNull();
  });

  it("dアニメストアで同じ話を指す URL を、1つの形に揃える", () => {
    const base = "https://animestore.docomo.ne.jp/animestore";
    for (const same of [
      `${base}/sc_d_pc?partId=10153001&startPosition=60`,
      `${base}/sc_pc?playlistId=9&partId=10153001`,
      `${base}/ci_pc?workId=10153&partId=10153001`,
      `${base}/cd?partId=10153001#top`,
    ]) {
      expect(watchUrlOf(same)).toBe(url);
    }
  });

  it("話を指していない URL と、ほかのサイトの URL は変えない", () => {
    const work = "https://animestore.docomo.ne.jp/animestore/ci_pc?workId=10153";
    expect(watchUrlOf(work)).toBe(work);
    const other = "https://example.com/watch?partId=1&t=60";
    expect(watchUrlOf(other)).toBe(other);
  });
});

describe("setWatchUrl", () => {
  it("手で作った話に付けると、視聴ページから見つかる", () => {
    const db = emptyDatabase();
    const episode = createEpisode(db, { seasonId: null, title: "", label: "", airedOn: null });
    setWatchUrl(db, episode.id, `${url}&startPosition=60`);
    expect(episode.source).toEqual({ url, workTitle: "" });
    expect(findEpisodeBySource(db, url)?.id).toBe(episode.id);
    setWatchUrl(db, episode.id, "");
    expect(episode.source).toBeNull();
  });

  it("URL を外しても作品名は残り、読めない文字列では変えない", () => {
    const db = emptyDatabase();
    const episode = startEpisode(db, input);
    setWatchUrl(db, episode.id, "メモ");
    expect(episode.source?.url).toBe(url);
    setWatchUrl(db, episode.id, "");
    expect(episode.source).toEqual({ url: null, workTitle: input.workTitle });
  });
});

describe("startEpisode", () => {
  it("シーズン未定の話を作り、同じ視聴ページから見つけられる", () => {
    const db = emptyDatabase();
    const episode = startEpisode(db, input);
    expect(episode).toMatchObject({
      seasonId: null,
      title: input.title,
      label: input.label,
      source: { url, workTitle: input.workTitle },
    });
    expect(findEpisodeBySource(db, url)?.id).toBe(episode.id);
    expect(findEpisodeBySource(db, null)).toBeUndefined();
  });

  it("視聴ページが無ければ source は null", () => {
    const db = emptyDatabase();
    expect(startEpisode(db, episodeInputOf(new URLSearchParams())).source).toBeNull();
  });

  it("書き出して読むと source が残り、開けない URL は捨てる", () => {
    const db = emptyDatabase();
    const episode = startEpisode(db, input);
    expect(parseExport(exportJson(db)).episodes[0].source).toEqual(episode.source);
    episode.source = { url: "javascript:alert(1)", workTitle: "" };
    expect(parseExport(exportJson(db)).episodes[0].source).toBeNull();
  });
});

describe("seasonCandidates", () => {
  it("題名か別名が同じシーズンを、表記の揺れを無視して出す", () => {
    const db = emptyDatabase();
    const season = createSeason(db, { title: "Ａ作品 2期", aliases: ["別名"], unit: "serial" });
    createSeason(db, { title: "ほかの作品", unit: "serial" });
    expect(seasonCandidates(db, "A作品2期")).toEqual([season]);
    expect(seasonCandidates(db, "別名")).toEqual([season]);
    expect(seasonCandidates(db, "A作品")).toEqual([]);
    expect(seasonCandidates(db, "")).toEqual([]);
  });

  it("題名が違っても、同じ作品名の話が入っているシーズンを出す", () => {
    const db = emptyDatabase();
    const season = createSeason(db, { title: "自分で付けた題名", unit: "serial" });
    const first = startEpisode(db, input);
    expect(seasonCandidates(db, input.workTitle)).toEqual([]);
    setEpisodeSeason(db, first.id, season.id);
    expect(seasonCandidates(db, input.workTitle)).toEqual([season]);
  });
});
