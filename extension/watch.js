/** 視聴ページの URL から、話を指すところだけを残す。再生位置などが違っても同じ話とみなすため */
export function watchUrlOf(href) {
  const url = new URL(href);
  const partId = url.searchParams.get("partId");
  return partId ? `${url.origin}${url.pathname}?partId=${encodeURIComponent(partId)}` : null;
}

/** アプリの、開くと話ができるページ */
export function newEpisodeUrl(appUrl, { url, work, label, title }) {
  const query = new URLSearchParams({ title, label, work, url });
  return `${appUrl}episodes/new?${query}`;
}
