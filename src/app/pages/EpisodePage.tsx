import type { ClipboardEvent, ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  addAppearance,
  addSeasonCharacter,
  createCharacter,
  createSeason,
  deleteEpisode,
  removeAppearance,
  setEpisodeSeason,
  updateAppearance,
  updateEpisode,
} from "../../model/records.ts";
import { seasonCandidates, setWatchUrl } from "../../model/newEpisode.ts";
import type { Character, Database, Episode, Season } from "../../model/types.ts";
import { airedOnCandidates, buildEpisodeSidePanel, openSeason } from "../../model/views.ts";
import { BodyEditor } from "../components/BodyEditor.tsx";
import { CopyMenu } from "../components/CopyMenu.tsx";
import { pasteEpisodeName } from "../components/episodePaste.ts";
import { InlineText } from "../components/InlineText.tsx";
import {
  AddButton,
  ConflictWarning,
  DeleteButton,
  Missing,
  PageFrame,
  PageLink,
  RemoveButton,
  SideBlock,
} from "../components/PageFrame.tsx";
import { PageSuggest } from "../components/PageSuggest.tsx";
import { PlaybackBar } from "../components/PlaybackBar.tsx";
import { SeasonPlaces } from "../components/SeasonPlaces.tsx";
import { SeasonTerms } from "../components/SeasonTerms.tsx";
import { TitleFields } from "../components/TitleFields.tsx";
import { dateLabel, pageName, paths, hashName, weekdayOf } from "../paths.ts";
import { currentTime } from "../playback.ts";
import { useFollowPlayer } from "../playerLink.ts";
import { useDatabase, useStore } from "../store.ts";

export function EpisodePage() {
  const { id } = useParams<"id">();
  const db = useDatabase();
  const episode = db.episodes.find((item) => item.id === id);
  if (!episode) return <Missing what="この話" />;
  const season = db.seasons.find((item) => item.id === episode.seasonId) ?? null;
  if (!season && episode.seasonId !== null) return <Missing what="この話のシーズン" />;
  return <EpisodeView key={episode.id} db={db} episode={episode} season={season} />;
}

function EpisodeView({
  db,
  episode,
  season,
}: {
  db: Database;
  episode: Episode;
  season: Season | null;
}) {
  const store = useStore();
  const navigate = useNavigate();
  const panel = buildEpisodeSidePanel(db, episode.id);
  useFollowPlayer(episode);
  const update = (patch: Parameters<typeof updateEpisode>[2]) =>
    store.update((draft) => updateEpisode(draft, episode.id, patch));
  // 「第1話カーマイン」を話数か題名の欄に貼ったら、分けて両方に入れる
  const onNamePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const split = pasteEpisodeName(event);
    if (!split) return;
    update(split);
  };

  return (
    <PageFrame
      kicker={panel.collapsed ? "劇場版・単発" : "話"}
      header={
        <>
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-[min(100%,20rem)] flex-1">
              <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                {/* 劇場版・単発はシーズン名が題名と同じなので、入っていればシリーズ名を出す */}
                {panel.collapsed ? (
                  panel.places.map((place) => (
                    <Link
                      key={place.series.id}
                      to={paths.series(place.series.id)}
                      className="link max-w-full truncate text-sm font-semibold"
                    >
                      {hashName(place.series)}
                    </Link>
                  ))
                ) : season ? (
                  <PageLinkToSeason season={season} className="max-w-full truncate font-semibold">
                    {hashName(season)}
                  </PageLinkToSeason>
                ) : null}
                <div className="w-24 shrink-0">
                  <InlineText
                    label="話数"
                    value={episode.label}
                    placeholder="第1話"
                    onCommit={(label) => update({ label })}
                    onPaste={onNamePaste}
                    className="h-7 font-semibold text-theme"
                  />
                </div>
                <label className="flex items-center gap-2">
                  <span className="label">{panel.collapsed ? "公開日" : "放送日"}</span>
                  <input
                    type="date"
                    value={episode.airedOn ?? ""}
                    onChange={(event) => update({ airedOn: event.target.value || null })}
                    className="field field-sm font-mono text-muted"
                  />
                </label>
              </div>
              {episode.airedOn === null && !panel.collapsed ? (
                <AiredOnSuggest
                  previous={panel.previous}
                  next={panel.next}
                  onPick={(airedOn) => update({ airedOn })}
                />
              ) : null}
              <TitleFields
                page={episode}
                onTitle={(title) => update({ title })}
                onAliases={(aliases) => update({ aliases })}
                onTitlePaste={onNamePaste}
              />
            </div>
            <ConflictWarning ids={panel.collapsed && season ? [episode.id, season.id] : [episode.id]} />
            <CopyMenu page={episode} />
            <DeleteButton
              message={`「${pageName(episode)}」を消す`}
              onDelete={() => {
                store.update((draft) => deleteEpisode(draft, episode.id));
                if (!season) {
                  navigate(paths.home);
                  return;
                }
                const target = openSeason(store.getSnapshot(), season.id);
                navigate(
                  target.kind === "episode" ? paths.episode(target.id) : paths.season(season.id),
                );
              }}
            />
          </div>
        </>
      }
      body={
        <>
          <BodyEditor page={episode} clock={() => currentTime(episode)} />
          {/* 画面下に固定するので、置く場所は見た目に関わらない */}
          <PlaybackBar episode={episode} onDuration={(duration) => update({ duration })} />
        </>
      }
      side={
        <>
          <SideBlock title="シーズン">
            <EpisodeSeason db={db} episode={episode} season={season} />
          </SideBlock>
          <SideBlock title="視聴ページ">
            {episode.source?.url ? (
              <a href={episode.source.url} target="_blank" rel="noreferrer" className="link text-sm">
                {episode.source.workTitle || new URL(episode.source.url).host}
              </a>
            ) : null}
            <InlineText
              label="視聴ページの URL"
              value={episode.source?.url ?? ""}
              placeholder="URL"
              onCommit={(value) =>
                store.update((draft) => setWatchUrl(draft, episode.id, value))
              }
              className="text-xs text-muted"
            />
          </SideBlock>
          {panel.collapsed || !season ? null : (
            <SideBlock title="前後の話">
              <Neighbor caption="前" episode={panel.previous} />
              <Neighbor caption="次" episode={panel.next} />
            </SideBlock>
          )}
          {panel.places.length > 0 ? (
            <SideBlock title="シリーズ">
              <SeasonPlaces places={panel.places} />
            </SideBlock>
          ) : null}
          <SideBlock title="キャラクター">
            <EpisodeCharacters db={db} episode={episode} season={season} />
          </SideBlock>
          {/* 用語はシーズンの用語集に入れるので、シーズンが決まるまで出さない */}
          {season ? (
            <SideBlock title="用語">
              <SeasonTerms db={db} season={season} />
            </SideBlock>
          ) : null}
        </>
      }
    />
  );
}

/**
 * 放送日が空のとき、前後の話の放送日から1週と2週ずらした日を出す。
 * 前回がいつか分かるよう、元の日付を1度だけ出し、ボタンはずらした週と月日だけにする
 */
function AiredOnSuggest({
  previous,
  next,
  onPick,
}: {
  previous: Episode | null;
  next: Episode | null;
  onPick: (airedOn: string) => void;
}) {
  const groups = airedOnCandidates(previous, next);
  if (groups.length === 0) return null;
  return (
    <div className="mb-1 space-y-1">
      {groups.map((group) => (
        <p key={group.from} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span>{group.from === "previous" ? "前回" : "次回"}</span>
          <DateText date={group.base} withYear />
          <span aria-hidden>→</span>
          {group.dates.map(({ weeks, date }) => (
            <button
              key={date}
              type="button"
              title={dateLabel(date)}
              onClick={() => onPick(date)}
              className="btn btn-sm font-normal text-muted"
            >
              {weeks > 0 ? `+${weeks}週` : `−${-weeks}週`}
              <DateText date={date} />
            </button>
          ))}
        </p>
      ))}
    </div>
  );
}

/** 日付は等幅で、曜日は本文の字で出す。等幅の字には日本語が無いことがある */
function DateText({ date, withYear = false }: { date: string; withYear?: boolean }) {
  return (
    <span>
      <span className="font-mono">{(withYear ? date : date.slice(5)).replaceAll("-", "/")}</span>(
      {weekdayOf(date)})
    </span>
  );
}

/** 作品名は長いことがあるので、折り返して高さを伸ばす */
const candidateClass = "btn h-auto min-h-9 w-full justify-start py-1.5 text-left whitespace-normal";

/** 入っているシーズン。未定なら、話の側からシーズンを選ぶか、作って入れる */
function EpisodeSeason({
  db,
  episode,
  season,
}: {
  db: Database;
  episode: Episode;
  season: Season | null;
}) {
  const store = useStore();
  if (season) {
    return (
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1">
          <PageLinkToSeason season={season}>{hashName(season)}</PageLinkToSeason>
        </span>
        <RemoveButton
          label={`${season.title} から外す`}
          onClick={() => store.update((draft) => setEpisodeSeason(draft, episode.id, null))}
        />
      </div>
    );
  }
  const put = (item: Season) =>
    store.update((draft) => setEpisodeSeason(draft, episode.id, item.id));
  const createAndPut = (title: string) =>
    store.update((draft) => {
      const created = createSeason(draft, { title, unit: "serial" });
      setEpisodeSeason(draft, episode.id, created.id);
    });
  // 視聴ページでの作品名に当たるシーズンを、打たなくても入れられるように出す
  const workTitle = episode.source?.workTitle ?? "";
  const candidates = seasonCandidates(db, workTitle);
  return (
    <div className="space-y-2">
      {candidates.map((item) => (
        <button key={item.id} type="button" onClick={() => put(item)} className={candidateClass}>
          {hashName(item)} に入れる
        </button>
      ))}
      {workTitle && candidates.length === 0 ? (
        <button type="button" onClick={() => createAndPut(workTitle)} className={candidateClass}>
          「{workTitle}」を作って入れる
        </button>
      ) : null}
      <PageSuggest
        label="入れるシーズン"
        placeholder="シーズンに入れる"
        pages={db.seasons}
        hintOf={(item) => item.aliases.join("、") || undefined}
        onPick={put}
        onCreate={createAndPut}
        createLabel={(text) => `「${text}」をシーズンとして作って入れる`}
      />
    </div>
  );
}

/** 話が1本の single でも、シーズンの面を直接開く */
function PageLinkToSeason({
  season,
  children,
  className = "",
}: {
  season: Season;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link to={paths.season(season.id)} className={`link text-sm ${className}`}>
      {children}
    </Link>
  );
}

function Neighbor({ caption, episode }: { caption: string; episode: Episode | null }) {
  return (
    <p className="flex items-baseline gap-3 text-sm">
      <span className="w-4 shrink-0 text-xs text-muted">{caption}</span>
      {episode ? <PageLink page={episode} /> : <span className="text-muted">なし</span>}
    </p>
  );
}

/**
 * 出演を上に、名簿にいて出演に無い人を「名簿から」の候補として下に薄く並べる。
 * 候補は + で、この話の出演に入れる。
 */
function EpisodeCharacters({
  db,
  episode,
  season,
}: {
  db: Database;
  episode: Episode;
  season: Season | null;
}) {
  const store = useStore();
  const characterById = new Map(db.characters.map((item) => [item.id, item]));
  const appeared = new Set(episode.appearances.map((item) => item.characterId));
  const rosterRest = (season?.characters ?? []).filter(
    (item) => !appeared.has(item.characterId) && characterById.has(item.characterId),
  );

  const appear = (characterId: string) =>
    store.update((draft) => addAppearance(draft, episode.id, { characterId }));

  const createAndAppear = (title: string) =>
    store.update((draft) => {
      const character = createCharacter(draft, { title });
      if (season) addSeasonCharacter(draft, season.id, { characterId: character.id });
      addAppearance(draft, episode.id, { characterId: character.id });
    });

  return (
    <div className="space-y-4">
      {episode.appearances.length > 0 ? (
        <ul className="space-y-3">
          {episode.appearances.map((row) => {
            const character = characterById.get(row.characterId);
            if (!character) return null;
            return (
              <li key={row.id}>
                <div className="flex items-center gap-2">
                  <PageLink page={character} />
                  <span className="min-w-0 flex-1 truncate text-xs text-muted">
                    {character.aliases.join("、")}
                  </span>
                  <RemoveButton
                    label={`${character.title} の出演を外す`}
                    onClick={() =>
                      store.update((draft) => removeAppearance(draft, episode.id, row.id))
                    }
                  />
                </div>
                <InlineText
                  label={`${character.title} のこの話でのメモ`}
                  value={row.note}
                  placeholder="この話でのメモ"
                  onCommit={(note) =>
                    store.update((draft) =>
                      updateAppearance(draft, episode.id, row.id, { note }),
                    )
                  }
                  className="text-xs text-muted"
                />
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* 名簿にいて出演に無い人は、まだ付いていない候補として薄く出す。出演の行と見分けられるように */}
      {rosterRest.length > 0 ? (
        <div>
          <p className="label mb-2">名簿から</p>
          <ul className="space-y-1">
            {rosterRest.map((row) => {
              const character = characterById.get(row.characterId) as Character;
              return (
                <li key={row.id} className="flex items-center gap-2">
                  <AddButton
                    label={`${character.title} をこの話に出す`}
                    onClick={() => appear(character.id)}
                  />
                  <Link
                    to={paths.character(character.id)}
                    className="text-sm text-muted hover:text-theme"
                  >
                    {character.title}
                  </Link>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted/70">
                    {character.aliases.join("、")}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <PageSuggest
        label="この話に出すキャラクター"
        placeholder="キャラクターを足す"
        pages={db.characters.filter((item) => !appeared.has(item.id))}
        hintOf={(character) => character.aliases.join("、") || undefined}
        onPick={(character) => appear(character.id)}
        onCreate={createAndAppear}
        createLabel={(text) => `「${text}」を作って足す`}
      />
    </div>
  );
}
