/**
 * アプリのページと background.js の間を取り次ぐ。
 * ページからは「この URL を再生している画面はあるか」を受け、再生画面の状態をページへ渡す。
 */
(() => {
  /** src/model/playerState.ts の playerChannel と同じ文字列にする */
  const channel = "hash-watching-anime:player";

  function toPage(body) {
    window.postMessage({ channel, to: "page", body }, location.origin);
  }

  window.addEventListener("message", async (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    if (event.data?.channel !== channel || event.data.to !== "extension") return;
    const { url } = event.data;
    if (typeof url !== "string") return;
    let states = [];
    try {
      states = (await chrome.runtime.sendMessage({ type: "ask", url })) ?? [];
    } catch {
      // 拡張機能を入れ直した後の古いタブ。もう状態は届かないので、無いと答えて手動の時計に戻す
    }
    toPage({ type: "answer", url, states });
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "state") toPage({ type: "state", state: message.state });
    if (message?.type === "gone") toPage({ type: "gone", playerId: message.playerId });
  });
})();
