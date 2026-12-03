# Streaming UI research — what the redesign follows

Gathered 2026-12-03 from Android TV / Google TV design guides, Apple HIG (tvOS), Netflix and NN/g.
960×540 CSS px on the TV maps 1:1 to Android TV dp; tvOS points are on a 1920 canvas (halve them).

## Home
- One static hero (resume item, else a random unwatched film): backdrop + scrim, logo/title, one
  meta line, ≤2-line synopsis, Play/Resume + Info. No autoplaying trailers, no auto-rotation.
  (developer.android.com/design/ui/tv/guides/components/featured-carousel)
- Rows: Continue watching → Next up → New films → New episodes → 2–4 curated rows (genre, decade,
  unwatched) → series/anime. 6–8 rows max; empty rows hidden. First item of a row does most of
  the work; row titles are read on ~26% of screens (Kang et al., SIGIR 2026).
- 16:9 for progress/episodes, 2:3 posters for films. Never mix ratios inside a row.
  (developer.android.com/design/ui/tv/guides/components/cards)
- TV: no titles under posters — the focused item's title/meta shows in the hero area
  ("immersive list"). Desktop/mobile: title + year under cards (nngroup.com/articles/smart-tv-usability).

## Navigation
- TV: always-visible top bar (Netflix 2025, tvOS tab bar); Back returns to it. 3–7 items.
- Search first-class and labelled. Mobile: bottom bar with 3–5 destinations.

## Details
- Full-bleed backdrop, text inside safe area. Logo/title → meta → genres → 3–4 line synopsis.
- One primary action (Play / Resume 0:42:10 / Play S2E3) with progress, initial focus on it;
  the rest secondary, ≤6 actions. Then Episodes → Cast (1:1) → More like this.

## Library
- TV 6–7 posters/row, desktop 6–10, mobile 3. Sort/filter as chips on top, show the count.
- Paging beats one-by-one arrowing (245 vs 49 presses for 500 items, NN/g).

## 10-foot
- Safe area 48 px sides / 27 px top-bottom at 960×540. Floor text ~12 px at 960.
- Focus: 2–3 px outline + ≤1.1 scale, gaps ≥ the growth. Rows remember their focused card;
  Up/Down keeps the column; returning from details restores focus. Never move focus by itself.
- Back: content → nav → Home → exit. No on-screen back button, no exit dialog.

## Player
- Overlay on any key, auto-hide; Skip intro as one focused button; next-episode card at credits.
- Resume without a "Resume?" dialog; details page offers Restart.

## Avoid
Autoplay, rotating hero, >8 rows, mixed ratios, long synopses on cards, hidden search,
hamburger on TV, on-screen back on TV, exit confirmation, lost focus after modals,
text in the outer 5 %, text <12 px at 960, clusters of tiny buttons.
