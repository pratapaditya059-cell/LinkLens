/* LinkLens options page logic. */
(function () {
  "use strict";
  var SETTINGS_KEY = "linklens.settings";
  var els = {};
  [
    "enabled",
    "autoExpand",
    "warnMismatch",
    "contextMenu",
    "hoverDelay",
    "delayVal",
    "shorteners",
    "save",
    "resetAll",
    "resetShorteners",
    "status",
    "threatIntel",
    "useLocalDb",
    "dbStatus",
    "updateDb",
  ].forEach(function (id) {
    els[id] = document.getElementById(id);
  });
  var heurEls = Array.prototype.slice.call(
    document.querySelectorAll("input[data-heur]"),
  );

  function showStatus(msg) {
    els.status.textContent = msg;
    setTimeout(function () {
      els.status.textContent = "";
    }, 2500);
  }

  function fmtTime(ms) {
    if (!ms) return "never";
    return new Date(ms).toLocaleString();
  }

  function refreshDbStatus() {
    els.dbStatus.textContent = "Loading database status…";
    chrome.runtime
      .sendMessage({ type: "linklens-threat-status" })
      .then(function (resp) {
        if (!resp || !resp.status) {
          els.dbStatus.textContent = "Database status unavailable.";
          return;
        }
        var st = resp.status;
        var parts = [
          "Source: PhishTank",
          resp.enabled && resp.threatIntel && resp.useLocalDb
            ? st.updatedAt
              ? "Enabled"
              : "Unavailable"
            : "Disabled",
        ];
        parts.push("Entries: " + (st.count || 0).toLocaleString());
        parts.push("Last updated: " + fmtTime(st.updatedAt));
        if (st.lastError) parts.push("Last error: " + st.lastError);
        els.dbStatus.textContent = parts.join(" · ");
      })
      .catch(function () {
        els.dbStatus.textContent = "Database status unavailable.";
      });
  }

  function load() {
    chrome.storage.local.get(SETTINGS_KEY).then(function (data) {
      var s = data[SETTINGS_KEY] || {};
      els.autoExpand.checked = s.autoExpand !== false;
      els.enabled.checked = s.enabled !== false;

      els.warnMismatch.checked = s.warnOnMismatch !== false;

      els.contextMenu.checked = s.contextMenu !== false;
      els.threatIntel.checked = s.threatIntel !== false;
      els.useLocalDb.checked = s.useLocalDb !== false;
      els.hoverDelay.value = s.hoverDelayMs || 450;
      els.delayVal.textContent = els.hoverDelay.value;
      els.shorteners.value = (s.shorteners || []).join("\n");
      var h = s.heuristics || {};
      heurEls.forEach(function (input) {
        var k = input.getAttribute("data-heur");
        input.checked = h[k] !== false;
      });
    });
    refreshDbStatus();
  }

  els.hoverDelay.addEventListener("input", function () {
    els.delayVal.textContent = els.hoverDelay.value;
  });

  els.updateDb.addEventListener("click", function () {
    els.dbStatus.textContent = "Updating…";
    chrome.runtime
      .sendMessage({ type: "linklens-threat-sync-now" })
      .then(function (resp) {
        refreshDbStatus();
        var r = resp && resp.result;
        showStatus(
          r && r.ok
            ? "Database updated ✓ (" +
                (r.count || 0).toLocaleString() +
                " entries)"
            : "Update failed: " + ((r && r.error) || "unknown"),
        );
      })
      .catch(function () {
        refreshDbStatus();
        showStatus("Update failed.");
      });
  });

  els.save.addEventListener("click", function () {
    var list = els.shorteners.value
      .split("\n")
      .map(function (l) {
        return l.trim().toLowerCase();
      })
      .filter(Boolean);
    var heur = {};
    heurEls.forEach(function (input) {
      heur[input.getAttribute("data-heur")] = input.checked;
    });
    var patch = {
      enabled: els.enabled.checked,
      autoExpand: els.autoExpand.checked,

      warnOnMismatch: els.warnMismatch.checked,
      contextMenu: els.contextMenu.checked,
      threatIntel: els.threatIntel.checked,
      useLocalDb: els.useLocalDb.checked,
      heuristics: heur,
      hoverDelayMs: parseInt(els.hoverDelay.value, 10) || 450,
      shorteners: list,
    };
    chrome.storage.local
      .get(SETTINGS_KEY)
      .then(function (data) {
        var s = Object.assign({}, data[SETTINGS_KEY], patch);
        return chrome.storage.local.set({ [SETTINGS_KEY]: s });
      })
      .then(function () {
        showStatus("Saved ✓");
        refreshDbStatus();
      });
  });

  els.resetShorteners.addEventListener("click", function () {
    chrome.runtime
      .sendMessage({ type: "linklens-defaults" })
      .then(function (resp) {
        if (resp && resp.settings) {
          els.shorteners.value = resp.settings.shorteners.join("\n");
          showStatus("Factory list restored — press Save.");
        }
      });
  });

  els.resetAll.addEventListener("click", function () {
    if (!confirm("Reset all LinkLens settings to defaults?")) return;
    chrome.runtime
      .sendMessage({ type: "linklens-defaults" })
      .then(function (resp) {
        if (!resp || !resp.settings) return;
        return chrome.storage.local.set({ [SETTINGS_KEY]: resp.settings });
      })
      .then(function () {
        setTimeout(load, 300);
        showStatus("Reset ✓");
      });
  });

  load();
})();
