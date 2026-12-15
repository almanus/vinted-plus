# Vinted Plus

A Chrome extension (Manifest V3) that adds quality-of-life features to Vinted.

## Features

- **Dark mode** for Vinted pages.
- **Seller ratings** shown under every listing in search results.
- **Hide listings** you don't want: an X on each listing, plus a "hide" button on item pages.
- **New-item alerts** for your searches: a "notify me" button next to "Save search". A background
  check runs on a timer and alerts you with a Chrome notification and/or a Discord webhook, even
  with no Vinted tab open.
- **Location and upload-time filters** added to Vinted's own filter bar ("Standort", "Hochgeladen").
- A **Vinted Plus menu** in the site header and a settings page (click the extension icon).
- German and English UI, chosen from the page language.

Works on all 23 Vinted country sites (vinted.at, .de, .fr, .co.uk, .com, .it, .nl, .pl and more).
- **Search any image on Vinted:** right-click an image on *any* website (e.g. a QC gallery) → *Bild auf Vinted suchen*. The extension opens Vinted and puts the image into Vinted's own *Bildersuche* for you. The first time, Chrome asks to let the extension read images on all sites (needed to download the picture); if you decline, it falls back to Google Lens limited to Vinted.
- **Reverse image search:** right-click any photo and pick *Bild-Rückwärtssuche* → Google Lens,
  Bing, Yandex, TinEye, or all at once. Works even where the photo sits under an overlay or link.
- **Update check:** the extension checks this repo's latest GitHub release on browser start, every
  6 hours and whenever you open the popup, and shows a banner when a newer version is out.

## Install

### From a release (recommended)

1. Download `vinted-plus-extension-vX.Y.Z.zip` from the [Releases](../../releases) page and unzip it.
2. Open `chrome://extensions` in Chrome (or any Chromium browser).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the unzipped folder.
5. Open Vinted. The extension is active straight away.

### From source

Clone this repo and load the folder with **Load unpacked** as above. There is no build step.

## Updates

The popup shows your version and an **Update available** banner when a newer release exists.

For **one-click and automatic updates**, double-click **`Auto-Update installieren.command`** in the
extension folder once (if macOS blocks it: right-click → Open), then reload the extension in
`chrome://extensions`. It registers a small helper (`updater/host.sh`) with Chrome, Brave, Edge,
Arc, Vivaldi, Chromium, Opera and Thorium. After that, new releases install themselves (toggle
*Auto-Update* in the popup footer), or click **Jetzt aktualisieren** in the banner. The helper only
downloads this repo's own release zip (or runs `git pull` in a git checkout), copies it over the
extension folder and reloads the extension. Don't move the folder afterwards, or run the script
again. To remove it: `"./Auto-Update installieren.command" --uninstall`.

On **Windows**, double-click **`Install Auto-Update (Windows).bat`** instead (no admin rights needed; it registers the helper for Chrome, Edge, Brave and Chromium). To remove it: run that file with `-Uninstall`. On Linux, download the new zip and replace the folder by hand.

## How it works / privacy

- Everything is stored in your browser (`chrome.storage`). There is no server and no account.
- The extension reads public Vinted API endpoints on the site you are on (user profiles for
  ratings and location, a seller's items for upload times).
- City coordinates for the location filter come from the [Open-Meteo](https://open-meteo.com/)
  geocoding API.
- Discord alerts are only sent if you enter your own webhook URL.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Save your settings and hidden listings |
| `alarms` | Run the new-item check on a timer |
| `notifications` | Show new-item alerts |
| Vinted hosts | Run on Vinted and read its API |
| `discord.com` | Send alerts to your own webhook |
| `contextMenus` | The right-click reverse image search menu |
| `nativeMessaging` | Talk to the optional auto-update helper |
| All sites (optional, asked on first use) | Download the image you right-clicked for *Bild auf Vinted suchen* |

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | Extension manifest |
| `content.js`, `content.css` | Dark mode, ratings, hide buttons, notify button |
| `filters.js` | Location and upload-time filters |
| `background.js` | Timer-based search checks and alerts |
| `popup.html`, `popup.js`, `popup.css` | Settings page |
| `shared.js`, `page-hook.js` | Shared helpers and page-context hook |
| `reverse-image.js`, `plus-bg.js` | Reverse image search; update check and auto-update |
| `update-banner.js` | Update banner and version footer in the popup |
| `updater/`, `Auto-Update installieren.command`, `Install Auto-Update (Windows).bat` | Optional auto-update helper and its installers (macOS, Windows) |
| `lib/` | [Leaflet](https://leafletjs.com/) (BSD-2-Clause) |

## Disclaimer

Unofficial project, not affiliated with or endorsed by Vinted. Use at your own risk.

## License

[MIT](LICENSE)
