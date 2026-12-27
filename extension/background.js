import { readSettings } from "./settings.js";
import { newEpisodeUrl, watchUrlOf } from "./watch.js";

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "watching" && sender.tab) {
    void openOnPlay(message.episode, sender.tab).catch(() => undefined);
  }
  // popup.js から。メニューはタブを開くと閉じて処理も止まるので、ここで開く
  if (message?.type === "open" && sender.url?.startsWith(chrome.runtime.getURL(""))) {
    void openAsked(message.episode, message.playerId).catch(() => undefined);
  }
});

/** 再生が始まったとき。再生画面を読み込み直しただけなら、開いてある実況のタブをそのまま使う */
async function openOnPlay(episode, player) {
  const target = await targetOf(episode);
  if (!target) return;
  const key = keyOf(player.id);
  const before = (await chrome.storage.session.get(key))[key];
  if (before?.target === target && (await tabExists(before.tabId))) return;
  await open(target, player, false);
}

/** メニューで選んだとき。前に開いたタブは別のページへ移っているかもしれないので、いつも新しく開く */
async function openAsked(episode, playerId) {
  const target = await targetOf(episode);
  if (target) await open(target, await chrome.tabs.get(playerId), true);
}

async function targetOf({ href, work, label, title }) {
  const url = watchUrlOf(href);
  if (!url) return null;
  const { appUrl } = await readSettings();
  return newEpisodeUrl(appUrl, { url, work, label, title });
}

async function open(target, player, asked) {
  const tab = await openTab(target, player, asked);
  await chrome.storage.session.set({ [keyOf(player.id)]: { target, tabId: tab.id } });
}

function keyOf(playerId) {
  return `player:${playerId}`;
}

async function tabExists(tabId) {
  return chrome.tabs.get(tabId).then(
    () => true,
    () => false,
  );
}

/**
 * 再生画面はふつうポップアップの別ウィンドウで開くので、実況は最後に使ったふつうのウィンドウに開く。
 * 再生画面がふつうのタブなら隣に開く。勝手に開くときは、映像を隠さないよう後ろに開く
 */
async function openTab(url, player, asked) {
  const { type } = await chrome.windows.get(player.windowId);
  if (type === "normal") {
    return chrome.tabs.create({
      url,
      windowId: player.windowId,
      index: player.index + 1,
      active: asked,
    });
  }
  const target = await chrome.windows
    .getLastFocused({ windowTypes: ["normal"] })
    .catch(() => null);
  if (target && target.incognito === player.incognito) {
    return chrome.tabs.create({ url, windowId: target.id });
  }
  const created = await chrome.windows.create({
    url,
    incognito: player.incognito,
    focused: asked,
  });
  return created.tabs[0];
}

chrome.tabs.onRemoved.addListener((tabId) => {
  void chrome.storage.session.remove(keyOf(tabId));
});
