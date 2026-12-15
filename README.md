# LinkLens 2.1.1

Inspect links in Chrome, compare the original and cleaned addresses, and decide when to contact a destination.

## Install

1. Extract the ZIP. Keep your previous folder as a backup.
2. Open chrome://extensions in Chrome 116 or newer. Enable Developer mode.
3. Disable the previous unpacked copy if you are loading from a new folder. Click Load unpacked and select the LinkLens folder containing manifest.json. A new folder may give you separate settings.
4. Refresh your existing tabs and pin LinkLens to the toolbar.

## Everyday use

- Hover a normal HTTP or HTTPS link on a webpage. Move onto the card to keep it open. Escape or an outside click dismisses it. The bright heading shows the registrable domain. A smaller line shows the full host when it differs.
- Right-click a link and choose **Inspect & copy clean link** to keep its card open. On restricted pages, paste the URL into the toolbar popup instead.
- Click **Copy original** or **Copy cleaned**. The cleaner removes known tracking names and preserves the encoding, order and repetitions of other parameters. Common signed and authentication links bypass cleaning. Parameter rules cannot recognize every site's requirements. Compare the values before copying.
- **Automatically expand short links on hover** is on by default. Turn it off in Settings and save for manual checks only. Only mouse hovers over listed shortener hosts and their subdomains trigger automatic requests after the delay. Recognized sensitive URLs and custom ports require manual expansion. Pasting, keyboard focus and right-click previews start locally. Even a hover may count as a click or consume a one-time link.
- Automatic expansion or **Expand link** sends a ranged GET without credentials or referrer, follows HTTP redirects and immediately cancels the response body. The contacted servers can observe the request. The observed final URL can differ from a browser visit that uses cookies, scripts or a different device. The cleaned column then uses that observed destination. If expansion fails, it uses the original link.
- Recent expansions store only the two hostnames, time, and warning level. The popup lists the latest 12 of up to 30 entries. Clear removes the history. A same-folder upgrade converts existing expansion history to hostnames. Successful hover redirects can add entries. A destination that returns an HTTP error is shown with its status if the redirect was observed.

## Checks and privacy

The extension analyzes mismatches and URL patterns on-device. Warnings can occur on legitimate websites. A local database match means the address was included in a verified, online PhishTank report at the last successful update. A miss cannot guarantee safety. Disabled and unavailable states appear separately. The comparison ignores URL fragments. Checks cover URLs, not page content or downloads.

The worker periodically requests the PhishTank online-valid JSON gzip feed over HTTPS. The first sync can fail or be rate-limited. Settings shows the last refresh and offers a manual retry. Failed refreshes preserve a prior valid index. A database older than one day is flagged on misses. Turn off the local database to disable scheduled refreshes. Manual Update now explicitly requests the feed.

Permissions cover HTTP(S) pages and expansion requests, local storage and unlimitedStorage for the bulk feed, alarms for scheduled refreshes, contextMenus for inspection, and offscreen plus clipboardWrite for copying. The extension requires Chrome 116 for runtime.getContexts. It has no analytics service or remote AI integration.

## Verification

Run node tests/run-tests.js with Node 22 or newer. Tests use simulated Chrome storage and network responses. No external packages are required.
For a manual check, paste https://example.org/item?id=7&utm_source=demo into the extension. Copy both versions into a text editor and verify that the cleaned address keeps id=7. Disable only the database, save, and verify that previews and the popup report Disabled. Toggle mismatches off and reopen settings to confirm the choice persists. Check the database timestamp after a successful live refresh.

This build reconstructs the missing libraries, tests and icons from the supplied root files and documented behavior. It uses the JSON feed in place of CSV. The bundled domain parser contains tldts 7.6.8, tldts-core and punycode.js 2.3.1. Their license files are included under vendor.
