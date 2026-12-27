import { describe, expect, it } from "vitest";
import { episodeInputOf } from "../src/model/newEpisode.ts";
import { newEpisodeUrl, watchUrlOf } from "./watch.js";

const appUrl = "https://example.com/app/";
const player = "https://animestore.docomo.ne.jp/animestore/sc_d_pc";

describe("watchUrlOf", () => {
  it("partId だけを残す", () => {
    expect(watchUrlOf(`${player}?playlistId=9&partId=10153001&startPosition=60`)).toBe(
      `${player}?partId=10153001`,
    );
  });

  it("partId が無ければ null", () => {
    expect(watchUrlOf(`${player}?playlistId=9`)).toBeNull();
  });
});

describe("newEpisodeUrl", () => {
  it("アプリの側で、同じ中身に読める", () => {
    const watched = {
      url: `${player}?partId=10153001`,
      work: "作品 & 名前",
      label: "#1",
      title: "題名 50%+?",
    };
    const opened = new URL(newEpisodeUrl(appUrl, watched));
    expect(opened.origin + opened.pathname).toBe(`${appUrl}episodes/new`);
    expect(episodeInputOf(opened.searchParams)).toEqual({
      title: watched.title,
      label: watched.label,
      workTitle: watched.work,
      url: watched.url,
    });
  });
});
