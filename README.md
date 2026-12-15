# jellyssoca

A [dssoca](https://dssoca.passoca.dev) theme for Jellyfin: signal green on near-black, square corners,
Electrolize for titles and JetBrains Mono for everything else. The posters carry the colour; green only marks
focus, selection, progress and the one primary action (Play).

Works in the Jellyfin web client and every client built on it: browsers, Jellyfin Media Player, the Android and
iOS apps, and the LG and Samsung TV apps. The native Android TV / Fire TV app does not load custom CSS.

![Home: hero for the film you were watching, then continue watching](docs/screenshots/home.webp)

| Library | Title page |
| --- | --- |
| ![Films library: sort, show and genre controls over a poster grid](docs/screenshots/library.webp) | ![Title page: logo, metadata, resume and actions over the backdrop](docs/screenshots/details.webp) |

![TV layout: hero, rows and the focused card in green](docs/screenshots/tv.webp)

| Phone | Sign in |
| --- | --- |
| <img src="docs/screenshots/mobile.webp" alt="Phone layout: hero, continue watching and the bottom nav" width="300"> | <img src="docs/screenshots/login.webp" alt="Sign-in page with the passoca mark" width="300"> |

Screenshots come from a throwaway Jellyfin with public-domain and Blender open films; posters and
artwork are TMDB's.

## Loader

`loader/` turns passoca's Lottie (`dark.json`, the triangle mark) into `loader.webp`: `render.mjs` renders
every frame with lottie-web in headless Chromium, `encode.py` (Pillow) crops and encodes an animated WebP.
Jellyfin serves it from `/web/jellyssoca/` through the container mount
`-v /volume1/docker/jellyfin/assets:/jellyfin/jellyfin-web/jellyssoca:ro`; `apply.sh` copies it there.

## Icons

`icons/make.mjs` renders the passoca mark into the favicon, home-screen icons, logo and banners;
`icons/install.sh` copies them over Jellyfin's hashed files inside the container and renames the app to
Passoca in `manifest.json`. `apply.sh` runs it every time, because a recreated or updated container
brings the stock files back.

## Install

```bash
./apply.sh --restart     # writes branding.xml on the NAS and restarts Jellyfin
./apply.sh               # writes it only; it loads on the next restart
```

Or paste `theme.css` into Dashboard → Branding → Custom CSS (applies instantly, no restart).

## Develop

`jf.mjs` screenshots a Jellyfin instance with `theme.css` injected (`--layout desktop|tv|mobile`, `--keys`,
`--click`, `--eval`, `--dom`). It needs a logged-in session in a JSON file (`JF_AUTH`) and `JF_URL`.
Use a throwaway Jellyfin container for this, never the real server.

## The shell (dssoca layout over Jellyfin)

Jellyfin's header, drawer, home screen and library pages are replaced by real dssoca components
(Topbar, BottomNav, Button, SegmentedControl, Select, Kbd, EmptyState) loaded from the `dssoca`
package's `tokens.css` + `vanilla.css` + `vanilla.js`:

- `src/app.js` — top bar (desktop/TV) or bottom nav (phone); home = hero + rows (continue watching,
  next up, new films/series/anime, not seen yet, one genre); library grids with sort / show / genre
  and an A–Z rail; D-pad navigation (strips + per-row focus memory); TV details backdrop; sign-out
  and dashboard on the account page. Play calls Jellyfin's own playbackManager (found by shape).
- `src/app.css` — layout only, dssoca tokens, plus the re-laid-out details page.
- `build.mjs` → `dist/shell/`, `install-shell.sh` copies it to the assets mount and patches
  `index.html` (idempotent). `apply.sh` runs it; `dev.sh` targets the throwaway `jellyfin-dev`.
- `docs/research.md` — the streaming UX guidance the layout follows.

Undo: `docker exec -u 0 jellyfin sed -i -e 's#<link rel="stylesheet" href="jellyssoca/jellyssoca.css[^"]*">##' -e 's#<script defer src="jellyssoca/jellyssoca.js[^"]*"></script>##' /jellyfin/jellyfin-web/index.html`
Missing dssoca pieces are filed upstream: httpassoca/dssoca#152–#158.

## License

MIT. See [LICENSE](LICENSE).
