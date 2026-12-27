/**
 * メニューの「記録する」をオンにしている間、視聴ページのつくりを chrome.storage.local に記録する。
 *
 * dアニメストア側のエラー収集に混ざらないよう、次を守る。
 * - console を使わない。例外は外へ投げず、記録の中に残す
 * - ページの DOM、window、history を書き換えない
 * - dアニメストアへ通信しない
 */
(() => {
  /** 再生画面。renewal は新しい画面の設定（Cookie の renewal_pc_layout）のとき */
  const PLAYER =
    /^\/animestore\/(?:sc_(?:d_)?pc(?:_l)?$|renewal\/(?:works\/[^/]+\/parts\/[^/]+\/play|playlists\/))/;
  /** URL が変わってから記録するまでの秒数。題名は URL より後に差し替わるので、時間を置いて何度か撮る */
  const DELAYS = [0, 1, 3, 10, 30];
  const MAX_NODES = 400;
  const MAX_TEXT = 80;
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "INPUT", "TEXTAREA", "TEMPLATE"]);

  let href = "";
  let last = "";
  let timers = [];

  function isPlayer() {
    if (PLAYER.test(location.pathname)) return true;
    return (
      location.pathname.startsWith("/animestore/renewal/") &&
      document.querySelector("video") !== null
    );
  }

  /** 認証の値などが入りうるので、話と作品を指すもの以外は名前だけ残す */
  function pageUrl() {
    const keep = new Set(["partId", "workId", "playlistId", "playlistIndex"]);
    const query = [...new URLSearchParams(location.search)].map(([name, value]) =>
      keep.has(name) ? `${name}=${value}` : name,
    );
    return `${location.origin}${location.pathname}${query.length > 0 ? `?${query.join("&")}` : ""}`;
  }

  function nameOf(element) {
    const id = element.id ? `#${element.id}` : "";
    const classes = [...element.classList].map((name) => `.${name}`).join("");
    return `${element.tagName.toLowerCase()}${id}${classes}`;
  }

  function outline(root, parents, nodes) {
    for (const element of root.children) {
      if (nodes.length >= MAX_NODES) return;
      if (SKIP.has(element.tagName)) continue;
      const path = [...parents, nameOf(element)];
      const text = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.data)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, MAX_TEXT);
      if (text) nodes.push({ path: path.slice(-4).join(" > "), text });
      outline(element, path, nodes);
      if (element.shadowRoot) outline(element.shadowRoot, [...path, "(shadow)"], nodes);
    }
  }

  function snapshot() {
    const nodes = [];
    if (document.body) outline(document.body, [], nodes);
    return {
      url: pageUrl(),
      title: document.title,
      videos: [...document.querySelectorAll("video")].map((video) => ({
        path: nameOf(video),
        duration: Number.isFinite(video.duration) ? video.duration : null,
        readyState: video.readyState,
      })),
      iframes: document.querySelectorAll("iframe").length,
      nodes,
    };
  }

  async function record(delay) {
    try {
      if (!isPlayer()) return;
      const recording = "setting:recording";
      if ((await chrome.storage.local.get(recording))[recording] !== true) return;
      let page;
      try {
        page = snapshot();
      } catch (caught) {
        page = { url: pageUrl(), error: String(caught) };
      }
      const json = JSON.stringify(page);
      if (json === last) return;
      last = json;
      const time = new Date().toISOString();
      await chrome.storage.local.set({
        [`log:${time}:${crypto.randomUUID()}`]: { time, delay, ...page },
      });
    } catch {
      // 拡張機能を入れ直した後の古いタブでは、chrome.storage を使えない。止めるだけにする
      stop();
    }
  }

  function onTick() {
    if (location.href === href) return;
    href = location.href;
    for (const timer of timers) clearTimeout(timer);
    timers = DELAYS.map((delay) => setTimeout(() => void record(delay), delay * 1000));
  }

  function stop() {
    clearInterval(watch);
    for (const timer of timers) clearTimeout(timer);
  }

  // 次の話へは pushState で移る。別の実行環境からは pushState を拾えないので、URL を見比べる
  const watch = setInterval(onTick, 500);
  onTick();
})();
