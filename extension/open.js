/**
 * 再生画面に出た作品名、話数、題名を background.js へ渡す。popup.js に聞かれたら、いまの話を返す。
 * record.js と同じく、console を使わず、例外を投げず、ページを書き換えない
 */
(() => {
  let sent = "";
  /** いま再生している話。題名が出るまでは null */
  let playing = null;

  function text(info, name) {
    return (info.querySelector(name)?.textContent ?? "").trim();
  }

  function check() {
    const info = document.getElementById("backInfo");
    if (!info?.classList.contains("loaded")) return;
    const partId = new URLSearchParams(location.search).get("partId");
    if (!partId || partId === sent) return;
    const work = text(info, ".backInfoTxt1");
    const label = text(info, ".backInfoTxt2");
    const title = text(info, ".backInfoTxt3");
    if (!work && !title) return;
    sent = partId;
    playing = { href: location.href, work, label, title };
    chrome.runtime.sendMessage({ type: "watching", episode: playing }).catch(() => undefined);
  }

  function safeCheck() {
    try {
      check();
    } catch {
      // 拡張機能を入れ直した後の古いタブでは、chrome.runtime を使えない
      observer.disconnect();
    }
  }

  // 次の話へ移ると、URL が先に変わり、前の話の題名がしばらく残る。
  // URL の変化では動かず、題名が差し替わったときにだけ見る
  const observer = new MutationObserver((records) => {
    if (records.some((record) => record.target.parentElement?.closest("#backInfo"))) safeCheck();
  });
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type === "playing") reply(playing);
  });
  observer.observe(document, { childList: true, subtree: true });
  safeCheck();
})();
