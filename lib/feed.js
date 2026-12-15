const feedKey = "linklens.feed.v3";
const feedUrl = "https://data.phishtank.com/data/online-valid.json.gz";
let cachedFeed, refresh;
function lookupKey(value) {
  const url = parseLink(value);
  if (!url) return null;
  url.hash = "";
  return url.href;
}
function buildFeed(rows) {
  if (!Array.isArray(rows)) throw Error("Invalid feed format");
  const entries = new Map();
  for (const row of rows) {
    if (row?.verified !== "yes" || row.online !== "yes") continue;
    const key = lookupKey(row.url);
    if (key) entries.set(key, String(row.target || "Unknown"));
  }
  if (!entries.size) throw Error("Empty feed");
  return [...entries];
}
async function loadFeed() {
  if (!cachedFeed)
    cachedFeed = chrome.storage.local
      .get(feedKey)
      .then((data) => {
        const feed = data[feedKey];
        return feed?.rows?.length
          ? { updatedAt: feed.updatedAt, entries: new Map(feed.rows) }
          : null;
      })
      .catch(() => {
        cachedFeed = null;
        return null;
      });
  return cachedFeed;
}
async function feedStatus() {
  const feed = await loadFeed();
  const { feedError, lastChecked } = await chrome.storage.local.get([
    "feedError",
    "lastChecked",
  ]);
  return {
    updatedAt: feed?.updatedAt,
    count: feed?.entries.size || 0,
    lastError: feedError,
    lastChecked,
  };
}
async function syncFeed() {
  if (refresh) return refresh;
  refresh = (async () => {
    try {
      const response = await fetch(feedUrl, {
        credentials: "omit",
        signal: AbortSignal.timeout(60000),
        cache: "no-cache",
      });
      if (!response.ok || !response.url.startsWith("https://"))
        throw Error("Feed request failed");
      const bytes = new Uint8Array(await response.arrayBuffer());
      const stream = new Blob([bytes]).stream();
      const data = await new Response(
        bytes[0] === 31 && bytes[1] === 139
          ? stream.pipeThrough(new DecompressionStream("gzip"))
          : stream,
      ).json();
      const rows = buildFeed(data);
      const updatedAt = Date.now();
      await chrome.storage.local.set({
        [feedKey]: { updatedAt, rows },
        feedError: "",
        lastChecked: updatedAt,
      });
      cachedFeed = Promise.resolve({ updatedAt, entries: new Map(rows) });
      return { ok: true, count: rows.length };
    } catch {
      await chrome.storage.local.set({
        feedError: "Refresh failed. Check connection or retry later.",
        lastChecked: Date.now(),
      });
      return { ok: false, error: "Could not refresh PhishTank" };
    }
  })().finally(() => {
    refresh = null;
  });
  return refresh;
}
