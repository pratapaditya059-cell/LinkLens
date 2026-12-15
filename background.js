importScripts(
  "vendor/domains.js",
  "lib/links.js",
  "lib/expand.js",
  "lib/feed.js",
);
var DEFAULT_SETTINGS = {
  enabled: true,
  hoverDelayMs: 450,
  autoExpand: true,
  warnOnMismatch: true,
  contextMenu: true,
  shorteners: shorteners.slice(),
  // Threat-intelligence layer
  threatIntel: true, // master toggle for phishing/threat detection
  useLocalDb: true, // use the local threat database (vs. nothing remote)
  heuristics: {
    punycode: true,
    lookalike: true,
    atSign: true,
    ipHost: true,
    suspiciousDomain: true,
    deepSubdomains: true,
    longUrl: true,
    encoded: true,
    port: true,
    credentials: true,
    manyRedirects: true,
  },
};

var HISTORY_KEY = "linklens.history";
var SETTINGS_KEY = "linklens.settings";
var MAX_HISTORY = 30;
async function getSettings() {
  var data = await chrome.storage.local.get(SETTINGS_KEY);
  var stored = data[SETTINGS_KEY] || {};
  var merged = Object.assign({}, DEFAULT_SETTINGS, stored);
  merged.heuristics = Object.assign(
    {},
    DEFAULT_SETTINGS.heuristics,
    stored.heuristics || {},
  );
  return merged;
}
let historyQueue = Promise.resolve();
function updateHistory(action) {
  historyQueue = historyQueue
    .catch(() => {})
    .then(async () => {
      const list =
        (await chrome.storage.local.get(HISTORY_KEY))[HISTORY_KEY] || [];
      const safe = list
        .map((item) => ({
          from: parseLink(item.from)?.hostname || item.from,
          final: parseLink(item.final)?.hostname || item.final,
          time: item.time,
          level: item.level,
        }))
        .filter((item) =>
          [item.from, item.final].every(
            (host) => typeof host === "string" && /^[\w.:[\]-]+$/.test(host),
          ),
        );
      await chrome.storage.local.set({
        [HISTORY_KEY]: action(safe).slice(0, MAX_HISTORY),
      });
    });
  return historyQueue;
}
async function inspect(msg, sender) {
  const settings = await getSettings();
  if (!settings.enabled) return { error: "LinkLens is paused." };
  const original = parseLink(msg.url);
  if (!original) return { error: "Enter an HTTP or HTTPS address." };
  let final = original,
    hops = 0,
    failed = false;
  const short = settings.shorteners.some(
    (s) =>
      s && (original.hostname === s || original.hostname.endsWith("." + s)),
  );
  const automatic =
    msg.hover === true &&
    short &&
    settings.autoExpand &&
    !original.port &&
    !clean(original).protectedLink;
  const attempted = msg.expand === true || automatic;
  let httpStatus;
  if (attempted) {
    try {
      ({ final, hops, httpStatus } = await expandLink(original));
    } catch {
      failed = true;
    }
  }
  const info = inspectLink(final, msg.linkText, settings, hops);
  const enabled = settings.threatIntel && settings.useLocalDb;
  const feed = enabled ? await loadFeed() : null;
  const hit = feed?.entries.get(lookupKey(final.href));
  const status = !enabled
    ? "Disabled"
    : !feed
      ? "Unavailable"
      : hit
        ? "Reported by PhishTank"
        : Date.now() - feed.updatedAt > 86400000
          ? "Old database · no match"
          : "Checked · no match";
  const changed = final.href !== original.href;
  if (
    changed &&
    !sender.tab?.incognito &&
    !chrome.extension?.inIncognitoContext
  ) {
    await updateHistory((list) => [
      {
        from: original.hostname,
        final: info.host,
        time: Date.now(),
        level: hit ? "reported" : info.warnings.length ? "review" : "clear",
      },
      ...list,
    ]).catch(() => {});
  }
  return {
    ...info,
    original: original.href,
    final: final.href,
    changed,
    short,
    failed,
    attempted,
    httpStatus,
    hit,
    status,
    updatedAt: feed?.updatedAt,
  };
}
async function handle(msg, sender) {
  switch (msg.type) {
    case "inspect":
      return inspect(msg, sender);
    case "clear":
      await updateHistory(() => []);
      return { ok: true };
    case "linklens-defaults":
      return { settings: DEFAULT_SETTINGS };
    case "linklens-threat-status": {
      const s = await getSettings();
      return {
        status: await feedStatus(),
        threatIntel: s.threatIntel,
        useLocalDb: s.useLocalDb,
        enabled: s.enabled,
      };
    }
    case "linklens-threat-sync-now":
      return { result: await syncFeed() };
    case "linklens-copy":
      return { ok: await copyToClipboard(msg.text) };
  }
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.type === "linklens-offscreen-copy") return;
  handle(msg, sender).then(reply, () =>
    reply({ error: "Inspection unavailable. Please retry." }),
  );
  return true;
});
let menuQueue = Promise.resolve();
function updateMenu() {
  menuQueue = menuQueue.catch(() => {}).then(rebuildMenu);
  return menuQueue;
}
async function rebuildMenu() {
  const s = await getSettings();
  await chrome.contextMenus.removeAll();
  if (s.contextMenu && s.enabled)
    chrome.contextMenus.create({
      id: "inspect",
      title: "Inspect & copy clean link",
      contexts: ["link"],
      targetUrlPatterns: ["http://*/*", "https://*/*"],
    });
}
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "inspect" || !tab?.id) return;
  try {
    await chrome.tabs.sendMessage(
      tab.id,
      { type: "show", url: info.linkUrl },
      { frameId: info.frameId || 0 },
    );
  } catch {
    await chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
  }
});
async function scheduledUpdate() {
  const s = await getSettings();
  if (!s.enabled || !s.threatIntel || !s.useLocalDb) return;
  const { lastChecked } = await feedStatus();
  if (!lastChecked || Date.now() - lastChecked >= 6 * 3600000) await syncFeed();
}
async function start() {
  await updateHistory((list) => list);
  const s = await getSettings();
  delete s.expandMode;
  await chrome.storage.local.set({ [SETTINGS_KEY]: s });
  await updateMenu();
  if (!(await chrome.alarms.get("linklens-threat-sync")))
    chrome.alarms.create("linklens-threat-sync", { periodInMinutes: 360 });
  await scheduledUpdate();
}
chrome.runtime.onInstalled.addListener(start);
chrome.runtime.onStartup.addListener(start);
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "linklens-threat-sync") scheduledUpdate();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[SETTINGS_KEY]) {
    updateMenu();
    scheduledUpdate();
  }
});
var offscreenReady = null;

async function ensureOffscreen() {
  if (offscreenReady) return offscreenReady;
  offscreenReady = (async function () {
    var contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [chrome.runtime.getURL("offscreen.html")],
    });
    if (!contexts.length) {
      await chrome.offscreen.createDocument({
        url: "offscreen.html",
        reasons: ["CLIPBOARD"],
        justification:
          "Copy the cleaned link URL to the clipboard on user request.",
      });
    }
    return true;
  })().catch(function (err) {
    offscreenReady = null;
    return false;
  });
  return offscreenReady.finally(() => {
    offscreenReady = null;
  });
}

async function copyToClipboard(text) {
  var ok = await ensureOffscreen();
  if (!ok) return false;
  return new Promise(function (resolve) {
    chrome.runtime.sendMessage(
      { type: "linklens-offscreen-copy", text: text },
      function (resp) {
        resolve(!chrome.runtime.lastError && !!(resp && resp.ok));
      },
    );
  });
}
