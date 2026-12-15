(() => {
  const key = "linklens.settings";
  let settings = { enabled: false },
    anchor,
    openTimer,
    closeTimer,
    pinned = false,
    point;
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = `.panel{box-sizing:border-box;background:#101b2d;color:#eef4ff;padding:15px;border-radius:16px;border:1px solid #344866;box-shadow:0 8px 28px #03091744;font:13px/1.45 system-ui,sans-serif;text-align:left;overflow-wrap:anywhere;max-height:min(75vh,580px);overflow:auto;color-scheme:dark;direction:ltr}
.panel *{box-sizing:border-box}
.panel .row,.panel .compare{display:flex;align-items:center;justify-content:space-between;gap:9px}
.panel .brand{color:#75ebcc;letter-spacing:.6px}
.panel h3{font-size:19px;line-height:1.25;margin:6px 0}
.panel .muted{color:#b8c9df;font-size:12px;margin:7px 0}
.panel .compare{align-items:stretch;margin-top:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(135px,100%),1fr))}
.panel .cell{display:flex;flex-direction:column;min-width:0;padding:10px;background:#1c2c45;border-radius:9px}
.panel .address,.panel .resolved{white-space:pre-wrap;word-break:break-all;font:12px/1.5 monospace;margin:8px 0;max-height:110px;overflow:auto;user-select:text;unicode-bidi:isolate}
.panel button{border:1px solid #445f83;border-radius:7px;padding:6px 9px;background:#213654;color:#fff;font:600 12px system-ui;cursor:pointer}
.panel .cell button{margin-top:auto}
.panel .cell:last-child button,.panel button:hover{background:#87f0d4;color:#082c32;border-color:transparent}
.panel button:focus-visible{outline:2px solid white}
.panel .warn,.panel .danger{border-radius:6px;background:#45321d;color:#ffda91;padding:7px;margin:6px 0}
.panel .danger{background:#542436;color:#ffe0e5}
`;
  const mount = document.createElement("div");
  root.append(style, mount);
  host.style.cssText =
    "all:initial!important;display:block!important;position:fixed!important;z-index:2147483647!important;width:min(444px,calc(100vw - 20px))!important;";
  function hide() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    anchor = null;
    pinned = false;
    host.remove();
    mount.replaceChildren();
  }
  function position() {
    if (!host.isConnected) return;
    const w = host.offsetWidth,
      h = host.offsetHeight;
    const x = Math.max(8, Math.min(innerWidth - w - 8, point.x));
    const y =
      point.y + h + 14 <= innerHeight
        ? point.y + 12
        : Math.max(6, point.y - h - 12);
    host.style.setProperty("left", x + "px", "important");
    host.style.setProperty("top", y + "px", "important");
  }
  function show(url, text, x, y, hover = false) {
    point = { x, y };
    document.documentElement.append(host);
    showInspection(mount, url, text, hide, position, hover);
    position();
  }
  function leave() {
    clearTimeout(openTimer);
    if (!pinned) {
      clearTimeout(closeTimer);
      closeTimer = setTimeout(hide, 350);
    }
  }
  host.addEventListener("mouseenter", () => clearTimeout(closeTimer));
  host.addEventListener("mouseleave", leave);
  root.addEventListener("pointerdown", () => {
    pinned = true;
    clearTimeout(closeTimer);
  });
  function enter(e) {
    if (
      !e.isTrusted ||
      pinned ||
      settings.enabled === false ||
      e.target === host
    )
      return;
    const a = e.target.closest?.("a[href]");
    if (!a || !/^https?:$/.test(a.protocol)) return;
    if (a === anchor && host.isConnected) {
      clearTimeout(closeTimer);
      return;
    }
    hide();
    anchor = a;
    const rect = a.getBoundingClientRect();
    const x = e.type === "focusin" ? rect.left : e.clientX,
      y = e.type === "focusin" ? rect.bottom : e.clientY;
    openTimer = setTimeout(() => {
      if (
        a.isConnected &&
        a === anchor &&
        (e.type !== "mouseover" || a.matches(":hover"))
      )
        show(
          a.href,
          (a.innerText || a.textContent || "").trim().slice(0, 256),
          x,
          y,
          e.type === "mouseover",
        );
    }, settings.hoverDelayMs || 450);
  }
  chrome.storage.local.get(key).then((d) => {
    settings = d[key] || {};
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[key]) {
      settings = changes[key].newValue || {};
      hide();
    }
  });
  document.addEventListener("mouseover", enter);
  document.addEventListener("focusin", enter);
  document.addEventListener("mouseout", (e) => {
    if (
      anchor &&
      anchor.contains(e.target) &&
      !(e.relatedTarget instanceof Node && anchor.contains(e.relatedTarget))
    )
      leave();
  });
  document.addEventListener("focusout", (e) => {
    if (e.target === anchor && e.relatedTarget !== host) leave();
  });
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.target !== host) hide();
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hide();
  });
  window.addEventListener("resize", hide);
  document.addEventListener(
    "scroll",
    (e) => {
      if (e.target !== host) hide();
    },
    true,
  );
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "show" && settings.enabled !== false) {
      hide();
      pinned = true;
      show(msg.url, "", innerWidth / 2 - 220, 40);
    }
  });
})();
