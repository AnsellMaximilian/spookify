# Store submission guide

Version 0.1.0. Run `npm run verify`, `npm run test:extension` and `npm run test:extension:firefox`, commit, then `npm run package`. Upload files are written to `store-upload/` (git-ignored):

| File | Goes to |
| --- | --- |
| `spookify-chrome-<v>.zip` | Chrome Web Store |
| `spookify-edge-<v>.zip` | Microsoft Edge Add-ons |
| `spookify-firefox-<v>.zip` | Firefox AMO (the add-on) |
| `spookify-source-<v>.zip` | Firefox AMO (source code upload) |

Store images are in `store-assets/` (`small-promo-440x280.png`, `edge-logo-300.png`). Icons are `src/icons/` (regenerate with `npm run generate:icons`). You supply the screenshots (see below).

## Before the first upload

1. Replace the Firefox ID `spookify-dev@example.invalid` in `targets/firefox.json`. It is permanent once published. Use an address-style ID you control, e.g. `spookify@yourdomain.com`, or a GUID like `{xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx}`.
2. Privacy policy (optional for Chrome and AMO when no data is collected, but cheap to provide): once the repo is public, use `https://github.com/AnsellMaximilian/spookify/blob/main/PRIVACY.md`. Edge may ask for a URL, so keep this one ready.
3. Take 1 to 5 screenshots at 1280x800 (24-bit PNG or JPEG, no alpha) of the extension on real, live pages: the popup, the generic theme on a content-rich site, the Devpost theme, the dev.to theme. Fixture pages are not suitable.
4. Bump `version` in `src/manifest.json` for every later upload; stores reject a repeated version.

## Shared listing text

**Name:** Spookify

**Summary (max 132 chars, Chrome):** Make websites Halloween-themed: eerie, atmospheric and still usable. Hand-tuned themes for Devpost and dev.to.

**Description:**
> Spookify turns the page you are on into a Halloween version of itself. Click the toolbar icon, press Spookify, and the page gets darker colours, eerie decoration and ritual symbols. Layout, links, forms and keyboard use keep working. Press the button again to clear it and the page returns exactly as it was.
>
> - A generic theme works on any http or https website.
> - Hand-tuned themes for Devpost (home page, public pages, hackathon pages) and dev.to.
> - Respects your reduced-motion setting.
> - Works only when you click it. No background tracking, no accounts, no network requests.
> - Everything runs locally. Nothing is collected, stored or sent anywhere.

**Category:** Chrome: Fun (or Entertainment). Edge: Entertainment. AMO: Appearance (and Other if offered).

**Language:** English.

**Single purpose (Chrome):** Apply a Halloween visual theme to the web page the user chooses, and remove it on request.

## Privacy policy text (also in `PRIVACY.md`)

> Spookify does not collect, store, transmit or sell any personal or usage data. It makes no network requests. Themes are bundled in the extension and applied to the current tab only when you click the toolbar button. If you apply a Devpost theme, the extension asks permission for devpost.com so the theme persists across page loads on that site; it reads nothing from those pages, and clearing the theme removes that registration. Contact: <your email>.

## Permission justifications (paste into the fields)

| Permission | Text |
| --- | --- |
| `activeTab` | Gives temporary access to the current tab only after the user clicks the toolbar button, so the theme can be applied to that page. No access to other sites. |
| `scripting` | Injects the bundled stylesheet and small script into the current tab, and removes them when the user clears the theme. All code ships inside the extension. |
| Optional host `https://devpost.com/*`, `https://*.devpost.com/*` | Requested only if the user applies a Devpost theme. Lets the theme re-apply on each Devpost page load (full page loads drop an injected theme). Registers a content script; no page data is read. Clearing the theme unregisters it. |
| Remote code | **No.** All JavaScript and CSS are in the package. |

## Chrome Web Store

1. Register at <https://chrome.google.com/webstore/devconsole> (one-time US$5 fee, 2-step verification required).
2. **Add new item**, upload `spookify-chrome-<v>.zip`.
3. **Store listing:** description above; category; language; icon 128x128 is taken from the package (store icon field: upload `src/icons/icon-128.png` if asked); screenshots (1280x800); **Small promo tile** `store-assets/small-promo-440x280.png`. The marquee tile (1400x560) is optional.
4. **Privacy** tab: single purpose; the permission justifications above; remote code: No; data usage: leave every data-type box unchecked; tick the three certifications; privacy policy URL.
5. **Distribution:** Public (or Unlisted for a soft launch), all regions, free.
6. **Submit for review.** Choose manual publish after approval if you want to control timing. Review commonly takes a few days; extensions with host permissions can take longer.

## Microsoft Edge Add-ons

1. Register at <https://partner.microsoft.com/dashboard/microsoftedge/> (free; a Microsoft Partner Center developer account).
2. **Create new extension**, upload `spookify-edge-<v>.zip`.
3. **Availability:** Public, all markets, visibility Hidden/Public as you like. Category: Entertainment (check the list in the dashboard).
4. **Properties:** privacy policy URL (the PRIVACY.md link above); website/support URL (the GitHub repo); "Does your extension use remote code?" No; mature content: No.
5. **Store listing (English):** name, description (same text, limit 10,000 chars), logo `store-assets/edge-logo-300.png` (300x300), screenshots (1280x800 or 640x480), small promo tile `small-promo-440x280.png` (440x280, optional but recommended), search terms: halloween, theme, spooky, dark, devpost.
6. **Notes for certification:** "Click the toolbar icon on any https page and press Spookify. Press again to clear. Devpost themes ask for devpost.com permission when applied. Nothing is collected."
7. **Publish.** Review is typically up to a few business days.

## Firefox Add-ons (AMO)

1. Sign in at <https://addons.mozilla.org/developers/> with a Firefox Account (free). Complete the developer profile.
2. **Submit a New Add-on**, choose **On this site** (listed). Upload `spookify-firefox-<v>.zip`. The validator should pass; warnings about `optional_host_permissions` are expected and fine.
3. **Source code:** the question "Do you need to submit source code?" is Yes, because `spookify.js` is concatenated by `scripts/build.mjs`. Upload `spookify-source-<v>.zip` and in the build notes write: *Requires Node.js 22+. No dependencies are needed to build. Run `node scripts/build.mjs`; output is in `dist/firefox/` and equals the submitted package.* (If you uploaded it before committing the latest changes, regenerate it.)
4. **Data collection:** the manifest already declares `none` (no data collected), so no consent screen is shown.
5. **Describe add-on:** name; add-on URL slug `spookify`; summary (max 250 chars): "Make any website Halloween-themed. Eerie, atmospheric and still usable. Hand-tuned themes for Devpost and dev.to. Local only, no data collected."; description above; categories Appearance; support site/email; license (see below); privacy policy URL; screenshots; icon uses the manifest icon.
6. **Notes to reviewer:** "Click the toolbar button on any https page and press Spookify. Firefox 140+ required. Optional devpost.com permission is requested when applying a Devpost theme. No network calls, no remote code."
7. **Submit.** Automated signing is fast; human review can follow. Minimum Firefox is 140 (`strict_min_version`).

## Items to decide yourself

- **License.** MIT (`LICENSE`). On AMO choose "MIT License".
- **Third-party assets.** The bundle ships images (`assets/devpost/*`, fonts) and 3.9 MB `spookify.js` of data. Make sure you own or may redistribute them; stores reject unlicensed material.
- **Trademarks.** Devpost and dev.to are named in the listing. Say "not affiliated with Devpost or DEV" in the description to avoid a trademark complaint.
- **Browser coverage.** Automated tests ran in Playwright Chromium and Firefox. Edge was not exercised as an installed extension; it ships the same files as Chrome.
