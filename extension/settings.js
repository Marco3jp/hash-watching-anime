/** 開くアプリ。末尾の / まで入れる */
export const defaultAppUrl = "https://marco3jp.github.io/hash-watching-anime/";

const appUrlKey = "setting:appUrl";
/** record.js はモジュールではないので、同じ名前を直に書いている */
const recordingKey = "setting:recording";

export async function readSettings() {
  const items = await chrome.storage.local.get([appUrlKey, recordingKey]);
  return {
    appUrl: items[appUrlKey] ?? defaultAppUrl,
    recording: items[recordingKey] === true,
  };
}

/** 初めの値と同じなら持たない。公開先が変わったときに、新しい初めの値を使うため */
export async function saveAppUrl(appUrl) {
  if (appUrl === defaultAppUrl) await chrome.storage.local.remove(appUrlKey);
  else await chrome.storage.local.set({ [appUrlKey]: appUrl });
}

export async function saveRecording(recording) {
  await chrome.storage.local.set({ [recordingKey]: recording });
}

/** 打った文字を、開く先の URL に直す。空なら初めの値。URL として読めなければ null */
export function appUrlOf(text) {
  const value = text.trim();
  if (!value) return defaultAppUrl;
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return `${url.origin}${url.pathname.replace(/\/*$/, "/")}`;
}
