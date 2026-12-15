# LinkLens

**See where a short link leads before opening it.** Hover over a link in Chrome to inspect its destination, compare it with the address shown on the page, and copy a version with known tracking parameters removed.

**v2.1.1** · Chrome 116+ · Manifest V3

[Install](#install) · [Try it](#try-it) · [How previews work](#how-previews-work) · [Privacy](#privacy) · [Development](#development)

## Install

1. Download and extract the repository ZIP, or clone the repository.
2. Open `chrome://extensions`, enable **Developer mode**, and select **Load unpacked**.
3. Choose the folder containing `manifest.json`. Refresh any tabs that were already open.
4. Hover over a link. Move your pointer onto the preview to read it, or press **Esc** to dismiss it.

## Try it

<details open>
<summary><strong>Copy a link without its campaign tag</strong></summary>

Open the toolbar popup and paste this example address.

```text
https://example.org/item?id=7&utm_source=demo
```

Choose **Inspect**, then compare the columns. **Copy original** keeps the address as entered. **Copy cleaned** gives you `https://example.org/item?id=7`. The item ID survives because only the recognized campaign parameter was removed.

</details>

<details>
<summary><strong>Find out where a short URL goes</strong></summary>

Hover over a link from a listed shortener such as `shorturl.at`. After the hover delay, LinkLens follows HTTP redirects and displays the observed final URL. If the visible link text names a different domain, the card explains the mismatch. Shorteners routinely lead to another domain, so read the destination before deciding whether to open it.

To choose when requests happen, turn off **Automatically expand short links on hover** in Settings and save. Use **Expand link** when you want a lookup. Keyboard focus, right-click inspection and pasting into the popup all start with a local check.

</details>

## How previews work

```mermaid
flowchart TD
    A["Inspect a link"] --> B{"Manual expansion requested?"}
    B -->|Yes| E["Follow HTTP redirects"]
    B -->|No| C{"Hover over a listed shortener?"}
    C -->|No| O["Use original URL"]
    C -->|Yes| D{"Auto-expand enabled and URL eligible?"}
    D -->|No| O
    D -->|Yes| E
    E -->|Success| F["Use observed destination"]
    E -->|Request failed| O
    F --> G["Check domain, URL patterns and local feed"]
    O --> G
    G --> H["Show findings and copy options"]
```

Recognized sensitive URLs and custom ports skip automatic expansion. The preview follows HTTP redirects. A site that routes visitors with JavaScript or requires a signed-in session may show a different destination in a normal tab.

## Privacy

**Hovering can contact a website.** Automatic expansion is on by default for listed shorteners. Expansion sends a request without cookies or a referrer. Servers can still observe it, count a click, or consume a one-time link.

**PhishTank lookups run locally.** LinkLens periodically downloads a feed of verified phishing URLs. The diagram shows how to read its status when database checks are enabled.

```mermaid
flowchart TD
    A["Inspect selected URL"] --> B{"Local feed available?"}
    B -->|No| C["Unavailable"]
    B -->|Yes| D{"URL appears in feed?"}
    D -->|Yes| E["Reported by PhishTank"]
    D -->|No| F{"Feed older than one day?"}
    F -->|Yes| G["Old database · no match"]
    F -->|No| H["Checked · no match"]
```

A miss means the URL was absent from the downloaded feed. If a refresh fails, LinkLens keeps its previous index. Settings shows the last refresh and lets you retry.

<details>
<summary><strong>What gets saved on my device?</strong></summary>

Settings, the downloaded feed, and up to 30 recent redirect records. Each history record contains the source and destination hostnames, time, and warning level. The popup shows the latest 12 entries and lets you clear the history. Incognito inspections skip history writes.

</details>

## Development

The extension loads directly from source. Run the regression suite with Node.js 22 or newer.

```sh
node tests/run-tests.js
```

The tests use simulated Chrome storage and network responses. To check the full interaction in Chrome, load the unpacked extension, hover over a short link you control, and compare the displayed destination with the redirect you configured.

| Source | Responsibility |
| --- | --- |
| [content.js](content.js) and [lib/card.js](lib/card.js) | Hover, keyboard interaction and preview rendering |
| [background.js](background.js) | Inspection requests, settings, history and clipboard coordination |
| [lib/expand.js](lib/expand.js) and [lib/links.js](lib/links.js) | HTTP redirect resolution, domain checks and URL cleaning |
| [lib/feed.js](lib/feed.js) | PhishTank refreshes and local lookups |
| [vendor/](vendor/) | Bundled domain libraries and their licenses |
