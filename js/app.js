/* JCW Booth Finder — app logic. No framework, no build step. */
(function () {
  'use strict';

  var D = window.JCW_DATA, FP = window.JCW_FLOORPLAN, icon = window.JCW_ICON;
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

  // ---------- Data ----------
  var ZONE_ORDER = { A: 0, B: 1, C: 2, F: 3, Z: 4, O: 5, Sponsor: 6 };
  var CATS = ['All', 'Coffee', 'Equipment', 'Food & Beverages', 'Dessert', 'Non-coffee', 'Tea', 'Ingredients'];
  function normalize(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function sortKey(s) { return normalize(s).replace(/[^0-9a-z]/g, ''); }
  function initials(n) {
    return normalize(n).replace(/[^0-9a-z ]/g, ' ').trim().split(/\s+/).slice(0, 2)
      .map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || '?';
  }
  function codeKey(code) {
    var m = /^Sponsor (\d+)$/.exec(code); if (m) return [6, +m[1], ''];
    m = /^([A-Z])(\d+)([AB]?)$/.exec(code); if (!m) return [9, 0, code];
    return [ZONE_ORDER[m[1]] == null ? 9 : ZONE_ORDER[m[1]], +m[2], m[3]];
  }
  function cmpCode(a, b) { a = codeKey(a); b = codeKey(b); return a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0); }
  function cmpName(a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; }

  var EX = D.exhibitors.slice();
  var bySlug = {}, byCode = {};
  EX.forEach(function (e) {
    e.key = sortKey(e.name) || normalize(e.name);
    e.norm = normalize(e.name);
    e.initials = initials(e.name);
    bySlug[e.slug] = e;
    e.codes.forEach(function (c) { (byCode[c] = byCode[c] || []).push(e); });
  });
  EX.sort(cmpName);
  // Map cells: each multi-booth exhibitor is drawn as one cell; BOOTH maps every code to its cell
  var CELLS = FP.cells(EX.filter(function (e) { return e.codes.length > 1; }).map(function (e) { return { codes: e.codes, label: e.booth }; }));
  var BOOTH = {};
  CELLS.forEach(function (c) {
    var names = [];
    c.codes.forEach(function (code) { (byCode[code] || []).forEach(function (e) { if (names.indexOf(e.name) < 0) names.push(e.name); }); });
    c.name = names.length <= 2 ? names.join(' + ') : names[0] + ' +' + (names.length - 1);
    c.codes.forEach(function (code) { BOOTH[code] = c; });
  });
  var LANDMARKS = FP.features.filter(function (f) { return f.landmark; });

  function zoneOf(code) { return /^Sponsor/.test(code) ? 'Sponsor' : code.charAt(0); }
  function areaOf(code) {
    if (/^Sponsor/.test(code)) return +code.split(' ')[1] >= 12 ? 'Outdoor' : 'Main hall';
    var z = code.charAt(0), n = parseInt(code.slice(1), 10);
    if (z === 'A') return n <= 20 ? 'Main hall · east wall' : n <= 40 ? 'Main hall · west wall' : n <= 56 ? 'Main hall · south wall' : n === 57 ? 'Main hall · north side' : 'Outdoor south';
    if (z === 'B' || z === 'C') return 'Main hall';
    if (z === 'F') return 'Outdoor east · food';
    return 'Outdoor south';
  }
  function nearestLandmark(code) {
    var b = BOOTH[code]; if (!b) return null;
    var best = null, bd = Infinity;
    LANDMARKS.forEach(function (f) {
      var dx = Math.max(f.x - b.cx, 0, b.cx - (f.x + f.w)), dy = Math.max(f.y - b.cy, 0, b.cy - (f.y + f.h));
      var d = dx * dx + dy * dy; if (d < bd) { bd = d; best = f; }
    });
    return best;
  }
  function locationText(code) {
    if (!BOOTH[code]) return 'Not shown on the floor plan';
    var l = nearestLandmark(code); return areaOf(code) + (l ? ', near ' + l.name : '');
  }
  function onMap(e) { return e.codes.some(function (c) { return BOOTH[c]; }); }

  // ---------- State ----------
  var LS_KEY = 'jcw-booth-finder.v1';
  function load() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; } }
  var saved = load();
  var state = {
    visit: saved.visit && typeof saved.visit === 'object' ? saved.visit : {},
    wish: saved.wish && typeof saved.wish === 'object' ? saved.wish : {},   // { slug: [{ id, text, done }] }
    sort: saved.sort === 'name' ? 'name' : 'code',
    legend: saved.legend !== false,
    tab: 'map', sheet: 'peek', query: '', category: 'All',
    selected: null,        // { code, slug? }
    highlight: false,      // search results shown on the map
    detail: null
  };
  // Saved entries for exhibitors missing from the current data are KEPT (just not shown): the daily data
  // refresh can rename or drop an exhibitor, and the visitor's list/wishlist must survive that.
  // Only malformed values are cleaned up.
  Object.keys(state.visit).forEach(function (s) { var v = state.visit[s]; if (!v || typeof v !== 'object') delete state.visit[s]; });
  Object.keys(state.wish).forEach(function (s) {
    var l = state.wish[s];
    if (!Array.isArray(l)) { delete state.wish[s]; return; }
    state.wish[s] = l.filter(function (it) { return it && typeof it.text === 'string' && it.text; });
    if (!state.wish[s].length) delete state.wish[s];
  });
  var SCHEMA = 1;   // bump and migrate in load() if the saved shape ever changes
  var askedToPersist = false;
  function persist() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ schema: SCHEMA, visit: state.visit, wish: state.wish, sort: state.sort, legend: state.legend })); } catch (e) { /* storage unavailable */ }
    // Once the visitor has saved something, ask the browser not to clear this site's storage under pressure
    if (!askedToPersist && (Object.keys(state.visit).length || Object.keys(state.wish).length) && navigator.storage && navigator.storage.persist) {
      askedToPersist = true;
      navigator.storage.persisted().then(function (yes) { if (!yes) return navigator.storage.persist(); }).catch(function () { /* not supported */ });
    }
  }
  function wishOf(slug) { return state.wish[slug] || []; }
  function toBuy(slug) { return wishOf(slug).filter(function (it) { return !it.done; }).length; }
  function inList(slug) { return !!state.visit[slug]; }
  function isVisited(slug) { return !!(state.visit[slug] && state.visit[slug].v); }
  function visitItems() { return Object.keys(state.visit).map(function (s) { return bySlug[s]; }).filter(Boolean); }
  function counts() { var it = visitItems(), done = it.filter(function (e) { return isVisited(e.slug); }).length; return { total: it.length, done: done, todo: it.length - done }; }

  // ---------- Elements ----------
  var app = $('#app'), svg = $('#map-svg'), world = $('#world'), plan = $('#plan'), markersG = $('#markers'), pin = $('#pin');
  var vpEl = $('#map-viewport'), sheet = $('#sheet'), sheetBody = $('#sheet-body'), grab = $('#sheet-grab');
  var controls = $('#map-controls'), legend = $('#legend'), visitKey = $('#visit-key');
  var detail = $('#detail'), toastEl = $('#toast'), header = $('.map-header');
  var backdrop = document.createElement('div'); backdrop.className = 'sheet-backdrop'; backdrop.dataset.act = 'backdrop';
  $('#map-screen').insertBefore(backdrop, sheet);

  $('#legend-toggle').innerHTML = icon('layers', 16);
  $('#zoom-in').innerHTML = icon('plus', 20); $('#zoom-out').innerHTML = icon('minus', 20); $('#zoom-fit').innerHTML = icon('expand', 18);
  $('#tab-icon-map').insertAdjacentHTML('afterbegin', icon('map'));
  $('#tab-icon-list').insertAdjacentHTML('afterbegin', icon('visitList'));

  var PLAN_SVG = FP.render(CELLS);
  plan.innerHTML = PLAN_SVG;
  var boothEls = {}, cellEls = [];   // boothEls: every code → its cell element (merged cells share one)
  plan.querySelectorAll('.booth').forEach(function (el) {
    cellEls.push(el);
    el.dataset.codes.split('|').forEach(function (c) { boothEls[c] = el; });
  });

  // ---------- Map view (pan / zoom) ----------
  // Zoom bands: < OVERVIEW → visit markers only; < NAMES → booth codes; ≥ NAMES → exhibitor names
  var view = { s: 1, x: 0, y: 0 }, minS = 0.3, maxS = 3.2, OVERVIEW = 0.6, NAMES = 0.85;
  var raf = 0, anim = null, lastOverview = null, lastNames = null;
  function vpRect() { return svg.getBoundingClientRect(); }
  function visibleBox() {
    var r = vpRect(), top = header.getBoundingClientRect().bottom - r.top;
    var bottom = state.tab === 'map' ? Math.min(r.height, sheet.getBoundingClientRect().top - r.top) : r.height;
    if (state.sheet === 'full') bottom = r.height - 160;
    return { w: r.width, h: r.height, top: top, bottom: Math.max(top + 120, bottom) };
  }
  function fitScale() { var vb = visibleBox(); return Math.min((vb.w - 24) / FP.width, (vb.bottom - vb.top - 24) / FP.height); }
  function clampView() {
    var r = vpRect(), W = FP.width * view.s, H = FP.height * view.s;
    view.x = clamp(view.x, r.width * 0.5 - W, r.width * 0.5);
    view.y = clamp(view.y, r.height * 0.5 - H, r.height * 0.5);
  }
  function applyView() {
    raf = 0;
    world.setAttribute('transform', 'translate(' + view.x.toFixed(2) + ' ' + view.y.toFixed(2) + ') scale(' + view.s.toFixed(4) + ')');
    svg.style.setProperty('--inv', (1 / view.s).toFixed(4));
    var ov = view.s < OVERVIEW;
    if (ov !== lastOverview) { lastOverview = ov; svg.classList.toggle('overview', ov); updateOverlays(); }
    var nm = view.s >= NAMES;
    if (nm !== lastNames) { lastNames = nm; svg.classList.toggle('names', nm); }
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(applyView); }
  function stopAnim() { if (anim) { cancelAnimationFrame(anim.id); anim = null; } }
  function animateTo(t, dur) {
    stopAnim();
    var from = { s: view.s, x: view.x, y: view.y }, start = performance.now(); dur = dur || 380;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function step(now) {
      var k = reduce ? 1 : Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - k, 3);
      view.s = from.s + (t.s - from.s) * e; view.x = from.x + (t.x - from.x) * e; view.y = from.y + (t.y - from.y) * e;
      applyView();
      if (k < 1) anim.id = requestAnimationFrame(step); else anim = null;
    }
    anim = { id: requestAnimationFrame(step) };
  }
  function targetFor(mx, my, s) {
    var vb = visibleBox();
    var t = { s: s, x: vb.w / 2 - mx * s, y: (vb.top + vb.bottom) / 2 - my * s };
    var keep = view; view = t; clampView(); t = view; view = keep;
    return t;
  }
  function zoomAt(px, py, f) {
    var s = clamp(view.s * f, minS, maxS); f = s / view.s;
    view.x = px - (px - view.x) * f; view.y = py - (py - view.y) * f; view.s = s;
    clampView(); schedule();
  }
  function zoomCenter(f) {
    var vb = visibleBox(), s = clamp(view.s * f, minS, maxS), px = vb.w / 2, py = (vb.top + vb.bottom) / 2;
    animateTo({ s: s, x: px - (px - view.x) * (s / view.s), y: py - (py - view.y) * (s / view.s) }, 260);
  }
  function boundsOf(codes) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    codes.forEach(function (c) { var b = BOOTH[c]; if (!b) return; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
    return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function fitTo(codes, maxScale) {
    var bb = boundsOf(codes); if (!bb) return;
    var vb = visibleBox();
    var s = clamp(Math.min((vb.w - 48) / bb.w, (vb.bottom - vb.top - 48) / bb.h), minS, maxScale || 1.3);
    animateTo(targetFor(bb.x + bb.w / 2, bb.y + bb.h / 2, s));
  }
  function fitAll() { animateTo(targetFor(FP.width / 2, FP.height / 2, clamp(fitScale(), minS, maxS))); }
  function updateLimits() { minS = Math.min(0.9, fitScale() * 0.9); }

  // Gestures
  var pointers = new Map(), gesture = null;
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function midOf(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  vpEl.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return;
    vpEl.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stopAnim();
    var r = vpRect();
    if (pointers.size === 1) gesture = { type: 'tap', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
    else if (pointers.size === 2) {
      var p = Array.from(pointers.values()), m = midOf(p[0], p[1]);
      gesture = { type: 'pinch', d0: dist(p[0], p[1]) || 1, s0: view.s, mx: (m.x - r.left - view.x) / view.s, my: (m.y - r.top - view.y) / view.s };
    }
  });
  vpEl.addEventListener('pointermove', function (e) {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    var r = vpRect();
    if (gesture.type === 'tap' && Math.hypot(e.clientX - gesture.sx, e.clientY - gesture.sy) > 6) { gesture.type = 'pan'; vpEl.classList.add('dragging'); }
    if (gesture.type === 'pan') {
      view.x = gesture.vx + (e.clientX - gesture.sx); view.y = gesture.vy + (e.clientY - gesture.sy); clampView(); schedule();
    } else if (gesture.type === 'pinch' && pointers.size >= 2) {
      var p = Array.from(pointers.values()), m = midOf(p[0], p[1]);
      view.s = clamp(gesture.s0 * dist(p[0], p[1]) / gesture.d0, minS, maxS);
      view.x = (m.x - r.left) - gesture.mx * view.s; view.y = (m.y - r.top) - gesture.my * view.s;
      clampView(); schedule();
    }
  });
  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (gesture && gesture.type === 'tap' && pointers.size === 0 && e.type === 'pointerup') handleMapTap(e.clientX, e.clientY);
    if (pointers.size === 1) { var p = Array.from(pointers.values())[0]; gesture = { type: 'pan', sx: p.x, sy: p.y, vx: view.x, vy: view.y }; }
    else if (pointers.size === 0) { gesture = null; vpEl.classList.remove('dragging'); }
  }
  vpEl.addEventListener('pointerup', endPointer);
  vpEl.addEventListener('pointercancel', endPointer);
  vpEl.addEventListener('wheel', function (e) {
    e.preventDefault(); stopAnim();
    var r = vpRect(), f = Math.exp(-(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0015);
    zoomAt(e.clientX - r.left, e.clientY - r.top, f);
  }, { passive: false });

  function boothAt(cx, cy) {
    var el = document.elementFromPoint(cx, cy), b = el && el.closest ? el.closest('.booth') : null;
    if (b && plan.contains(b)) return b.dataset.code;
    var r = vpRect(), mx = (cx - r.left - view.x) / view.s, my = (cy - r.top - view.y) / view.s, tol = 14 / view.s, best = null, bd = Infinity;
    CELLS.forEach(function (bt) {
      var dx = Math.max(bt.x - mx, 0, mx - (bt.x + bt.w)), dy = Math.max(bt.y - my, 0, my - (bt.y + bt.h)), d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = bt.code; }
    });
    return bd <= tol ? best : null;
  }
  function handleMapTap(cx, cy) {
    var code = boothAt(cx, cy);
    if (code) selectBooth(code);
    else if (state.selected) clearSelection();
  }

  // ---------- Booth states, pin, markers ----------
  function highlightCodes() {
    if (!state.selected) return [];
    if (state.selected.slug) return bySlug[state.selected.slug].codes;
    var ex = byCode[state.selected.code] || [];
    return ex.length === 1 ? ex[0].codes : [state.selected.code];
  }
  function applyBoothStates() {
    var hl = {}, sv = {}, vs = {}, match = null;
    highlightCodes().forEach(function (c) { hl[c] = 1; });
    visitItems().forEach(function (e) { e.codes.forEach(function (c) { if (isVisited(e.slug)) vs[c] = 1; else sv[c] = 1; }); });
    if (state.highlight) { match = {}; results().forEach(function (e) { e.codes.forEach(function (c) { match[c] = 1; }); }); }
    cellEls.forEach(function (el) {
      var codes = el.dataset.codes.split('|'), any = function (m) { return !!m && codes.some(function (c) { return m[c]; }); };
      var isHl = any(hl), isVs = any(vs), cl = el.classList;
      cl.toggle('selected', isHl);
      cl.toggle('saved', any(sv) && !isVs);
      cl.toggle('visited', isVs);
      cl.toggle('dimmed', !!match && !any(match) && !isHl);
    });
    // Draw marked booths last so neighbouring booths never cover their badge or outline
    Object.keys(sv).concat(Object.keys(vs), Object.keys(hl)).forEach(function (c) { if (boothEls[c]) plan.appendChild(boothEls[c]); });
    // Pin above the selected booth
    var sel = state.selected && BOOTH[state.selected.code];
    if (sel) pin.setAttribute('transform', 'translate(' + sel.cx + ' ' + (sel.cy - sel.h / 2) + ')');
    pin.toggleAttribute('hidden', !sel); // SVG elements have no `hidden` property, so set the attribute
    // Constant-size markers for the zoomed-out view
    markersG.innerHTML = visitItems().map(function (e) {
      var bb = boundsOf(e.codes); if (!bb) return '';
      var done = isVisited(e.slug);
      return '<g class="vm ' + (done ? 'vm-done' : 'vm-todo') + '" transform="translate(' + (bb.x + bb.w / 2).toFixed(1) + ' ' + (bb.y + bb.h / 2).toFixed(1) + ')"><g class="vm-inner"><circle r="9"/>' +
        (done ? '<path d="M-3.6 0.2 L-1 2.8 L3.8 -2.4"/>' : '<path d="M-3 -4 h6 v8 l-3 -1.9 l-3 1.9 z"/>') + '</g></g>';
    }).join('');
    updateOverlays();
  }
  function updateOverlays() {
    var c = counts(), ov = view.s < OVERVIEW;
    var showKey = ov && c.total > 0;
    visitKey.hidden = !showKey;
    if (showKey) visitKey.innerHTML = '<span><i class="dot todo"></i>' + c.todo + ' to visit</span><span><i class="dot done"></i>' + c.done + ' visited</span>';
    legend.hidden = showKey;                       // the overview shows the Visit List key instead
    legend.classList.toggle('closed', !state.legend);
    $('#legend-toggle').setAttribute('aria-expanded', String(state.legend));
  }

  // ---------- Search ----------
  function results() {
    var list = EX, q = normalize(state.query.trim()).replace(/\s+/g, ' ');
    if (state.category !== 'All') list = list.filter(function (e) { return e.category === state.category; });
    if (!q) return list;
    var cq = q.toUpperCase();
    if (/^([A-Z]\d+[AB]?|SPONSOR ?\d+)$/.test(cq)) {
      if (/^SPONSOR/.test(cq)) cq = 'Sponsor ' + cq.replace(/\D/g, '');
      var exact = list.filter(function (e) { return e.codes.indexOf(cq) >= 0; });
      if (exact.length) return exact;
      return list.filter(function (e) { return e.codes.some(function (c) { return c.toUpperCase().indexOf(cq) === 0; }); });
    }
    var words = q.split(' ');
    return list.filter(function (e) { return words.every(function (w) { return e.norm.indexOf(w) >= 0; }); });
  }
  function filtering() { return !!state.query.trim() || state.category !== 'All'; }

  // ---------- Bottom sheet ----------
  // Instagram picture when stored (avatars/), otherwise initials; a failed image falls back to the initials
  function avatarHTML(e, lg) {
    var img = e.avatar ? '<img src="' + esc(e.avatar) + '" alt="" loading="lazy" decoding="async" onerror="this.parentNode.classList.remove(\'photo\');this.remove()">' : '';
    return '<span class="avatar z-' + e.zone + (lg ? ' lg' : '') + (img ? ' photo' : '') + '" aria-hidden="true"><span class="ini">' + esc(e.initials) + '</span>' + img + '</span>';
  }
  function pillHTML(label, zone) { return '<span class="pill z-' + zone + '">' + esc(label) + '</span>'; }
  function exRowHTML(e, act, swipe) {
    var saved = inList(e.slug);
    var row = '<button class="ex-row" data-act="' + (act || (onMap(e) ? 'locate' : 'detail')) + '" data-slug="' + e.slug + '">' + avatarHTML(e) +
      '<span class="txt"><span class="t-title truncate">' + esc(e.name) + '</span><span class="t-caption c-secondary">' + esc(e.category) + '</span></span>' +
      pillHTML(e.booth, e.zone) + (saved ? '<span class="saved-ic" aria-label="In your Visit List">' + icon('bookmarkCheck', 20) + '</span>' : '') + '</button>';
    if (!swipe) return row;
    // Swipe left on the row to save it to the Visit List, or to remove it once saved
    return '<div class="ex-swipe' + (saved ? ' saved' : '') + '" data-slug="' + e.slug + '"><span class="swipe-act" aria-hidden="true"><span>' +
      (saved ? icon('trash', 22) + '<span class="t-tab">Remove</span>' : icon('bookmark', 22) + '<span class="t-tab">Save</span>') + '</span></span>' + row + '</div>';
  }
  function addBtnHTML(e) {
    return inList(e.slug)
      ? '<button class="btn btn-added btn-grow" data-act="toggle-list" data-slug="' + e.slug + '" aria-pressed="true">' + icon('bookmarkCheck', 20) + 'In Visit List</button>'
      : '<button class="btn btn-primary btn-grow" data-act="toggle-list" data-slug="' + e.slug + '" aria-pressed="false">' + icon('bookmark', 20) + 'Add to Visit List</button>';
  }
  function emptyHTML(ic, title, body, btn) {
    return '<div class="empty"><span class="circle">' + icon(ic, 32) + '</span><p class="t-heading">' + esc(title) + '</p><p class="t-body-sm c-secondary">' + esc(body) + '</p>' + (btn || '') + '</div>';
  }
  function peekHTML() {
    var c = counts(), n = state.highlight ? results().length : 0;
    var summary = state.highlight ? n + ' highlighted · others dimmed'
      : c.total ? c.total + ' in your Visit List · ' + c.done + ' visited' : EX.length + ' exhibitors · tap a booth or search';
    var q = state.query.trim();
    return '<div class="sheet-pad">' +
      '<div class="search-field' + (state.highlight ? ' filled' : '') + '"><button class="open" data-act="open-search">' + icon('search', 20) +
      '<span class="placeholder' + (state.highlight && q ? '' : ' c-secondary') + '">' + esc(state.highlight && q ? q : state.highlight ? state.category : 'Search exhibitor or booth code') + '</span></button>' +
      (state.highlight ? '<button class="clear-btn" data-act="clear-search" aria-label="Clear search">' + icon('close', 14) + '</button>' : '') + '</div>' +
      // Category chips filter the map in place: other booths dim, the zoom stays where it is
      '<div class="chips" role="group" aria-label="Show category on the map">' + CATS.map(function (c) {
        return '<button class="chip" data-act="map-cat" data-cat="' + esc(c) + '" aria-pressed="' + (state.category === c) + '">' + esc(c) + '</button>';
      }).join('') + '</div>' +
      '<div class="sheet-row"><span class="t-caption c-secondary">' + esc(summary) + '</span>' +
      '<button class="btn btn-ghost btn-sm" data-act="browse">' + (state.highlight ? 'List results' : 'Browse list') + icon('chevronRight', 18) + '</button></div></div>';
  }
  function cardHTML() {
    var code = state.selected.code, ex = state.selected.slug ? [bySlug[state.selected.slug]] : (byCode[code] || []);
    var close = '<button class="icon-btn subtle" data-act="close-card" aria-label="Close">' + icon('close', 20) + '</button>';
    if (ex.length === 1) {
      var e = ex[0];
      return '<div class="card"><div class="card-head">' + pillHTML(e.booth, e.zone) + '<span class="t-caption c-secondary truncate">' + esc(locationText(code)) + '</span>' + close + '</div>' +
        '<h2 class="t-heading">' + esc(e.name) + '</h2><p class="t-label c-accent">' + esc(e.category) + '</p>' +
        (e.summary ? '<p class="t-body-sm c-secondary clamp-2">' + esc(e.summary) + '</p>' : '') +
        '<div class="card-actions">' + addBtnHTML(e) + '<button class="btn btn-ghost" data-act="detail" data-slug="' + e.slug + '">Details' + icon('chevronRight', 20) + '</button></div></div>';
    }
    if (ex.length > 1) {
      return '<div class="card"><div class="card-head">' + pillHTML(code, zoneOf(code)) + '<span class="t-caption c-secondary truncate">' + ex.length + ' exhibitors share this booth</span>' + close + '</div>' +
        '<div class="card-list">' + ex.map(function (e) { return exRowHTML(e, 'detail'); }).join('') + '</div></div>';
    }
    return '<div class="card"><div class="card-head">' + pillHTML(code, zoneOf(code)) + '<span class="t-caption c-secondary truncate">' + esc(locationText(code)) + '</span>' + close + '</div>' +
      '<div class="card-empty"><p class="t-title">No exhibitor listed</p><p class="t-body-sm c-secondary">This booth isn\'t linked to an exhibitor on jakartacoffeeweek.com yet.</p></div></div>';
  }
  function fullHTML() {
    return '<div class="sheet-controls">' +
      '<label class="search-field' + (state.query ? ' filled' : '') + '" id="q-wrap">' + icon('search', 20) +
      '<input id="q" type="search" placeholder="Search exhibitor or booth code" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Search exhibitor or booth code" value="' + esc(state.query) + '">' +
      '<button class="clear-btn" data-act="clear-query" aria-label="Clear search"' + (state.query ? '' : ' hidden') + '>' + icon('close', 14) + '</button></label>' +
      '<div class="chips" role="group" aria-label="Category">' + CATS.map(function (c) { return '<button class="chip" data-act="cat" data-cat="' + esc(c) + '" aria-pressed="' + (state.category === c) + '">' + esc(c) + '</button>'; }).join('') + '</div>' +
      '<p class="t-caption c-secondary" id="count"></p></div>' +
      '<div class="sheet-scroll" id="results"></div>' +
      '<button class="btn btn-primary btn-float show-map" data-act="show-results" id="show-map" hidden>' + icon('map', 20) + '<span></span></button>';
  }
  function updateResults() {
    var box = $('#results'); if (!box) return;
    var res = results(), q = state.query.trim(), list;
    $('#count').textContent = filtering()
      ? plural(res.length, 'result') + (q ? ' for “' + q + '”' : '') + (state.category !== 'All' ? ' in ' + state.category : '')
      : EX.length + ' exhibitors · A–Z';
    var btn = $('#show-map');
    btn.hidden = !(filtering() && res.length);
    btn.querySelector('span').textContent = 'Show ' + res.length + ' on map';
    $('#q-wrap').classList.toggle('filled', !!state.query);
    $('#q-wrap .clear-btn').hidden = !state.query;
    if (!res.length) {
      box.innerHTML = emptyHTML('searchOff', 'No exhibitors found', q ? 'Nothing matches “' + q + '”. Try another name, or a booth code like C48.' : 'No exhibitors in this category.');
      return;
    }
    var foot = '<p class="footnote t-caption c-secondary">Unofficial guide · exhibitor info from jakartacoffeeweek.com (updated ' + esc(D.updated) + ')</p>';
    if (q) { list = res.map(function (e) { return exRowHTML(e, null, true); }).join(''); box.innerHTML = list + '<div style="height:72px"></div>' + foot; return; }
    var groups = {}, order = [];
    res.forEach(function (e) { var ch = e.key.charAt(0).toUpperCase(); var L = /[A-Z]/.test(ch) ? ch : '#'; if (!groups[L]) { groups[L] = []; order.push(L); } groups[L].push(e); });
    order.sort(function (a, b) { return a === '#' ? -1 : b === '#' ? 1 : a < b ? -1 : 1; });
    box.innerHTML = order.map(function (L) {
      return '<div class="list-header t-label"><span>' + L + '</span><span class="t-caption">' + groups[L].length + '</span></div>' +
        groups[L].map(function (e) { return exRowHTML(e, null, true); }).join('');
    }).join('') + (filtering() ? '<div style="height:72px"></div>' : '') + foot;
  }
  function renderSheet() {
    sheet.dataset.mode = state.sheet;
    if (state.sheet === 'card' && state.selected) sheetBody.innerHTML = cardHTML();
    else if (state.sheet === 'full') { sheetBody.innerHTML = fullHTML(); updateResults(); }
    else sheetBody.innerHTML = peekHTML();
    backdrop.classList.toggle('on', state.sheet === 'full');
    positionControls();
  }
  function positionControls() {
    controls.style.bottom = (sheet.offsetHeight + 16) + 'px';
    controls.style.opacity = state.sheet === 'full' ? '0' : '1';
    controls.style.pointerEvents = state.sheet === 'full' ? 'none' : '';
  }
  function setSheet(mode, focus) {
    var before = sheet.getBoundingClientRect().top;
    state.sheet = mode; renderSheet();
    var after = sheet.getBoundingClientRect().top, dy = before - after;
    if (Math.abs(dy) > 1) {
      sheet.classList.remove('animating'); sheet.style.transform = 'translateY(' + dy + 'px)';
      void sheet.offsetHeight; sheet.classList.add('animating'); sheet.style.transform = '';
      setTimeout(function () { sheet.classList.remove('animating'); }, 340);
    }
    if (mode === 'full' && focus) { var q = $('#q'); if (q) q.focus({ preventScroll: true }); }
  }
  function selectBooth(code, slug) {
    state.selected = { code: code, slug: slug || null };
    state.tab === 'map' || switchTab('map');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    setSheet('card'); applyBoothStates();
    var codes = highlightCodes(), bb = boundsOf(codes);
    var s = clamp(Math.max(view.s, 0.95), minS, 1.6);
    if (bb) requestAnimationFrame(function () { animateTo(targetFor(bb.x + bb.w / 2, bb.y + bb.h / 2, s)); });
  }
  function clearSelection() { state.selected = null; setSheet('peek'); applyBoothStates(); }

  // Sheet drag
  var drag = null;
  grab.addEventListener('pointerdown', function (e) { drag = { y0: e.clientY, dy: 0 }; grab.setPointerCapture(e.pointerId); sheet.classList.remove('animating'); });
  grab.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var dy = e.clientY - drag.y0;
    if (state.sheet === 'full') dy = Math.max(0, dy);
    drag.dy = dy; sheet.style.transform = 'translateY(' + dy + 'px)';
  });
  function endDrag() {
    if (!drag) return;
    var dy = drag.dy; drag = null; sheet.style.transform = '';
    if (Math.abs(dy) < 6) setSheet(state.sheet === 'full' ? (state.selected ? 'card' : 'peek') : 'full');
    else if (state.sheet === 'full' && dy > 80) setSheet(state.selected ? 'card' : 'peek');
    else if (state.sheet !== 'full' && dy < -50) setSheet('full', false);
    else if (state.sheet === 'card' && dy > 60) clearSelection();
    else { sheet.classList.add('animating'); setTimeout(function () { sheet.classList.remove('animating'); }, 340); }
  }
  grab.addEventListener('pointerup', endDrag);
  grab.addEventListener('pointercancel', endDrag);

  sheetBody.addEventListener('input', function (e) {
    if (e.target.id !== 'q') return;
    state.query = e.target.value; state.highlight = false; updateResults();
    var box = $('#results'); if (box) box.scrollTop = 0;
  });
  sheetBody.addEventListener('keydown', function (e) { if (e.target.id === 'q' && e.key === 'Enter') e.target.blur(); });

  // ---------- Visit List ----------
  var listEl = $('#visit-list');
  function visitRowHTML(e) {
    var done = isVisited(e.slug);
    return '<div class="visit-row' + (done ? ' done' : '') + '" data-slug="' + e.slug + '">' +
      '<button class="remove" data-act="remove" data-slug="' + e.slug + '" tabindex="-1">' + icon('trash', 20) + '<span class="t-tab">Remove</span></button>' +
      '<div class="content">' +
      '<button class="check" data-act="toggle-visited" data-slug="' + e.slug + '" aria-pressed="' + done + '" aria-label="' + (done ? 'Mark as not visited: ' : 'Mark as visited: ') + esc(e.name) + '">' + (done ? icon('check', 16) : '') + '</button>' +
      '<button class="body" data-act="detail" data-slug="' + e.slug + '"><span class="txt"><span class="t-title truncate name">' + esc(e.name) + '</span>' +
      '<span class="t-caption c-secondary truncate">' + esc(e.category + ' · ' + (toBuy(e.slug) ? toBuy(e.slug) + ' to buy' : areaOf(e.codes[0]))) + '</span></span>' + pillHTML(e.booth, e.zone) + '</button>' +
      '</div></div>';
  }
  function renderVisitList() {
    var items = visitItems(), c = counts();
    if (!items.length) {
      listEl.innerHTML = emptyHTML('bookmark', 'Your Visit List is empty', 'Tap a booth on the map or an exhibitor in the list, then choose Add to Visit List.',
        '<button class="btn btn-secondary" data-act="go-map">' + icon('map', 20) + 'Browse the map</button>');
      return;
    }
    var sorter = state.sort === 'name' ? cmpName : function (a, b) { return cmpCode(a.codes[0], b.codes[0]) || cmpName(a, b); };
    var todo = items.filter(function (e) { return !isVisited(e.slug); }).sort(sorter);
    var done = items.filter(function (e) { return isVisited(e.slug); }).sort(sorter);
    var pct = Math.round(c.done / c.total * 100);
    var html = '<div class="list-controls"><div class="progress"><div class="progress-row"><span class="t-title">' + c.done + ' of ' + c.total + ' visited</span>' +
      '<span class="t-caption c-secondary">' + (c.todo ? c.todo + ' to go' : 'All done ☕') + '</span></div><div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="' + c.total + '" aria-valuenow="' + c.done + '"><i style="width:' + pct + '%"></i></div></div>' +
      '<div class="sheet-row"><span class="t-caption c-secondary">Sort by</span><div class="segmented" role="group" aria-label="Sort">' +
      '<button data-act="sort" data-sort="code" aria-pressed="' + (state.sort === 'code') + '">Booth code</button><button data-act="sort" data-sort="name" aria-pressed="' + (state.sort === 'name') + '">Name</button></div></div></div>';
    if (todo.length) html += '<div class="list-header t-label"><span>To visit</span><span class="t-caption">' + todo.length + '</span></div>' + todo.map(visitRowHTML).join('');
    if (done.length) html += '<div class="list-header t-label"><span>Visited</span><span class="t-caption">' + done.length + '</span></div>' + done.map(visitRowHTML).join('');
    html += '<p class="footnote t-caption c-secondary">Tap the circle when you\'ve visited · swipe left to remove</p>';
    listEl.innerHTML = html;
  }
  // Swipe-to-remove
  var swipe = null, openRow = null, suppressClick = false;
  function setRowX(content, x, animate) { content.classList.toggle('dragging', !animate); content.style.transform = x ? 'translateX(' + x + 'px)' : ''; }
  function closeOpenRow() { if (openRow) { setRowX(openRow, 0, true); openRow = null; } }
  listEl.addEventListener('pointerdown', function (e) {
    var content = e.target.closest('.visit-row .content'); if (!content) { closeOpenRow(); return; }
    if (openRow && openRow !== content) closeOpenRow();
    var cur = content === openRow ? -96 : 0;
    swipe = { content: content, x0: e.clientX, y0: e.clientY, base: cur, x: cur, active: false, id: e.pointerId };
  });
  listEl.addEventListener('pointermove', function (e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    var dx = e.clientX - swipe.x0, dy = e.clientY - swipe.y0;
    if (!swipe.active) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { swipe = null; return; }
      if (Math.abs(dx) < 8) return;
      swipe.active = true; swipe.content.setPointerCapture(e.pointerId);
    }
    swipe.x = Math.min(0, swipe.base + dx);
    setRowX(swipe.content, swipe.x, false);
  });
  function endSwipe() {
    if (!swipe) return;
    var s = swipe; swipe = null;
    if (!s.active) return;
    suppressClick = true; setTimeout(function () { suppressClick = false; }, 250);
    var row = s.content.parentNode;
    if (s.x < -row.offsetWidth * 0.55) { removeFromList(row.dataset.slug, row); return; }
    if (s.x < -48) { setRowX(s.content, -96, true); openRow = s.content; } else { setRowX(s.content, 0, true); if (openRow === s.content) openRow = null; }
  }
  listEl.addEventListener('pointerup', endSwipe);
  listEl.addEventListener('pointercancel', endSwipe);

  // Swipe left on an exhibitor row (browse / search list) to save it, or to remove it once saved.
  // A full swipe acts on release: no button to tap, and the toast offers Undo.
  var exSwipe = null, SWIPE_COMMIT = 96;
  sheetBody.addEventListener('pointerdown', function (e) {
    if (exSwipe && exSwipe.active) { setRowX(exSwipe.row, 0, true); exSwipe.wrap.classList.remove('swiping', 'armed'); }   // a second finger cancels the first swipe
    exSwipe = null;
    var row = e.target.closest('.ex-swipe .ex-row'); if (!row || e.button) return;
    exSwipe = { row: row, wrap: row.parentNode, x0: e.clientX, y0: e.clientY, x: 0, active: false, id: e.pointerId };
  });
  sheetBody.addEventListener('pointermove', function (e) {
    var s = exSwipe; if (!s || e.pointerId !== s.id) return;
    var dx = e.clientX - s.x0, dy = e.clientY - s.y0;
    if (!s.active) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { exSwipe = null; return; }
      if (dx > -8) return;   // left swipes only
      s.active = true; s.wrap.classList.add('swiping');
      try { s.row.setPointerCapture(e.pointerId); } catch (err) {}
    }
    s.x = Math.min(0, dx);
    setRowX(s.row, s.x, false);
    s.wrap.classList.toggle('armed', s.x < -SWIPE_COMMIT);
  });
  function endExSwipe(e) {
    var s = exSwipe; if (!s || e.pointerId !== s.id) return;
    exSwipe = null; if (!s.active) return;
    suppressClick = true; setTimeout(function () { suppressClick = false; }, 250);
    var commit = s.x < -SWIPE_COMMIT;
    setRowX(s.row, 0, true);
    setTimeout(function () {
      s.wrap.classList.remove('swiping', 'armed');
      if (commit) swipeToggle(s.wrap.dataset.slug);
    }, 250);
  }
  sheetBody.addEventListener('pointerup', endExSwipe);
  sheetBody.addEventListener('pointercancel', endExSwipe);
  function swipeToggle(slug) {
    if (!bySlug[slug]) return;
    if (inList(slug)) { removeFromList(slug); return; }
    addToList(slug, true);
    toast('Added to your Visit List', 'Undo', function () { delete state.visit[slug]; refreshAll(); });
  }

  // ---------- Visit List actions ----------
  function refreshAll() {
    persist(); renderTabBadge(); applyBoothStates();
    if (state.tab === 'list') renderVisitList();
    if (state.tab === 'map' && state.sheet !== 'full') renderSheet();
    if (state.sheet === 'full') updateResults();
    if (state.detail) refreshDetailActions();
  }
  function addToList(slug, silent) {
    state.visit[slug] = { t: Date.now(), v: false }; refreshAll();
    if (!silent) toast('Added to your Visit List', 'View list', function () { closeDetail(); switchTab('list'); });
  }
  function removeFromList(slug, rowEl) {
    var prev = state.visit[slug]; if (!prev) return;
    var finish = function () {
      delete state.visit[slug]; openRow = null; refreshAll();
      toast('Removed ' + bySlug[slug].name, 'Undo', function () { state.visit[slug] = prev; refreshAll(); });
    };
    if (rowEl) { rowEl.classList.add('removing'); setTimeout(finish, 240); } else finish();
  }
  function toggleVisited(slug) { if (!state.visit[slug]) return; state.visit[slug].v = !state.visit[slug].v; refreshAll(); }
  function renderTabBadge() { var c = counts(), b = $('#tab-badge'); b.hidden = !c.todo; b.textContent = c.todo; }

  // ---------- Detail ----------
  function detailHTML(e) {
    var code = e.codes[0];
    var links = '';
    if (e.instagram) links += '<a class="link-row" href="' + esc(e.instagram) + '" target="_blank" rel="noopener">' + icon('instagram', 20) + '<span class="t-body truncate">' + esc(e.igHandle || 'Instagram') + '</span>' + icon('chevronRight', 20, 'c-secondary') + '</a>';
    if (e.website) links += '<a class="link-row" href="' + esc(e.website) + '" target="_blank" rel="noopener">' + icon('globe', 20) + '<span class="t-body truncate">' + esc(e.webLabel || e.website) + '</span>' + icon('chevronRight', 20, 'c-secondary') + '</a>';
    var banner = e.photo ? '<div class="detail-banner" aria-hidden="true"><img src="' + esc(e.photo) + '" alt="" decoding="async" onerror="this.parentNode.parentNode.classList.remove(\'has-banner\');this.parentNode.remove()"></div>' : '';
    return '<div class="detail-hero' + (banner ? ' has-banner' : '') + '">' + banner + '<div class="nav"><button class="icon-btn surface" data-act="back" aria-label="Back">' + icon('arrowLeft', 22) + '</button></div>' +
      avatarHTML(e, true) + '<h1 class="t-display">' + esc(e.name) + '</h1><p class="t-label c-accent">' + esc(e.category) + '</p>' +
      '<div class="loc-row">' + pillHTML(e.booth, e.zone) + '<span class="t-caption c-secondary">' + esc(locationText(code)) + '</span></div></div>' +
      '<div class="detail-actions" id="detail-actions"></div>' +
      '<section class="detail-section wish" aria-labelledby="wish-title"><div class="wish-head"><h2 class="t-label c-secondary" id="wish-title">Wishlist</h2><span class="t-caption c-secondary" id="wish-count"></span></div>' +
      '<div id="wish-body"></div>' +
      '<form class="wish-add" id="wish-form" autocomplete="off"><label class="search-field"><input id="wish-input" type="text" maxlength="80" enterkeyhint="done" placeholder="Add an item, e.g. beans 250g" aria-label="Add an item to buy from ' + esc(e.name) + '"></label>' +
      '<button type="submit" class="wish-add-btn" aria-label="Add item">' + icon('plus', 22) + '</button></form></section>' +
      (e.summary ? '<div class="detail-section"><p class="t-label c-secondary">About</p><p class="t-body">' + esc(e.summary) + '</p></div>' : '') +
      (links ? '<div class="detail-section" style="padding-left:0;padding-right:0"><p class="t-label c-secondary" style="padding:0 16px 8px">Links</p><div>' + links + '</div></div>' : '') +
      '<p class="footnote t-caption c-secondary">Unofficial guide · info from jakartacoffeeweek.com</p>';
  }
  function refreshDetailActions() {
    var e = bySlug[state.detail], box = $('#detail-actions'); if (!e || !box) return;
    box.innerHTML = addBtnHTML(e) + (onMap(e) ? '<button class="btn btn-secondary" data-act="show-on-map" data-slug="' + e.slug + '">' + icon('mapPin', 20) + 'Map</button>' : '');
  }
  // ---------- Wishlist (things to buy from one exhibitor) ----------
  function renderWish() {
    var slug = state.detail, body = $('#wish-body'), count = $('#wish-count'); if (!slug || !body) return;
    var items = wishOf(slug), done = items.length - toBuy(slug);
    count.textContent = items.length ? done + ' of ' + items.length + ' bought' : '';
    body.innerHTML = !items.length
      ? '<p class="t-body-sm c-secondary">Note what you want to buy here, so you remember it at the booth.</p>'
      : '<ul class="wish-list">' + items.map(function (it) {
        return '<li class="wish-item' + (it.done ? ' done' : '') + '" data-id="' + esc(it.id) + '">' +
          '<button class="check" data-act="wish-toggle" data-id="' + esc(it.id) + '" aria-pressed="' + !!it.done + '" aria-label="' + (it.done ? 'Mark as not bought: ' : 'Mark as bought: ') + esc(it.text) + '">' + (it.done ? icon('check', 16) : '') + '</button>' +
          '<span class="t-body label">' + esc(it.text) + '</span>' +
          '<button class="rm" data-act="wish-remove" data-id="' + esc(it.id) + '" aria-label="Remove ' + esc(it.text) + '">' + icon('close', 18) + '</button></li>';
      }).join('') + '</ul>';
  }
  function wishChanged() { persist(); renderWish(); if (state.tab === 'list') renderVisitList(); }
  function addWish(text) {
    var slug = state.detail; text = text.replace(/\s+/g, ' ').trim(); if (!slug || !text) return false;
    (state.wish[slug] = wishOf(slug).slice()).push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: text, done: false });
    wishChanged(); return true;
  }
  function toggleWish(id) {
    var it = wishOf(state.detail).filter(function (x) { return x.id === id; })[0]; if (!it) return;
    it.done = !it.done; wishChanged();
  }
  function removeWish(id) {
    var slug = state.detail, list = wishOf(slug), i = -1;
    list.forEach(function (x, k) { if (x.id === id) i = k; }); if (i < 0) return;
    var it = list[i], li = $('.wish-item[data-id="' + id + '"]');
    var finish = function () {
      var cur = wishOf(slug).filter(function (x) { return x.id !== id; });
      if (cur.length) state.wish[slug] = cur; else delete state.wish[slug];
      wishChanged();
      toast('Removed “' + it.text + '”', 'Undo', function () {
        var l = wishOf(slug).slice(); l.splice(Math.min(i, l.length), 0, it); state.wish[slug] = l; wishChanged();
      });
    };
    if (li) { li.classList.add('removing'); setTimeout(finish, 180); } else finish();
  }
  detail.addEventListener('submit', function (e) {
    if (e.target.id !== 'wish-form') return;
    e.preventDefault();
    var input = $('#wish-input');
    if (addWish(input.value)) input.value = '';
    input.focus();   // keep the keyboard up for the next item
  });

  function openDetail(slug) {
    var e = bySlug[slug]; if (!e) return;
    var wasOpen = !!state.detail;
    state.detail = slug; detail.innerHTML = detailHTML(e); refreshDetailActions(); renderWish();
    detail.hidden = false; detail.scrollTop = 0;
    requestAnimationFrame(function () { detail.classList.add('open'); });
    if (!wasOpen) history.pushState({ jcwDetail: slug }, '');
  }
  function closeDetail(fromPop) {
    if (!state.detail) return;
    state.detail = null; detail.classList.remove('open');
    setTimeout(function () { if (!state.detail) { detail.hidden = true; detail.innerHTML = ''; } }, 320);
    if (!fromPop && history.state && history.state.jcwDetail) history.back();
  }
  window.addEventListener('popstate', function () { if (state.detail) closeDetail(true); });

  // ---------- Tabs ----------
  function switchTab(tab) {
    if (state.detail) closeDetail();
    state.tab = tab;
    $('#map-screen').hidden = tab !== 'map';
    $('#list-screen').hidden = tab !== 'list';
    document.querySelectorAll('.tab').forEach(function (t) { if (t.dataset.tab === tab) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
    if (tab === 'list') { closeOpenRow(); renderVisitList(); }
    else { renderSheet(); updateLimits(); schedule(); }
  }

  // ---------- Toast ----------
  var toastTimer = 0;
  function hideToast() { toastEl.classList.remove('show'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.hidden = true; }, 260); }
  function toast(msg, label, action, ms) {
    clearTimeout(toastTimer);
    toastEl.innerHTML = '<span class="ok">' + icon('check', 16) + '</span><span class="msg">' + esc(msg) + '</span>' + (label ? '<button type="button">' + esc(label) + '</button>' : '');
    toastEl.hidden = false; void toastEl.offsetHeight; toastEl.classList.add('show');
    var b = toastEl.querySelector('button'); if (b) b.onclick = function () { hideToast(); action(); };
    toastTimer = setTimeout(hideToast, ms || 4000);
  }

  // ---------- Click actions ----------
  app.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]'); if (!t || suppressClick) return;
    var slug = t.dataset.slug, ex = slug && bySlug[slug];
    switch (t.dataset.act) {
      case 'open-search': case 'browse': setSheet('full', t.dataset.act === 'open-search'); break;
      case 'backdrop': setSheet(state.selected ? 'card' : 'peek'); break;
      case 'clear-search': state.query = ''; state.category = 'All'; state.highlight = false; renderSheet(); applyBoothStates(); break;
      case 'clear-query': state.query = ''; var q = $('#q'); q.value = ''; q.focus(); updateResults(); break;
      case 'cat': state.category = t.dataset.cat; state.highlight = false;
        document.querySelectorAll('.chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.cat === state.category)); });
        updateResults(); $('#results').scrollTop = 0; break;
      case 'map-cat':
        state.category = t.dataset.cat; state.selected = null;
        state.highlight = state.category !== 'All' || !!state.query.trim();
        renderSheet(); applyBoothStates(); break;
      case 'show-results':
        state.highlight = true; state.selected = null; if (document.activeElement) document.activeElement.blur();
        setSheet('peek'); applyBoothStates();
        var codes = []; results().forEach(function (r) { codes = codes.concat(r.codes); }); fitTo(codes, 1.1); break;
      case 'locate': if (ex) selectBooth(ex.codes[0], ex.slug); break;
      case 'close-card': clearSelection(); break;
      case 'detail': if (ex) openDetail(slug); break;
      case 'toggle-list': if (ex) { if (inList(slug)) removeFromList(slug); else addToList(slug); } break;
      case 'show-on-map': if (ex && onMap(ex)) { closeDetail(); switchTab('map'); selectBooth(ex.codes[0], ex.slug); } break;
      case 'back': closeDetail(); break;
      case 'go-map': switchTab('map'); break;
      case 'toggle-visited': toggleVisited(slug); break;
      case 'wish-toggle': toggleWish(t.dataset.id); break;
      case 'wish-remove': removeWish(t.dataset.id); break;
      case 'remove': removeFromList(slug, t.closest('.visit-row')); break;
      case 'sort': state.sort = t.dataset.sort; persist(); renderVisitList(); break;
    }
  });
  document.querySelectorAll('.tab').forEach(function (t) { t.addEventListener('click', function () { switchTab(t.dataset.tab); }); });
  $('#zoom-in').addEventListener('click', function () { zoomCenter(1.5); });
  $('#zoom-out').addEventListener('click', function () { zoomCenter(1 / 1.5); });
  $('#zoom-fit').addEventListener('click', fitAll);
  $('#legend-toggle').addEventListener('click', function () { state.legend = !state.legend; persist(); updateOverlays(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (state.detail) closeDetail();
    else if (state.sheet === 'full') setSheet(state.selected ? 'card' : 'peek');
    else if (state.selected) clearSelection();
  });
  window.addEventListener('resize', function () { updateLimits(); clampView(); schedule(); positionControls(); });

  // ---------- Start ----------
  renderSheet(); renderTabBadge(); applyBoothStates(); updateLimits();
  var stage = FP.features.filter(function (f) { return f.name === 'Main Stage'; })[0];
  var startS = clamp(vpRect().width / 420, 0.8, 1.2);
  view = targetFor(stage.x + stage.w / 2, stage.y + stage.h / 2 - 40, startS); applyView();

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* offline cache unavailable */ }); });
    // A newer version took over while this page was open (not on a first visit): offer a refresh.
    // Saved lists live in localStorage, which a refresh or an update never touches.
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) { hadController = true; return; }
      toast('New version ready', 'Refresh', function () { location.reload(); }, 15000);
    });
  }
  window.JCW_APP = { state: state, results: results, selectBooth: selectBooth, openDetail: openDetail }; // for debugging
})();
