const byId = (id) => document.getElementById(id);
const settingsKey = "linklens.settings",
  historyKey = "linklens.history";
const enabled = byId("enabled"),
  result = byId("result");
async function load() {
  const data = await chrome.storage.local.get([settingsKey, historyKey]);
  const settings = data[settingsKey] || {};
  enabled.checked = settings.enabled !== false;
  byId("inspect").disabled = !enabled.checked;
  const list = byId("history");
  list.replaceChildren();
  for (const entry of (data[historyKey] || []).slice(0, 12)) {
    const item = document.createElement("div");
    item.className = "hist-item";
    item.textContent =
      entry.from +
      " → " +
      entry.final +
      " · " +
      new Date(entry.time).toLocaleTimeString() +
      (entry.level === "reported"
        ? " · Reported"
        : entry.level === "review"
          ? " · Review"
          : "");
    list.append(item);
  }
  if (!list.children.length) list.textContent = "No redirects recorded.";
  const line = byId("dbline");
  try {
    const {
      status,
      threatIntel,
      useLocalDb,
      enabled: active,
    } = await chrome.runtime.sendMessage({ type: "linklens-threat-status" });
    const state =
      !active || !threatIntel || !useLocalDb
        ? "Disabled"
        : !status.updatedAt
          ? "Unavailable"
          : status.count.toLocaleString() + " entries";
    line.textContent =
      "PhishTank · " +
      state +
      (status.updatedAt
        ? " · " + new Date(status.updatedAt).toLocaleString()
        : "") +
      (status.lastError ? " · " + status.lastError : "");
  } catch {
    line.textContent = "PhishTank · Unavailable";
  }
}
byId("lookup").onsubmit = (e) => {
  e.preventDefault();
  showInspection(result, byId("url").value.trim(), "", () =>
    result.replaceChildren(),
  );
};
enabled.onchange = async () => {
  const data = await chrome.storage.local.get(settingsKey);
  await chrome.storage.local.set({
    [settingsKey]: { ...data[settingsKey], enabled: enabled.checked },
  });
  result.replaceChildren();
  await load();
};
byId("clear").onclick = async () => {
  await chrome.runtime.sendMessage({ type: "clear" });
  load();
};
byId("options").onclick = () => chrome.runtime.openOptionsPage();
chrome.storage.onChanged.addListener((changes) => {
  if (changes[historyKey] || changes.lastChecked) load();
});
load();
