# GitHub AVIF Diff Renderer

A tiny Chrome extension that renders AVIF images inline in GitHub diff views (pull requests, commits, compare views) instead of showing the placeholder "Binary file not shown".

GitHub already previews PNG, JPEG, GIF, and WebP in diffs, but it does not preview AVIF. This extension fills that gap, which is useful in any repo that uses AVIF as the canonical image format (for example, sites that compress raster assets at build time).

## Before / After

| Before | After |
| --- | --- |
| ![Before](screenshot-before.png) | ![After](screenshot-after.png) |

## How it works

A content script runs on every `github.com` page. For each diff block whose `data-file-type` is `.avif`, it:

1. Finds the blob link inside the block (e.g. `/<owner>/<repo>/blob/<sha>/<path>`).
2. Rewrites it to the corresponding `https://github.com/<owner>/<repo>/raw/<sha>/<path>` URL.
3. Replaces the "Binary file not shown" placeholder with an `<img>` element pointing at that raw URL. Chrome decodes AVIF natively, so the image renders inline.

The `github.com/.../raw/...` URL matters for private repos. The request goes to github.com, so the browser sends your session cookie. GitHub then redirects to `raw.githubusercontent.com` with a short-lived `?token=`. Pointing straight at `raw.githubusercontent.com` fails for private repos because that domain never sees your github.com session.

The script also re-runs on GitHub's soft navigation events (`turbo:load`, `pjax:end`, `soft-nav:end`) and watches the DOM via `MutationObserver`, so it works with the in-page navigation GitHub uses between PR pages.

## Install

1. Clone or download this repo.
2. Open `chrome://extensions` in Chrome (or any Chromium-based browser, including Edge, Brave, Arc).
3. Toggle **Developer mode** on (top right).
4. Click **Load unpacked** and select this folder.
5. Open any GitHub diff that contains an AVIF file. The image renders in place of "Binary file not shown".

To update, pull the latest changes and click the **Reload** icon on the extension card in `chrome://extensions`.

## Files

- `manifest.json` — Manifest V3 declaration. Content script scoped to `https://github.com/*`.
- `content.js` — The renderer. Scans the DOM, builds raw URLs, swaps in `<img>` previews.
- `content.css` — Wrapper styling for the inline preview, theme-aware via GitHub's CSS variables.

## Limitations

- Only works on diff views, not on standalone blob pages (those already serve the AVIF directly).
- Renders images up to 600px tall by default; tweak `content.css` if you want them larger.
- Private repos work as long as you are signed in to GitHub on the same browser.

## License

MIT.
