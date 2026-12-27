const count = document.getElementById("count");
const save = document.getElementById("save");
const clear = document.getElementById("clear");

async function readLog() {
  const items = await chrome.storage.local.get(null);
  return Object.keys(items)
    .filter((key) => key.startsWith("log:"))
    .sort()
    .map((key) => ({ key, entry: items[key] }));
}

async function show() {
  const log = await readLog();
  count.textContent = `${log.length} 件`;
  save.disabled = log.length === 0;
  clear.disabled = log.length === 0;
}

save.addEventListener("click", async () => {
  const log = await readLog();
  const text = JSON.stringify(log.map((item) => item.entry), null, 2);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `watching-anime-log-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
});

clear.addEventListener("click", async () => {
  if (!window.confirm("記録を消す")) return;
  await chrome.storage.local.remove((await readLog()).map((item) => item.key));
  await show();
});

void show();
