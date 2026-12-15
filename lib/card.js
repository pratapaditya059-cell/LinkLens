// Shared inspection view. All URL and feed values are inserted as text.
function showInspection(
  root,
  url,
  linkText,
  onClose,
  onResize = () => {},
  hover = false,
) {
  const box = document.createElement("article");
  box.className = "panel";
  box.setAttribute("aria-live", "polite");
  root.replaceChildren(box);
  function add(parent, tag, label, cls = "") {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = label;
    parent.append(el);
    return el;
  }
  function button(parent, title, action) {
    const btn = add(parent, "button", title);
    btn.type = "button";
    btn.onclick = (e) => {
      if (e.isTrusted) action(btn);
    };
    return btn;
  }
  async function render(expand = false) {
    box.replaceChildren();
    const row = add(box, "div", "", "row");
    add(row, "b", "LinkLens", "brand");
    button(row, "Close", onClose);
    const loading = add(
      box,
      "p",
      expand
        ? "Following redirects…"
        : hover
          ? "Checking destination…"
          : "Checking locally…",
    );
    onResize();
    let info;
    try {
      info = await chrome.runtime.sendMessage({
        type: "inspect",
        url,
        linkText,
        expand,
        hover,
      });
    } catch {}
    if (!box.isConnected) return;
    if (!info || info.error) {
      loading.textContent =
        info?.error || "Inspection unavailable. Reload the page.";
      onResize();
      return;
    }
    loading.remove();
    add(box, "h3", info.base);
    if (info.host !== info.base) add(box, "div", info.host, "muted");
    if (info.changed) {
      add(box, "strong", "Destination after redirects");
      add(box, "div", info.final, "resolved").dir = "ltr";
      if (info.httpStatus)
        add(
          box,
          "p",
          "Destination returned HTTP " +
            info.httpStatus +
            ". Page content unavailable.",
          "warn",
        );
    }
    if (info.hit)
      add(box, "p", "Reported phishing URL · " + info.hit, "danger");
    for (const warning of info.warnings) add(box, "p", warning, "warn");
    if (info.failed)
      add(box, "p", "Expansion failed. Showing the original address.", "warn");
    if (info.short && !info.attempted)
      add(box, "p", "Short link · destination unverified", "warn");
    const date = info.updatedAt
      ? " · " + new Date(info.updatedAt).toLocaleString()
      : "";
    add(box, "div", "PhishTank · " + info.status + date, "muted");

    const grid = add(box, "div", "", "compare");
    for (const [title, value] of [
      ["Original", info.original],
      ["Cleaned", info.cleanedUrl],
    ]) {
      const cell = add(grid, "div", "", "cell");
      add(cell, "strong", title);
      add(cell, "div", value, "address").dir = "ltr";
      button(cell, "Copy " + title.toLowerCase(), async (btn) => {
        try {
          const result = await chrome.runtime.sendMessage({
            type: "linklens-copy",
            text: value,
          });
          btn.textContent = result?.ok ? "Copied ✓" : "Copy failed";
        } catch {
          btn.textContent = "Copy failed";
        }
        setTimeout(
          () => (btn.textContent = "Copy " + title.toLowerCase()),
          1600,
        );
      });
    }
    add(
      box,
      "div",
      info.protectedLink
        ? "Cleaning skipped for a sensitive or signed URL."
        : info.removed.length
          ? "Removed " + info.removed.join(", ")
          : "No tracking parameters removed.",
      "muted",
    );
    if (!info.attempted || info.failed || (info.short && !info.changed)) {
      const actions = add(box, "div", "", "row");
      if (info.attempted && !info.failed)
        add(box, "div", "No HTTP redirect observed.", "muted");
      button(actions, info.attempted ? "Retry expansion" : "Expand link", () =>
        render(true),
      );
      add(actions, "span", "Contacts destination", "muted");
    } else if (!info.changed)
      add(box, "div", "No HTTP redirect observed.", "muted");
    onResize();
  }
  render();
}
