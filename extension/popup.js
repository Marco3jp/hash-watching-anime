import { appUrlOf, readSettings, saveAppUrl, saveRecording } from "./settings.js";

const byId = (id) => document.getElementById(id);

/**
 * 再生中の話を、開いている全部のタブに聞いて集める。
 * 再生画面はツールバーの無いポップアップで開くので、いま見ているタブだけでは見つからない
 */
async function findPlaying() {
  const tabs = await chrome.tabs.query({});
  const found = await Promise.all(
    tabs.map((tab) =>
      chrome.tabs.sendMessage(tab.id, { type: "playing" }).then(
        (episode) => (episode ? [{ playerId: tab.id, episode }] : []),
        // player.js の入っていないタブ
        () => [],
      ),
    ),
  );
  return found.flat();
}

async function showPlaying() {
  const playing = await findPlaying();
  byId("playing").hidden = playing.length === 0;
  byId("episodes").replaceChildren(
    ...playing.map(({ playerId, episode }) => {
      const button = document.createElement("button");
      button.type = "button";
      const work = document.createElement("small");
      work.textContent = episode.work;
      button.append([episode.label, episode.title].filter(Boolean).join(" "), work);
      button.addEventListener("click", async () => {
        await chrome.runtime.sendMessage({ type: "open", playerId, episode }).catch(() => undefined);
        window.close();
      });
      const item = document.createElement("li");
      item.append(button);
      return item;
    }),
  );
}

async function showSettings() {
  const { appUrl, recording } = await readSettings();
  byId("app-url").value = appUrl;
  byId("recording").checked = recording;
}

byId("app-url").addEventListener("change", async (event) => {
  const appUrl = appUrlOf(event.target.value);
  // 読めないものは保存せず、前の値に戻す
  if (appUrl !== null) await saveAppUrl(appUrl);
  await showSettings();
});

byId("recording").addEventListener("change", (event) => saveRecording(event.target.checked));

async function readLog() {
  const items = await chrome.storage.local.get(null);
  return Object.keys(items)
    .filter((key) => key.startsWith("log:"))
    .sort()
    .map((key) => ({ key, entry: items[key] }));
}

async function showLog() {
  const log = await readLog();
  byId("count").textContent = `${log.length} 件`;
  byId("save").disabled = log.length === 0;
  byId("clear").disabled = log.length === 0;
}

byId("save").addEventListener("click", async () => {
  const log = await readLog();
  const text = JSON.stringify(log.map((item) => item.entry), null, 2);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `watching-anime-log-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
});

byId("clear").addEventListener("click", async () => {
  if (!window.confirm("記録を消す")) return;
  await chrome.storage.local.remove((await readLog()).map((item) => item.key));
  await showLog();
});

void showPlaying();
void showSettings();
void showLog();
