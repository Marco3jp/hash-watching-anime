/**
 * 再生画面に出た作品名、話数、題名と、動画の状態を background.js へ渡す。popup.js に聞かれたら、いまの話を返す。
 * 動画は読むだけで、動かさない。
 * record.js と同じく、console を使わず、例外を投げず、ページを書き換えない
 */
(() => {
  let sent = "";
  /** いま再生している話。題名が出るまでは null */
  let playing = null;
  let sentAt = 0;
  /** 動いている間に、ずれを直すために送る間隔。ミリ秒 */
  const INTERVAL = 5000;
  const EVENTS = [
    "loadedmetadata",
    "play",
    "playing",
    "pause",
    "waiting",
    "seeking",
    "seeked",
    "ratechange",
    "canplay",
    "ended",
  ];

  function partIdNow() {
    return new URLSearchParams(location.search).get("partId");
  }

  /** いまの動画の状態。次の話の題名が出るまでと、動画を読み込むまでは null */
  function stateNow() {
    const video = document.getElementById("video");
    if (!playing || partIdNow() !== sent) return null;
    if (!(video instanceof HTMLVideoElement) || video.readyState < HTMLMediaElement.HAVE_METADATA) {
      return null;
    }
    return {
      href: playing.href,
      position: video.currentTime,
      playing:
        !video.paused &&
        !video.ended &&
        !video.seeking &&
        video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA,
      rate: video.playbackRate,
      duration: Number.isFinite(video.duration) ? video.duration : null,
      at: Date.now(),
    };
  }

  function sendState() {
    const state = stateNow();
    if (!state) return;
    sentAt = state.at;
    chrome.runtime.sendMessage({ type: "state", state }).catch(() => undefined);
  }

  function text(info, name) {
    return (info.querySelector(name)?.textContent ?? "").trim();
  }

  function check() {
    const info = document.getElementById("backInfo");
    if (!info?.classList.contains("loaded")) return;
    const partId = partIdNow();
    if (!partId || partId === sent) return;
    const work = text(info, ".backInfoTxt1");
    const label = text(info, ".backInfoTxt2");
    const title = text(info, ".backInfoTxt3");
    if (!work && !title) return;
    sent = partId;
    playing = { href: location.href, work, label, title };
    chrome.runtime.sendMessage({ type: "watching", episode: playing }).catch(() => undefined);
    sendState();
  }

  function safely(work) {
    try {
      work();
    } catch {
      stop();
    }
  }

  function onVideo(event) {
    if (event.target?.id === "video") safely(sendState);
  }

  function onTime(event) {
    if (event.target?.id === "video" && Date.now() - sentAt >= INTERVAL) safely(sendState);
  }

  function onHide() {
    safely(() => {
      chrome.runtime.sendMessage({ type: "gone" }).catch(() => undefined);
    });
  }

  /** 拡張機能を入れ直した後の古いタブでは、chrome.runtime を使えない。聞くのをやめる */
  function stop() {
    observer.disconnect();
    for (const name of EVENTS) document.removeEventListener(name, onVideo, true);
    document.removeEventListener("timeupdate", onTime, true);
    window.removeEventListener("pagehide", onHide);
  }

  // 次の話へ移ると、URL が先に変わり、前の話の題名がしばらく残る。
  // URL の変化では動かず、題名が差し替わったときにだけ見る
  const observer = new MutationObserver((records) => {
    if (records.some((record) => record.target.parentElement?.closest("#backInfo"))) {
      safely(check);
    }
  });
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type === "playing") reply(playing);
    if (message?.type === "state?") reply(stateNow());
  });
  observer.observe(document, { childList: true, subtree: true });
  // 動画のイベントは親へ伝わらないので、document で先に受ける。video が作り直されても拾える
  for (const name of EVENTS) document.addEventListener(name, onVideo, true);
  document.addEventListener("timeupdate", onTime, true);
  window.addEventListener("pagehide", onHide);
  safely(check);
})();
