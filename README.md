<!-- Keystride · © 2026 Silverlight DevTech. All rights reserved. -->
# Keystride

A private, ad-free touch-typing tutor from the Silverlight DevTech app collection (Learn).

Use it online: https://lance6x5.github.io/keystride/

- **Lessons** add keys a few at a time: the home row, then the top row, the bottom row, capitals with Shift, numbers, and punctuation. An on-screen keyboard shows which finger types each key, by colour, and practice text uses only the keys you've learned: made-up letter groups that stress the new keys plus real words from a small word list written for Keystride.
- **Timed tests** of 30 seconds, 1, 2 or 5 minutes, and **weak-key drills** built from your mistakes and slowest keys.
- **Live feedback**: speed in words per minute (5 characters = 1 word), accuracy, and errors marked in the text. Stop on errors or keep going; Backspace works either way. Resizing the window never loses what you've typed.
- **Progress**: a heatmap of accuracy or speed on the keyboard, charts of speed and accuracy over time, lessons passed, a daily goal and a streak.
- **Layouts**: QWERTY (US), Dvorak and Colemak. If your system keyboard is set to something else (AZERTY, QWERTZ, …) Keystride notices, explains, and can follow key positions instead of the letters your system types.
- **Private**: progress is stored in your browser on this device only (localStorage). Nothing is uploaded and the app makes no network requests beyond loading its own files. Export and import progress as a JSON file. Works offline once loaded, and can be installed as an app.

## Run it on this computer

Needs a browser (Chrome, Edge, Firefox or Safari). Node.js 22 or later is optional on Windows.

- **Windows**: double-click `start.cmd`. It uses Node.js if it's installed and otherwise the PowerShell server built into Windows, then opens http://localhost:5187/.
- **Mac or Linux**: double-click `start.command` (or run `./start.command`).
- **Any system with Node.js**: `node scripts/serve.mjs` and open http://localhost:5187/.
  - `--port=6000` uses another port; `--open` opens the browser.
  - `--base=/keystride/` serves the app under a sub-path, the way GitHub Pages does: http://localhost:5187/keystride/.

Opening `index.html` straight from the folder doesn't work: browsers block modules and service workers on `file://`.

## Develop

No npm packages, no build step, no frameworks: plain ES modules with `// @ts-check` and JSDoc types. Scripts and tests use Node's built-ins only.

| Command | What it does |
| --- | --- |
| `node --test "tests/unit/*.test.js"` | Unit tests (typing maths, lesson text, weak keys, fingers, progress export and import, the server, project checks) |
| `node scripts/typecheck.mjs` | Type check, using the TypeScript copy that ships with VS Code (or set `TYPESCRIPT_PATH`) |
| `node scripts/test-browser.mjs` | Headless Chrome or Edge: serves the app at `/keystride/`, types a lesson with real key events, checks results are shown and saved, then checks it works offline. Set `CHROME_PATH` to choose the browser. |
| `node scripts/make-icons.mjs` | Redraws the PNG icons |

The same as `npm test`, `npm run typecheck` and `npm run test:browser` if you have npm, though nothing needs installing.

When the app's files change, update `VERSION` in `sw.js` and `src/version.js` to match `package.json`, and add an entry to CHANGELOG.md.

### Layout

- `index.html`, `src/ui/styles.css`: the page.
- `src/app/main.js`: views, the typing loop, progress and settings.
- `src/core/`: no DOM. `layouts.js` (keys, fingers, layouts, layout detection), `lessons.js`, `textgen.js` and `words.js` (practice text), `session.js` (WPM, accuracy, per-key stats), `weak.js`, `progress.js` (storage, streaks, export and import).
- `src/ui/keyboard.js`, `src/ui/chart.js`: the on-screen keyboard and SVG charts.
- `sw.js`, `manifest.webmanifest`: offline use and installing.

## Publishing

The app is static files with relative URLs, so it runs from any folder, including https://lance6x5.github.io/keystride/. `.nojekyll` tells GitHub Pages to serve the files as they are.

© 2026 Silverlight DevTech. All rights reserved. See LICENSE.
