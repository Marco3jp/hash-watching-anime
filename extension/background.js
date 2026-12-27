import { newEpisodeUrl, watchUrlOf } from "./watch.js";

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== "watching" || !sender.tab) return;
  void openEpisode(message, sender.tab).catch(() => undefined);
});

async function openEpisode({ href, work, label, title }, player) {
  const url = watchUrlOf(href);
  if (!url) return;
  // 再生画面を読み込み直しただけなら、開いてある実況のタブをそのまま使う
  const key = `player:${player.id}`;
  const before = (await chrome.storage.session.get(key))[key];
  if (before?.url === url && (await tabExists(before.tabId))) return;
  const tab = await openTab(newEpisodeUrl({ url, work, label, title }), player);
  await chrome.storage.session.set({ [key]: { url, tabId: tab.id } });
}

async function tabExists(tabId) {
  return chrome.tabs.get(tabId).then(
    () => true,
    () => false,
  );
}

/**
 * 再生画面はふつうポップアップの別ウィンドウで開くので、実況は元のウィンドウに開いて前に出す。
 * 再生画面がふつうのタブなら、映像を隠さないよう後ろに開く
 */
async function openTab(url, player) {
  const { type } = await chrome.windows.get(player.windowId);
  if (type === "normal") {
    return chrome.tabs.create({
      url,
      windowId: player.windowId,
      index: player.index + 1,
      active: false,
    });
  }
  const windows = await chrome.windows.getAll({ windowTypes: ["normal"] });
  const target = windows.find((item) => item.incognito === player.incognito);
  if (target) return chrome.tabs.create({ url, windowId: target.id });
  const created = await chrome.windows.create({ url, incognito: player.incognito, focused: false });
  return created.tabs[0];
}

chrome.tabs.onRemoved.addListener((tabId) => {
  void chrome.storage.session.remove(`player:${tabId}`);
});
