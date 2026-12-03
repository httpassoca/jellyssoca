// jellyssoca shell — replaces Jellyfin's header, drawer and home screen with dssoca components.
// Loaded by a <script> patched into jellyfin-web's index.html (see install-shell.sh). Everything
// Jellyfin still draws (details, library grids, player, dashboard) is restyled by theme.css.
import { iconSvg, mount, openModal, closeModal } from 'dssoca/vanilla.js'
import './icons.js'

const html = document.documentElement
const MARK =
  '<path fill-rule="evenodd" d="M51.5 0L0 89H103L51.5 0ZM23.8643 80.151H87.6468L71.6884 52.5724L23.8643 80.151ZM65.5911 42.0354L60.7383 33.649L46.1956 42.0354H65.5911ZM56.14 25.7024L51.5 17.6837L42.2125 33.7339L56.14 25.7024ZM32.0977 51.2138L20.2949 71.6111L55.6656 51.2138H32.0977Z"/>'

// Routes where Jellyfin's own chrome stays and ours steps away.
const BARE = /^\/(video|login|selectserver|addserver|forgotpassword|startup|wizard|dashboard|configurationpage|mypreferences(?!menu)|userprofile|queue|livetv)/

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const ico = (name, o = {}) => iconSvg(name, o)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const S = { api: null, user: null, views: {}, pm: null, items: new Map(), heroId: null, memory: {} }

const jssOn = () => html.dataset.jss === 'on' || html.dataset.jss === 'home'

function mode() {
  if (html.classList.contains('layout-tv')) return 'tv'
  if (html.classList.contains('layout-mobile') || innerWidth < 720) return 'mobile'
  return 'desktop'
}

function route() {
  const h = location.hash.replace(/^#!?/, '') || '/home'
  const [path, q = ''] = h.split('?')
  return { path, q: new URLSearchParams(q) }
}

// ---------------------------------------------------------------------------- playback
// jellyfin-web keeps its playbackManager in a webpack module; find it by shape, not by id,
// so a Jellyfin update that renumbers modules does not break Play.
function playbackManager() {
  if (S.pm) return S.pm
  const key = Object.keys(window).find((k) => k.startsWith('webpackChunk'))
  if (!key) return null
  let req
  window[key].push([[Symbol('jellyssoca')], {}, (r) => (req = r)])
  for (const id of Object.keys(req?.m || {})) {
    const src = req.m[id].toString()
    if (!src.includes('getPlayerState') || !src.includes('nextTrack')) continue
    try {
      for (const v of Object.values(req(id)))
        if (v && typeof v.play === 'function' && typeof v.getPlayerState === 'function') S.pm = v
    } catch {}
  }
  return S.pm
}

async function play(item, fromStart = false) {
  let target = item
  if (item.Type === 'Series' || item.Type === 'Season') target = (await nextUp(item)) || item
  const pm = playbackManager()
  const ticks = fromStart ? 0 : target.UserData?.PlaybackPositionTicks || 0
  if (pm) pm.play({ ids: [target.Id], serverId: S.api.serverId(), startPositionTicks: ticks })
  else location.hash = `#/details?id=${target.Id}&serverId=${S.api.serverId()}`
}

async function nextUp(item) {
  const seriesId = item.Type === 'Series' ? item.Id : item.SeriesId
  const r = await S.api.getNextUpEpisodes({ SeriesId: seriesId, UserId: S.user.Id, Limit: 1, Fields: FIELDS })
  return r.Items?.[0]
}

// ---------------------------------------------------------------------------- formatting
const FIELDS = 'Overview,Genres,ProductionYear,PrimaryImageAspectRatio,ChildCount'
const ticksToMin = (t) => Math.round((t || 0) / 6e8)
function dur(t) {
  const m = ticksToMin(t)
  if (!m) return ''
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}
function clock(t) {
  const s = Math.floor((t || 0) / 1e7)
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60
  return (hh ? `${hh}:${String(mm).padStart(2, '0')}` : `${mm}`) + `:${String(ss).padStart(2, '0')}`
}
const epCode = (i) => (i.ParentIndexNumber != null && i.IndexNumber != null ? `S${i.ParentIndexNumber}E${i.IndexNumber}` : '')
function years(i) {
  if (i.Type !== 'Series') return i.ProductionYear || ''
  const end = i.Status === 'Continuing' ? 'now' : i.EndDate ? new Date(i.EndDate).getFullYear() : ''
  return i.ProductionYear ? (end && end !== i.ProductionYear ? `${i.ProductionYear}–${end}` : i.ProductionYear) : ''
}
function metaParts(i) {
  const p = []
  if (i.Type === 'Episode') {
    p.push(epCode(i), i.Name)
  } else if (i.Type === 'Season') {
    p.push(i.Name, years(i))
  } else {
    p.push(years(i))
  }
  if (i.Type === 'Series') {
    if (i.ChildCount) p.push(`${i.ChildCount} season${i.ChildCount > 1 ? 's' : ''}`)
  } else p.push(dur(i.RunTimeTicks))
  if (i.OfficialRating && i.Type !== 'Episode') p.push(i.OfficialRating)
  if (i.CommunityRating) p.push(`★ ${i.CommunityRating.toFixed(1)}`)
  return p.filter(Boolean)
}
const pct = (i) => i.UserData?.PlayedPercentage || 0

// ---------------------------------------------------------------------------- images
function img(id, type, tag, w, extra = '') {
  if (!id || !tag) return ''
  return S.api.getImageUrl(id, { type, tag, maxWidth: w, quality: 85 }) + extra
}
function posterUrl(i, w = 360) {
  if (i.Type === 'Episode' && i.SeriesPrimaryImageTag) return img(i.SeriesId, 'Primary', i.SeriesPrimaryImageTag, w)
  return img(i.Id, 'Primary', i.ImageTags?.Primary, w)
}
function landscapeUrl(i, w = 560) {
  if (i.Type === 'Episode' && i.ImageTags?.Primary) return img(i.Id, 'Primary', i.ImageTags.Primary, w)
  if (i.ImageTags?.Thumb) return img(i.Id, 'Thumb', i.ImageTags.Thumb, w)
  if (i.ParentThumbImageTag) return img(i.ParentThumbItemId, 'Thumb', i.ParentThumbImageTag, w)
  if (i.BackdropImageTags?.length) return img(i.Id, 'Backdrop', i.BackdropImageTags[0], w)
  if (i.ParentBackdropImageTags?.length) return img(i.ParentBackdropItemId, 'Backdrop', i.ParentBackdropImageTags[0], w)
  return posterUrl(i, w)
}
function backdropUrl(i, w) {
  if (i.BackdropImageTags?.length) return img(i.Id, 'Backdrop', i.BackdropImageTags[0], w)
  if (i.ParentBackdropImageTags?.length) return img(i.ParentBackdropItemId, 'Backdrop', i.ParentBackdropImageTags[0], w)
  return landscapeUrl(i, w)
}
function logoUrl(i) {
  if (i.ImageTags?.Logo) return img(i.Id, 'Logo', i.ImageTags.Logo, 640)
  if (i.ParentLogoImageTag) return img(i.ParentLogoItemId, 'Logo', i.ParentLogoImageTag, 640)
  return ''
}
const detailsHref = (i) => `#/details?id=${i.Id}&serverId=${S.api.serverId()}`

// ---------------------------------------------------------------------------- shell
function navItems() {
  const v = S.views
  const items = [{ id: 'home', label: 'home', icon: 'home', href: '#/home' }]
  if (v.films) items.push({ id: 'films', label: 'films', icon: 'film', href: `#/movies?topParentId=${v.films.Id}&collectionType=movies` })
  if (v.series) items.push({ id: 'series', label: 'series', icon: 'tv', href: `#/tv?topParentId=${v.series.Id}&collectionType=tvshows` })
  if (v.anime) items.push({ id: 'anime', label: 'anime', icon: 'anime', href: `#/tv?topParentId=${v.anime.Id}&collectionType=tvshows` })
  if (v.collections) items.push({ id: 'collections', label: 'collections', icon: 'layers', href: `#/list?parentId=${v.collections.Id}` })
  return items
}

function activeNav() {
  const { path, q } = route()
  if (path === '/home' || path === '/') return 'home'
  if (path === '/search') return 'search'
  const pid = q.get('topParentId') || q.get('parentId')
  for (const [k, v] of Object.entries(S.views)) if (v && v.Id === pid) return k
  return null
}

function buildShell() {
  document.getElementById('jss-shell')?.remove()
  const shell = document.createElement('div')
  shell.id = 'jss-shell'
  shell.setAttribute('data-theme', 'dark')
  const tabs = navItems()
    .map((t, n) => `<a class="tab" href="${t.href}" data-nav="${t.id}"><span class="n" aria-hidden="true">${n + 1}</span>${t.label}</a>`)
    .join('')
  shell.innerHTML = `
<header class="ss-topbar jss-top">
  <a class="seg logo" href="#/home" aria-label="passoca, home">
    <svg class="mark" viewBox="0 0 103 89" fill="var(--ss-primary)" width="16" height="16" aria-hidden="true">${MARK}</svg>
    <span class="nm">passoca</span>
  </a>
  <nav class="ws" aria-label="Primary">${tabs}</nav>
  <div class="grow"></div>
  <a class="seg right click" href="#/search" data-nav="search">${ico('search', { px: 16 })}<span class="jss-hide-sm">search</span>
    <kbd class="ss-kbd jss-desk" role="img" aria-label="Slash"><kbd class="key">/</kbd></kbd></a>
  <button class="seg right click jss-desk" type="button" data-keys aria-label="Keyboard shortcuts">${kbd('?')}</button>
  <a class="seg right click" href="#/mypreferencesmenu" data-nav="me">${ico('user', { px: 16 })}<span class="jss-hide-sm">${esc(S.user.Name)}</span></a>
</header>
<nav class="ss-bottom-nav jss-bottom" aria-label="Primary">
  <ul class="list">${[...navItems().filter((t) => t.id !== 'collections'), { id: 'search', label: 'search', icon: 'search', href: '#/search' }]
    .map((t) => `<li class="row"><a class="tab" href="${t.href}" data-nav="${t.id}"><span class="glyph">${ico(t.icon, { px: 20 })}</span><span class="label">${t.label}</span></a></li>`)
    .join('')}</ul>
</nav>`
  document.body.prepend(shell)
  shell.querySelector('[data-keys]').addEventListener('click', toggleHelp)
  mount(shell)
  return shell
}

function syncShell() {
  const { path } = route()
  const bare = BARE.test(path)
  html.dataset.jss = bare ? 'off' : path === '/home' || path === '/' ? 'home' : 'on'
  html.dataset.jssMode = mode()
  html.setAttribute('data-size-variant', 'md')
  const act = activeNav()
  for (const a of document.querySelectorAll('#jss-shell [data-nav]')) {
    const on = a.dataset.nav === act
    a.classList.toggle('active', on)
    if (on) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
}

// ---------------------------------------------------------------------------- home
function tile(i, kind, extra = '') {
  S.items.set(i.Id, i)
  const url = kind === 'landscape' ? landscapeUrl(i) : posterUrl(i)
  const p = pct(i)
  const child = i.Type === 'Episode' || i.Type === 'Season'
  const title = child ? i.SeriesName : i.Name
  const sub = i.Type === 'Episode' ? `${epCode(i)} · ${i.Name}` : i.Type === 'Season' ? i.Name : years(i)
  const played = i.UserData?.Played && i.Type !== 'Series'
  return `<a class="jss-tile" href="${detailsHref(i)}" data-id="${i.Id}" role="listitem" ${extra}>
  <span class="art">${url ? `<img src="${url}" alt="" loading="lazy" decoding="async">` : `<span class="ph">${esc(title)}</span>`}
    ${p > 0 && p < 100 ? `<span class="bar" aria-hidden="true"><i style="inline-size:${p.toFixed(1)}%"></i></span>` : ''}
    ${played ? `<span class="seen" title="Watched">${ico('check', { px: 14 })}<span class="sr-only">watched</span></span>` : ''}
  </span>
  <span class="cap"><span class="t">${esc(title)}</span><span class="m">${esc(sub)}</span></span>
</a>`
}

function row(id, title, items, kind) {
  if (!items?.length) return ''
  return `<section class="jss-row" data-row="${id}" data-kind="${kind}" aria-labelledby="jss-r-${id}">
  <header class="head">
    <h2 class="title" id="jss-r-${id}">${esc(title)}</h2>
    <span class="count">${items.length}</span>
    <span class="grow"></span>
    <span class="pager jss-desk">
      <button class="ss-btn ghost" type="button" data-page="-1" aria-label="Scroll ${esc(title)} back">${ico('chevron-left', { px: 16, class: 'affix' })}</button>
      <button class="ss-btn ghost" type="button" data-page="1" aria-label="Scroll ${esc(title)} forward">${ico('chevron-right', { px: 16, class: 'affix' })}</button>
    </span>
  </header>
  <div class="rail" role="list">${items.map((i) => tile(i, kind)).join('')}</div>
</section>`
}

function heroMarkup() {
  return `<section class="jss-hero" aria-label="Featured">
  <div class="art" aria-hidden="true"><img class="bd" alt=""></div>
  <div class="body">
    <h1 class="title"><img class="logo" alt=""><span class="txt"></span></h1>
    <p class="meta"></p>
    <p class="genres"></p>
    <p class="ov"></p>
    <div class="acts">
      <button class="ss-btn primary" type="button" data-act="play">${ico('play', { px: 16, class: 'affix' })}<span class="label">play</span></button>
      <button class="ss-btn secondary" type="button" data-act="info">${ico('info', { px: 16, class: 'affix' })}<span class="label">details</span></button>
    </div>
    <div class="jss-progress" aria-hidden="true"><i></i></div>
  </div>
</section>`
}

function setHero(i) {
  const hero = document.querySelector('#jss-home .jss-hero')
  if (!hero || !i || S.heroId === i.Id) return
  S.heroId = i.Id
  const bd = hero.querySelector('.bd')
  const url = backdropUrl(i, mode() === 'mobile' ? 1000 : 1920)
  if (url && bd.getAttribute('src') !== url) {
    hero.classList.add('swap')
    const pre = new Image()
    pre.onload = pre.onerror = () => { bd.src = url; hero.classList.remove('swap') }
    pre.src = url
  }
  const logo = logoUrl(i)
  const lg = hero.querySelector('.logo')
  const name = i.Type === 'Episode' || i.Type === 'Season' ? i.SeriesName : i.Name
  lg.alt = name
  lg.hidden = !logo
  if (logo) lg.src = logo
  hero.querySelector('.txt').textContent = logo ? '' : name
  hero.querySelector('.meta').innerHTML = metaParts(i).map((m) => `<span>${esc(m)}</span>`).join('')
  hero.querySelector('.genres').textContent = (i.Genres || []).slice(0, 3).join(' / ')
  hero.querySelector('.ov').textContent = i.Overview || ''
  const p = pct(i)
  const resume = p > 0 && p < 100
  const label = hero.querySelector('[data-act="play"] .label')
  label.textContent = resume ? `resume ${clock(i.UserData.PlaybackPositionTicks)}` : i.Type === 'Series' ? 'play next' : 'play'
  hero.querySelector('.jss-progress').hidden = !resume
  hero.querySelector('.jss-progress i').style.inlineSize = `${p}%`
}

async function loadHome() {
  const api = S.api, uid = S.user.Id, v = S.views
  const latest = (view, limit = 16) =>
    view ? api.getLatestItems({ UserId: uid, ParentId: view.Id, Limit: limit, Fields: FIELDS, GroupItems: true }).catch(() => []) : []
  const [resume, next, films, series, anime, unseen] = await Promise.all([
    api.getResumableItems(uid, { Limit: 12, MediaTypes: 'Video', Fields: FIELDS, EnableTotalRecordCount: false }).then((r) => r.Items).catch(() => []),
    api.getNextUpEpisodes({ UserId: uid, Limit: 12, Fields: FIELDS, EnableTotalRecordCount: false }).then((r) => r.Items).catch(() => []),
    latest(v.films),
    latest(v.series, 12),
    latest(v.anime, 12),
    v.films
      ? api.getItems(uid, { ParentId: v.films.Id, IncludeItemTypes: 'Movie', Recursive: true, IsPlayed: false, SortBy: 'Random', Limit: 16, Fields: FIELDS }).then((r) => r.Items).catch(() => [])
      : [],
  ])
  // one genre row, a different one per visit, drawn from what the library actually has
  let genre = null
  if (v.films) {
    const g = await api.getGenres(uid, { ParentId: v.films.Id, IncludeItemTypes: 'Movie', Recursive: true }).then((r) => r.Items).catch(() => [])
    const pick = g.length ? g[Math.floor(Math.random() * g.length)] : null
    if (pick) {
      const items = await api.getItems(uid, { ParentId: v.films.Id, IncludeItemTypes: 'Movie', Recursive: true, GenreIds: pick.Id, SortBy: 'CommunityRating', SortOrder: 'Descending', Limit: 16, Fields: FIELDS }).then((r) => r.Items).catch(() => [])
      if (items.length >= 5) genre = { name: pick.Name, items }
    }
  }
  const seen = new Set(next.map((e) => e.SeriesId))
  const resumeRow = resume.filter((i) => !(i.Type === 'Episode' && seen.has(i.SeriesId) && next.some((n) => n.Id === i.Id)))
  return { resume: resumeRow, next, films, series, anime, unseen, genre }
}

function pickFeatured(d) {
  return d.resume[0] || d.next[0] || d.unseen.find((i) => i.BackdropImageTags?.length) || d.films[0]
}

async function renderHome(page) {
  let root = page.querySelector('#jss-home')
  if (!root) {
    root = document.createElement('div')
    root.id = 'jss-home'
    root.setAttribute('data-theme', 'dark')
    page.prepend(root)
    root.addEventListener('click', onHomeClick)
    root.addEventListener('focusin', onHomeFocus)
  }
  const d = await loadHome()
  S.heroId = null
  root.innerHTML =
    heroMarkup() +
    `<div class="jss-rows">${[
      row('resume', 'Continue watching', d.resume, 'landscape'),
      row('next', 'Next up', d.next, 'landscape'),
      row('films', 'New films', d.films, 'poster'),
      row('series', 'New in series', d.series, 'poster'),
      row('anime', 'New in anime', d.anime, 'poster'),
      row('unseen', 'Not seen yet', d.unseen, 'poster'),
      d.genre ? row('genre', d.genre.name, d.genre.items, 'poster') : '',
    ].join('')}</div>`
  const feat = pickFeatured(d)
  S.featured = feat
  if (feat) setHero(feat)
  else root.querySelector('.jss-hero').hidden = true
  // focus: come back to the tile you left from, or start on the hero's primary action (TV)
  const back = sessionStorage.getItem('jss-last')
  const prev = back && root.querySelector(`.jss-tile[data-id="${back}"]`)
  if (prev && mode() !== 'mobile') { focusTile(prev) }
  else if (mode() === 'tv') root.querySelector('[data-act="play"]')?.focus({ preventScroll: true })
}

function onHomeClick(e) {
  const act = e.target.closest('[data-act]')
  if (act) {
    const i = S.items.get(S.heroId) || S.featured
    if (!i) return
    if (act.dataset.act === 'play') play(i)
    else location.hash = detailsHref(i)
    return
  }
  const pg = e.target.closest('[data-page]')
  if (pg) {
    const rail = pg.closest('.jss-row').querySelector('.rail')
    rail.scrollBy({ left: rail.clientWidth * 0.85 * +pg.dataset.page, behavior: 'smooth' })
    return
  }
  const t = e.target.closest('.jss-tile')
  if (t) sessionStorage.setItem('jss-last', t.dataset.id)
}

let heroTimer
function onHomeFocus(e) {
  const t = e.target.closest('.jss-tile')
  if (!t) return
  const r = t.closest('.jss-row')
  S.memory[r.dataset.row] = [...r.querySelectorAll('.jss-tile')].indexOf(t)
  if (mode() !== 'tv') return
  clearTimeout(heroTimer)
  heroTimer = setTimeout(() => setHero(S.items.get(t.dataset.id)), 160)
}

function focusTile(t) {
  t.focus({ preventScroll: true })
  const rail = t.closest('.rail')
  if (!rail) return t.scrollIntoView({ block: mode() === 'tv' ? 'center' : 'nearest', behavior: mode() === 'tv' ? 'auto' : 'smooth' })
  const pad = parseFloat(getComputedStyle(rail).scrollPaddingInlineStart) || 0
  rail.scrollTo({ left: Math.max(0, t.offsetLeft - rail.offsetLeft - pad), behavior: mode() === 'tv' ? 'auto' : 'smooth' })
  const rowEl = t.closest('.jss-row')
  if (mode() === 'tv') {
    const rows = rowEl.parentElement
    rows.scrollTo({ top: rowEl.offsetTop, behavior: 'auto' })
  } else rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

// ---------------------------------------------------------------------------- library
// Films / series / anime / collections: one grid with dssoca controls instead of Jellyfin's
// tabbed library pages. Sort, show and genre are remembered per library for the session.
const SORTS = [
  { value: 'title', label: 'a–z', by: 'SortName', order: 'Ascending' },
  { value: 'added', label: 'added', by: 'DateCreated,SortName', order: 'Descending' },
  { value: 'year', label: 'year', by: 'ProductionYear,PremiereDate,SortName', order: 'Descending' },
  { value: 'rating', label: 'rating', by: 'CommunityRating,SortName', order: 'Descending' },
]
const SHOWS = [
  { value: 'all', label: 'all' },
  { value: 'unseen', label: 'not seen' },
  { value: 'fav', label: 'favourites' },
]
const LIB_LABEL = { films: 'Films', series: 'Series', anime: 'Anime', collections: 'Collections' }
const LIB_TYPE = { films: 'Movie', series: 'Series', anime: 'Series', collections: 'BoxSet' }
const LIB = {}

function segmented(name, label, opts, value) {
  return `<div class="ss-segmented" role="radiogroup" aria-label="${esc(label)}" data-ctl="${name}">${opts
    .map((o) => `<button type="button" class="segment${o.value === value ? ' selected' : ''}" role="radio" aria-checked="${o.value === value}" tabindex="${o.value === value ? 0 : -1}" data-value="${o.value}"><span class="label">${esc(o.label)}</span></button>`)
    .join('')}</div>`
}

function libView() {
  const { path, q } = route()
  if (!['/movies', '/tv', '/list'].includes(path)) return null
  const pid = q.get('topParentId') || q.get('parentId')
  for (const [k, v] of Object.entries(S.views)) if (v && v.Id === pid) return { key: k, view: v }
  return null
}

async function renderLibrary(page, { key, view }) {
  const st = (LIB[key] ||= JSON.parse(sessionStorage.getItem('jss-lib-' + key) || 'null') || { sort: 'title', show: 'all', genre: '' })
  let root = page.querySelector('#jss-lib')
  if (!root || root.dataset.key !== key) {
    root?.remove()
    root = document.createElement('div')
    root.id = 'jss-lib'
    root.dataset.key = key
    root.setAttribute('data-theme', 'dark')
    page.prepend(root)
    const genres = key === 'collections' ? [] : await S.api
      .getGenres(S.user.Id, { ParentId: view.Id, IncludeItemTypes: LIB_TYPE[key], Recursive: true })
      .then((r) => r.Items).catch(() => [])
    root.innerHTML = `<header class="jss-lib-head">
  <div class="titles"><h1 class="title">${LIB_LABEL[key]}</h1><span class="count" role="status"></span></div>
  <div class="tools">
    ${segmented('sort', 'Sort by', SORTS, st.sort)}
    ${key === 'collections' ? '' : segmented('show', 'Show', SHOWS, st.show)}
    ${genres.length ? `<div class="ss-select"><label class="lbl sr-only" for="jss-genre">Genre</label><div class="control"><select class="select" id="jss-genre" data-ctl="genre"><option value="">all genres</option>${genres.map((g) => `<option value="${g.Id}"${g.Id === st.genre ? ' selected' : ''}>${esc(g.Name.toLowerCase())}</option>`).join('')}</select><span class="chevron" aria-hidden="true"></span></div></div>` : ''}
  </div>
</header>
<div class="jss-lib-body"><div class="jss-grid" role="list"></div><nav class="jss-az jss-desk" aria-label="Jump to letter">${'#ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => `<button type="button" data-az="${l}">${l}</button>`).join('')}</nav></div>`
    mount(root)
    const set = (k, v) => { st[k] = v; sessionStorage.setItem('jss-lib-' + key, JSON.stringify(st)); fillGrid(root, key, view, st) }
    root.addEventListener('ss:change', (e) => { const c = e.target.closest('[data-ctl]'); if (c) set(c.dataset.ctl, e.detail.value) })
    root.addEventListener('change', (e) => { if (e.target.dataset.ctl === 'genre') set('genre', e.target.value) })
    root.addEventListener('click', (e) => {
      const az = e.target.closest('[data-az]')
      if (az) {
        const l = az.dataset.az
        const t = [...root.querySelectorAll('.jss-tile')].find((x) => (l === '#' ? /^[^a-z]/i : new RegExp('^[' + l + '-Z]', 'i')).test(x.dataset.l || ''))
        if (t) { t.focus({ preventScroll: true }); t.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
        return
      }
      const t = e.target.closest('.jss-tile')
      if (t) sessionStorage.setItem('jss-last', t.dataset.id)
    })
  }
  await fillGrid(root, key, view, st)
  const back = sessionStorage.getItem('jss-last')
  const prev = back && root.querySelector(`.jss-tile[data-id="${back}"]`)
  if (prev && mode() !== 'mobile') { prev.focus({ preventScroll: true }); prev.scrollIntoView({ block: 'center' }) }
  else if (mode() === 'tv') root.querySelector('.jss-tile')?.focus({ preventScroll: true })
}

async function fillGrid(root, key, view, st) {
  const sort = SORTS.find((x) => x.value === st.sort) || SORTS[0]
  const q = { ParentId: view.Id, IncludeItemTypes: LIB_TYPE[key], Recursive: true, SortBy: sort.by, SortOrder: sort.order, Fields: 'PrimaryImageAspectRatio,SortName', EnableImageTypes: 'Primary', ImageTypeLimit: 1 }
  if (st.show === 'unseen') q.IsPlayed = false
  if (st.show === 'fav') q.IsFavorite = true
  if (st.genre) q.GenreIds = st.genre
  const grid = root.querySelector('.jss-grid')
  root.classList.add('busy')
  const r = await S.api.getItems(S.user.Id, q).catch(() => ({ Items: [] }))
  root.classList.remove('busy')
  const n = r.Items.length
  root.querySelector('.count').textContent = `${n} title${n === 1 ? '' : 's'}`
  root.querySelector('.jss-az')?.toggleAttribute('hidden', st.sort !== 'title' || n < 40)
  grid.innerHTML = n
    ? r.Items.map((i) => tile(i, 'poster', `data-l="${esc((i.SortName || i.Name || '').slice(0, 1))}"`)).join('')
    : `<div class="ss-empty empty" role="status" aria-atomic="true"><div class="ic glyph" aria-hidden="true">⌕</div><p class="title" role="heading" aria-level="2">Nothing here</p><p class="msg">No titles match these filters.</p></div>`
}

// ---------------------------------------------------------------------------- shortcuts
// Desktop keyboard shortcuts in dssoca's grammar ("mod+k", "?", "1"), listed in a dssoca
// ShortcutsHelp-style dialog. dssoca's own registry is Svelte-runes only, so this is a small
// framework-free twin of it (see the Kbd / ShortcutsHelp markup contracts).
const APPLE = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
const CAP = { mod: APPLE ? '⌘' : 'Ctrl', shift: APPLE ? '⇧' : 'Shift', alt: APPLE ? '⌥' : 'Alt', esc: 'Esc', enter: 'Enter' }
const WORD = { mod: APPLE ? 'Command' : 'Control', shift: 'Shift', alt: 'Option', esc: 'Escape', '/': 'Slash', '?': 'Question mark' }
function kbd(keys) {
  const alts = keys.split(',').map((a) => a.trim().split('+'))
  const label = alts.map((a) => a.map((k) => WORD[k] || k.toUpperCase()).join(' ')).join(' or ')
  const body = alts
    .map((a) => a.map((k) => `<kbd class="key">${esc(CAP[k] || (k.length === 1 ? k.toUpperCase() : k))}</kbd>`).join('<span class="sep" aria-hidden="true">+</span>'))
    .join('<span class="or">or</span>')
  return `<kbd class="ss-kbd" data-hide-on-mobile="false" role="img" aria-label="${esc(label)}">${body}</kbd>`
}
const pageEl = () => document.querySelector('.page:not(.hide)')
const clickIn = (sel) => { const el = pageEl()?.querySelector(sel); if (el) { el.click(); return true } }
function cycleSeg(ctl, values) {
  const seg = pageEl()?.querySelector(`#jss-lib [data-ctl="${ctl}"]`)
  if (!seg) return
  const cur = seg.querySelector('.segment.selected')?.dataset.value
  const all = values || [...seg.querySelectorAll('.segment')].map((b) => b.dataset.value)
  const next = all[(all.indexOf(cur) + 1) % all.length]
  seg.querySelector(`.segment[data-value="${next}"]`)?.click()
}
const KEYS = [
  { group: 'General', label: 'Show keyboard shortcuts', keys: '?', run: () => toggleHelp() },
  { group: 'General', label: 'Search', keys: '/, mod+k', run: () => (location.hash = '#/search') },
  { group: 'General', label: 'Go to a top-bar section by its number', keys: '1–5', run: null },
  { group: 'General', label: 'Account and settings', keys: 'a', run: () => (location.hash = '#/mypreferencesmenu') },
  { group: 'Home', label: 'Play or resume the featured title', keys: 'p', run: () => clickIn('#jss-home [data-act="play"]') },
  { group: 'Home', label: 'Open the featured title', keys: 'i', run: () => clickIn('#jss-home [data-act="info"]') },
  { group: 'Home and libraries', label: 'Move between titles and rows', keys: '← ↑ → ↓', run: null },
  { group: 'Libraries', label: 'Next sort order', keys: 's', run: () => cycleSeg('sort') },
  { group: 'Libraries', label: 'Toggle all / not seen', keys: 'u', run: () => cycleSeg('show', ['all', 'unseen']) },
  { group: 'Libraries', label: 'Pick a genre', keys: 'g', run: () => pageEl()?.querySelector('#jss-genre')?.focus() },
  { group: 'Title page', label: 'Play or resume', keys: 'p', run: () => clickIn('.mainDetailButtons .btnResume:not(.hide)') || clickIn('.mainDetailButtons .btnPlay:not(.hide)') },
  { group: 'Title page', label: 'Mark watched / unwatched', keys: 'w', run: () => clickIn('.mainDetailButtons .btnPlaystate') },
  { group: 'Title page', label: 'Add to / remove from favourites', keys: 'f', run: () => clickIn('.mainDetailButtons .btnUserRating') },
]

function helpDialog() {
  let d = document.getElementById('jss-keys')
  if (d) return d
  const groups = []
  for (const k of KEYS) (groups.find((g) => g.name === k.group) || groups[groups.push({ name: k.group, items: [] }) - 1]).items.push(k)
  d = document.createElement('dialog')
  d.id = 'jss-keys'
  d.className = 'ss-modal'
  d.setAttribute('aria-labelledby', 'jss-keys-title')
  d.innerHTML = `<div class="panel">
  <header class="head"><h2 class="title" id="jss-keys-title">Keyboard shortcuts</h2><button type="button" class="close" data-ss-dismiss aria-label="Close">×</button></header>
  <div class="body"><div class="ss-shortcuts-help">${groups
    .map((g) => `<section class="group"><h3 class="gname">${esc(g.name)}</h3><dl class="rows">${g.items
      .map((i) => `<div class="row"><dt class="label"><span class="txt">${esc(i.label)}</span></dt><dd class="keys">${kbd(i.keys)}</dd></div>`)
      .join('')}</dl></section>`)
    .join('')}</div></div>
</div>`
  document.getElementById('jss-shell').append(d)
  return d
}
function toggleHelp() {
  const d = helpDialog()
  if (d.open) closeModal(d)
  else openModal(d)
}

function onShortcut(e) {
  if (mode() !== 'desktop' || !jssOn()) return false
  const a = document.activeElement
  if (/INPUT|TEXTAREA|SELECT/.test(a?.tagName) || a?.isContentEditable) return false
  const help = document.getElementById('jss-keys')
  if (document.querySelector('dialog[open]:not(#jss-keys), .dialogContainer .dialog')) return false
  const mod = e.ctrlKey || e.metaKey
  if (e.altKey) return false
  let hit = null
  if (mod) { if (e.key.toLowerCase() === 'k') hit = KEYS[1] }
  else if (e.key === '?') hit = KEYS[0]
  else if (help?.open) return false
  else if (e.key === '/') hit = KEYS[1]
  else if (/^[1-9]$/.test(e.key)) {
    const t = navItems()[+e.key - 1]
    if (t) hit = { run: () => (location.hash = t.href) }
  } else {
    const where = html.dataset.jss === 'home' ? 'Home' : pageEl()?.querySelector('#jss-lib') ? 'Libraries' : route().path === '/details' ? 'Title page' : 'General'
    hit = KEYS.find((k) => k.run && k.keys === e.key.toLowerCase() && !e.shiftKey && (k.group === where || k.group === 'General'))
  }
  if (!hit?.run) return false
  e.preventDefault()
  e.stopImmediatePropagation()
  hit.run()
  return true
}

// ---------------------------------------------------------------------------- D-pad
// One meaning per direction: left/right moves inside a strip (tabs, hero actions, a row),
// up/down moves between strips. Each row remembers where you were in it.
function strips() {
  const out = []
  if (jssOn() && mode() !== 'mobile')
    out.push({ id: 'top', els: [...document.querySelectorAll('#jss-shell .jss-top a')] })
  const home = document.querySelector('.page:not(.hide) #jss-home')
  if (home && html.dataset.jss === 'home') {
    const acts = [...home.querySelectorAll('.jss-hero:not([hidden]) .acts button')]
    if (acts.length) out.push({ id: 'hero', els: acts })
    for (const r of home.querySelectorAll('.jss-row'))
      out.push({ id: r.dataset.row, row: true, els: [...r.querySelectorAll('.jss-tile')] })
  }
  const lib = document.querySelector('.page:not(.hide) #jss-lib')
  if (lib && html.dataset.jss === 'on') {
    const tools = [...lib.querySelectorAll('.tools .segment, .tools select')]
    if (tools.length) out.push({ id: 'tools', els: tools })
    let top = null, cur = null
    for (const t of lib.querySelectorAll('.jss-grid .jss-tile')) {
      if (t.offsetTop !== top) { top = t.offsetTop; cur = { id: 'g' + out.length, grid: true, els: [] }; out.push(cur) }
      cur.els.push(t)
    }
  }
  return out
}

// Everything outside our strips (Jellyfin's title page, settings, search, its menus) gets one
// geometric D-pad model on the TV instead of Jellyfin's focus manager: the nearest focusable
// thing in the pressed direction, inside the open menu if there is one. Fields never swallow
// Up/Down; text fields keep Left/Right until the caret reaches an edge.
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
function openMenu() {
  const dlgs = [...document.querySelectorAll('dialog[open], .dialogContainer .dialog, .actionSheet')].filter(
    (d) => d.getClientRects().length && getComputedStyle(d).visibility !== 'hidden',
  )
  return dlgs[dlgs.length - 1] || null
}
function shown(el) {
  if (el.closest('.hide, [hidden], [inert], [aria-hidden="true"]')) return false
  const r = el.getBoundingClientRect()
  if (!r.width || !r.height) return false
  const cs = getComputedStyle(el)
  return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0
}
function candidates() {
  const menu = openMenu()
  const roots = menu
    ? [menu]
    : [jssOn() ? document.querySelector('#jss-shell .jss-top') : document.querySelector('.skinHeader'), document.querySelector('.page:not(.hide)')].filter(Boolean)
  const all = roots.flatMap((r) => [...r.querySelectorAll(FOCUSABLE)]).filter(shown)
  const set = new Set(all)
  // a focusable inside another focusable (a card's inner button) — keep the outer one
  return all.filter((el) => { let p = el.parentElement; while (p) { if (set.has(p)) return false; p = p.parentElement } return true })
}
function spatialTarget(from, dir) {
  const r = from.getBoundingClientRect()
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2
  let best = null, bestScore = Infinity
  for (const el of candidates()) {
    if (el === from || el.contains(from) || from.contains(el)) continue
    const b = el.getBoundingClientRect()
    // sideways moves stay on roughly the same line; never leap across the screen to the header
    if (Math.abs(dir) === 1 && (b.bottom < r.top - r.height || b.top > r.bottom + r.height)) continue
    const bx = b.left + b.width / 2, by = b.top + b.height / 2
    let main, cross
    if (dir === 2) { if (by <= cy || b.top < r.bottom - r.height / 2) continue; main = Math.max(0, b.top - r.bottom); cross = b.right < r.left ? r.left - b.right : b.left > r.right ? b.left - r.right : 0 }
    else if (dir === -2) { if (by >= cy || b.bottom > r.top + r.height / 2) continue; main = Math.max(0, r.top - b.bottom); cross = b.right < r.left ? r.left - b.right : b.left > r.right ? b.left - r.right : 0 }
    else if (dir === 1) { if (bx <= cx || b.left < r.right - r.width / 2) continue; main = Math.max(0, b.left - r.right); cross = b.bottom < r.top ? r.top - b.bottom : b.top > r.bottom ? b.top - r.bottom : 0 }
    else { if (bx >= cx || b.right > r.left + r.width / 2) continue; main = Math.max(0, r.left - b.right); cross = b.bottom < r.top ? r.top - b.bottom : b.top > r.bottom ? b.top - r.bottom : 0 }
    // ties go to reading order: the left edge for vertical moves, the top edge for horizontal ones
    const score = main + cross * 3 + Math.abs(Math.abs(dir) === 2 ? b.left - r.left : b.top - r.top) * 0.05
    if (score < bestScore) { bestScore = score; best = el }
  }
  return best
}
function textCaretInside(el, dir) {
  if (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|password|email|url|tel|number|)$/.test(el.type))) {
    if (Math.abs(dir) === 2) return false
    try {
      const at = dir === -1 ? el.selectionStart : el.selectionEnd
      return dir === -1 ? at > 0 : at < el.value.length
    } catch { return false }
  }
  return false
}
function moveSpatial(e, a, dir) {
  // every TV page, ours or Jellyfin's, except the player, whose arrows seek
  if (mode() !== 'tv' || route().path === '/video') return false
  if (textCaretInside(a, dir)) return false
  // pressing the opposite way goes back to where you just came from
  const back = S.lastMove && S.lastMove.to === a && S.lastMove.dir === -dir && S.lastMove.from.isConnected && shown(S.lastMove.from) && S.lastMove.from
  const target = back || spatialTarget(a && a !== document.body ? a : document.querySelector('#jss-shell .jss-top a.active') || document.body, dir)
  if (!target) {
    // nothing that way: still stop fields and Jellyfin from doing something surprising
    if (/INPUT|SELECT|TEXTAREA/.test(a?.tagName)) { e.preventDefault(); e.stopImmediatePropagation(); return true }
    return false
  }
  e.preventDefault()
  e.stopImmediatePropagation()
  S.lastMove = { from: a, to: target, dir }
  target.focus({ preventScroll: true })
  if (target.closest('#jss-shell, .skinHeader')) window.scrollTo({ top: 0 })
  else target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  return true
}

function onKey(e) {
  const dir = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[e.key]
  const a = document.activeElement
  if (onShortcut(e)) return
  if (!dir || e.altKey || e.ctrlKey || e.metaKey) return
  if (openMenu()) return void moveSpatial(e, a, dir)
  const list = strips()
  const si = list.findIndex((s) => s.els.includes(a))
  if (si < 0) return void moveSpatial(e, a, dir)
  const s = list[si]
  const ei = s.els.indexOf(a)
  let target = null
  if (Math.abs(dir) === 1) target = s.els[ei + dir] || null
  else {
    const to = list[si + dir / 2]
    if (to) {
      if (to.grid) target = to.els[Math.min(s.grid ? ei : 0, to.els.length - 1)]
      else if (to.row) target = to.els[Math.min(S.memory[to.id] ?? 0, to.els.length - 1)]
      else if (to.id === 'top') target = to.els.find((x) => x.classList.contains('active')) || to.els[1] || to.els[0]
      else target = to.els[0]
    }
  }
  // no strip that way (e.g. Down from the top bar on a title page): hand over to the geometric model
  if (!target && Math.abs(dir) === 2) { if (moveSpatial(e, a, dir)) return }
  e.preventDefault()
  e.stopImmediatePropagation()
  if (!target) return
  if (target.classList.contains('jss-tile')) focusTile(target)
  else {
    target.focus({ preventScroll: true })
    if (s.row && mode() === 'tv') document.querySelector('#jss-home .jss-rows')?.scrollTo({ top: 0 })
    if (target.closest('.jss-hero') && S.featured && mode() !== 'tv') setHero(S.featured)
  }
}

// Jellyfin's TV layout leaves the details backdrop empty (it uses a global one); fill it so the
// page keeps its art on every layout.
async function fillBackdrop() {
  const id = route().q.get('id')
  if (!id) return
  for (let n = 0; n < 30; n++) {
    await sleep(150)
    const bd = document.querySelector('.itemDetailPage:not(.hide) .itemBackdrop')
    if (!bd) continue
    if (bd.style.backgroundImage) return
    const i = await S.api.getItem(S.user.Id, id).catch(() => null)
    const url = i && backdropUrl(i, mode() === 'mobile' ? 1000 : 1920)
    if (url && route().q.get('id') === id) {
      bd.style.backgroundImage = `url("${url}")`
      bd.style.backgroundSize = 'cover'
    }
    return
  }
}

// Jellyfin keeps sign-out and the dashboard in its app-bar user menu, which the shell hides:
// put them on the account page instead.
async function accountActions() {
  for (let n = 0; n < 30; n++) {
    await sleep(150)
    const page = document.querySelector('.page:not(.hide)')
    if (!page || route().path !== '/mypreferencesmenu') return
    if (page.querySelector('#jss-account')) return
    const anchor = page.querySelector('.verticalSection, .readOnlyContent, .content-primary') || page
    const box = document.createElement('div')
    box.id = 'jss-account'
    box.setAttribute('data-theme', 'dark')
    box.innerHTML = `${S.user.Policy?.IsAdministrator ? `<button class="ss-btn secondary" type="button" data-acc="dash">${ico('settings', { px: 16, class: 'affix' })}<span class="label">server dashboard</span></button>` : ''}
<button class="ss-btn danger" type="button" data-acc="out"><span class="label">sign out</span></button>`
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-acc]')
      if (!b) return
      if (b.dataset.acc === 'dash') location.hash = '#/dashboard'
      else if (window.Dashboard?.logout) window.Dashboard.logout()
      else S.api.logout().finally(() => location.reload())
    })
    anchor.append(box)
    return
  }
}

// ---------------------------------------------------------------------------- boot
async function onView() {
  syncShell()
  const { path } = route()
  const lib = libView()
  if (lib) {
    await sleep(0)
    const page = document.querySelector('.page:not(.hide)')
    if (page) renderLibrary(page, lib).catch((e) => console.error('[jellyssoca] library', e))
    return
  }
  if (path === '/details') return fillBackdrop()
  if (path === '/mypreferencesmenu') return accountActions()
  if (path !== '/home' && path !== '/') return
  await sleep(0)
  const page = document.querySelector('.page.homePage:not(.hide)') || document.querySelector('.homePage')
  if (page) renderHome(page).catch((e) => console.error('[jellyssoca] home', e))
}

async function boot() {
  for (let n = 0; n < 600; n++) {
    const api = window.ApiClient
    if (api && api.getCurrentUserId && api.getCurrentUserId() && api.accessToken && api.accessToken()) break
    await sleep(100)
  }
  S.api = window.ApiClient
  if (!S.api?.getCurrentUserId()) return
  S.user = await S.api.getCurrentUser()
  S.views = {}
  const views = await S.api.getUserViews({}, S.user.Id)
  for (const v of views.Items) {
    const n = v.Name.toLowerCase()
    if (v.CollectionType === 'movies' && !S.views.films) S.views.films = v
    else if (v.CollectionType === 'tvshows' && /anim/.test(n)) S.views.anime = v
    else if (v.CollectionType === 'tvshows' && !S.views.series) S.views.series = v
    else if (v.CollectionType === 'boxsets') S.views.collections = v
  }
  const cache = JSON.stringify({
    user: { Id: S.user.Id, Name: S.user.Name, Policy: { IsAdministrator: !!S.user.Policy?.IsAdministrator } },
    views: Object.fromEntries(Object.entries(S.views).map(([k, v]) => [k, { Id: v.Id, Name: v.Name, CollectionType: v.CollectionType }])),
  })
  if (cache !== localStorage.getItem('jss-cache') || !document.getElementById('jss-shell')) {
    localStorage.setItem('jss-cache', cache)
    buildShell()
  }
  if (!S.wired) {
    S.wired = true
    addEventListener('hashchange', onView)
    document.addEventListener('viewshow', onView)
    addEventListener('keydown', onKey, true)
    addEventListener('resize', syncShell)
    new MutationObserver(syncShell).observe(html, { attributes: true, attributeFilter: ['class'] })
  }
  onView()
}

// First paint: Jellyfin draws its own chrome before the API is ready, and boot() needs two
// requests. Decide the layout state synchronously from the URL and the stored session, and draw
// the shell from the last known user + libraries, so the page never flashes Jellyfin's layout.
function early() {
  let creds = null
  try { creds = JSON.parse(localStorage.getItem('jellyfin_credentials') || 'null') } catch {}
  const signedIn = !!creds?.Servers?.some((x) => x.AccessToken && x.UserId)
  syncShell()
  if (!signedIn) { html.dataset.jss = 'off'; return }
  let cache = null
  try { cache = JSON.parse(localStorage.getItem('jss-cache') || 'null') } catch {}
  if (!cache || !creds.Servers.some((x) => x.UserId === cache.user.Id)) return
  S.user = cache.user
  S.views = cache.views
  const draw = () => { buildShell(); syncShell() }
  if (document.body) draw()
  else document.addEventListener('DOMContentLoaded', draw, { once: true })
}
early()

// re-boot after sign-out / sign-in, when Jellyfin swaps the user under us
let booted = false
async function watchUser() {
  for (;;) {
    const id = window.ApiClient?.getCurrentUserId?.()
    if (id && !booted) { booted = true; boot() }
    if (!id && booted) { booted = false; document.getElementById('jss-shell')?.remove(); html.dataset.jss = 'off' }
    if (id && booted && S.user && S.user.Id !== id) location.reload()
    await sleep(1000)
  }
}
watchUser()
