/*
 * Jakarta Coffee Week 2026 · ICE BSD Hall 9–10 floor plan.
 * Redrawn from the official plan (cms.jakartacoffeeweek.com/uploads/LEGEND_804dc767bc.png).
 * Geometry is authored in the source image's pixel grid ("natural" px) and converted to
 * map units at 0.3× — the same grid as the Figma "Floor Plan" component.
 */
(function () {
  'use strict';
  var S = 0.3, OX = 650, OY = 1250;
  var W = Math.round((4500 - OX) * S), H = Math.round((4650 - OY) * S);
  function mx(X) { return +((X - OX) * S).toFixed(2); }
  function my(Y) { return +((Y - OY) * S).toFixed(2); }
  function ms(v) { return +(v * S).toFixed(2); }

  // ---------- Booths ----------
  var booths = [];
  function add(code, zone, X, Y, w, h, rot, label) {
    var b = { code: code, zone: zone, x: mx(X), y: my(Y), w: ms(w), h: ms(h), rot: rot || 0, label: label || code };
    b.cx = +(b.x + b.w / 2).toFixed(2); b.cy = +(b.y + b.h / 2).toFixed(2);
    booths.push(b);
  }
  function rng(a, b) { var r = [], i; if (a <= b) for (i = a; i <= b; i++) r.push(i); else for (i = a; i >= b; i--) r.push(i); return r; }
  function cblock(x, y, L, R) {
    var c = 104;
    L.forEach(function (n, i) { add('C' + n, 'C', x, y + i * c, c, c); });
    R.forEach(function (n, i) { add('C' + n, 'C', x + c, y + i * c, c, c); });
  }
  // North half of the hall
  cblock(1018, 1956, [67, 66, 65], [68, 69, 70]); add('B12', 'B', 1018, 2272, 208, 102);
  add('B25', 'B', 1364, 1638, 210, 104); cblock(1364, 1744, rng(75, 71), rng(76, 80)); add('B13', 'B', 1364, 2266, 210, 104);
  add('B24', 'B', 1710, 1638, 208, 104); cblock(1710, 1742, rng(86, 81), rng(87, 91));
  add('B23', 'B', 2054, 1636, 210, 106); cblock(2054, 1742, rng(96, 92), rng(97, 101)); add('B14', 'B', 2054, 2264, 210, 102);
  add('B22', 'B', 2400, 1636, 210, 106); cblock(2400, 1742, rng(106, 102), rng(107, 111)); add('B15A', 'B', 2400, 2262, 105, 104); add('B15B', 'B', 2505, 2262, 105, 104);
  add('B21', 'B', 2746, 1636, 210, 106); cblock(2746, 1742, rng(116, 112), rng(117, 121)); add('B16', 'B', 2746, 2262, 210, 104);
  add('B20', 'B', 3094, 1746, 210, 106); cblock(3094, 1852, rng(125, 122), rng(126, 129)); add('B17', 'B', 3094, 2272, 210, 102);
  add('B19', 'B', 3442, 1746, 210, 106); cblock(3442, 1852, rng(133, 130), rng(134, 137)); add('B18', 'B', 3442, 2272, 210, 104);
  rng(152, 138).forEach(function (n, i) { add('C' + n, 'C', 1204 + i * 104, 1398, 104, 104); });
  add('A57', 'A', 2804, 1432, 72, 72);
  // Middle band
  add('Sponsor 10', 'Sponsor', 1010, 2510, 210, 206, 0, 'TOFFIN'); add('B11', 'B', 1220, 2508, 104, 208);
  add('Sponsor 9', 'Sponsor', 1454, 2508, 206, 208, 0, 'ARCHERS'); add('Sponsor 8', 'Sponsor', 1662, 2508, 208, 208, 0, 'ORGANA');
  add('Sponsor 2', 'Sponsor', 3236, 2510, 206, 206, 0, 'SKA'); add('Sponsor 1', 'Sponsor', 3444, 2510, 206, 206, 0, 'ELLENKA');
  // South half of the hall
  add('B9', 'B', 1020, 2852, 206, 104); cblock(1020, 2956, rng(64, 60), rng(55, 59)); add('B8', 'B', 1020, 3478, 206, 102);
  add('B10', 'B', 1364, 2852, 208, 104); cblock(1364, 2958, rng(54, 50), rng(45, 49)); add('B7', 'B', 1364, 3476, 208, 104);
  add('Sponsor 6', 'Sponsor', 1710, 2852, 208, 208, 0, 'BREWXPRESS'); cblock(1710, 3060, rng(44, 40), rng(35, 39)); add('B6', 'B', 1710, 3580, 208, 104);
  add('B5', 'B', 2056, 3084, 208, 102); cblock(2056, 3186, [34, 33, 32], [29, 30, 31]);
  add('B4', 'B', 2402, 3084, 208, 104); cblock(2402, 3188, [28, 27, 26], [23, 24, 25]);
  add('B3', 'B', 2748, 2874, 210, 104); add('C20', 'C', 2750, 2980, 104, 104); add('C19', 'C', 2854, 2980, 104, 104); add('C153', 'C', 2750, 3084, 104, 104); add('C18', 'C', 2854, 3084, 104, 104);
  add('Sponsor 3', 'Sponsor', 3094, 2846, 212, 210, 0, 'MAHARAJA'); cblock(3096, 3058, [14, 15, 16], [13, 12, 11]);
  add('B2', 'B', 3440, 2848, 210, 106); cblock(3440, 2954, rng(6, 10), rng(5, 1)); add('B1', 'B', 3440, 3476, 210, 102);
  // Perimeter A booths
  var i;
  for (i = 0; i < 20; i++) { add('A' + (21 + i), 'A', 778, 1764 + i * 89.5, 58, 89.5); add('A' + (20 - i), 'A', 3814, 1760 + i * 89.7, 60, 89.7); }
  for (i = 0; i < 15; i++) add('A' + (41 + i), 'A', 1374 + i * 89.33, 3862, 89.33, 58);
  add('A56', 'A', 2836, 3862, 88, 58);
  add('Sponsor 7', 'Sponsor', 780, 3744, 480, 168, 0, 'DELIFRU');
  // Outdoor east (food)
  [[2354, 25], [2682, 20], [3010, 15], [3336, 10], [3662, 5]].forEach(function (s) { for (var k = 0; k < 5; k++) add('F' + (s[1] - k), 'F', 3984, s[0] + k * 59.8, 60, 59.8); });
  for (i = 0; i < 5; i++) { var fx = 4045 + (4290 - 4045) * i / 4, fy = 2338 + (2256 - 2338) * i / 4 + 13; add('F' + (26 + i), 'F', fx - 27, fy - 20, 54, 40, 18.5); }
  // Outdoor south
  [['Z1', 1674], ['Z2', 1734], ['Z3', 1878], ['Z4', 1938], ['Z5', 1998]].forEach(function (z) { add(z[0], 'Z', z[1], 4190, 58, 58); });
  var ZC = [['Z8', 1363, 4539], ['Z9', 1425, 4539], ['Z10', 1493, 4549], ['Z11', 1558, 4549], ['Z12', 1622, 4549], ['Z13', 1687, 4541], ['Z14', 1746, 4527], ['Z15', 1810, 4509], ['Z16', 1873, 4485], ['Z17', 1929, 4459], ['Z18', 1992, 4433], ['Z19', 2056, 4412], ['Z20', 2116, 4397], ['Z7', 2182, 4382], ['Z6', 2255, 4373]];
  ZC.forEach(function (z, k) {
    var p = ZC[Math.max(0, k - 1)], n = ZC[Math.min(ZC.length - 1, k + 1)];
    var rot = Math.atan2(-(n[2] - p[2]), n[1] - p[1]) * 180 / Math.PI;
    add(z[0], 'Z', z[1] - 29, z[2] - 29, 58, 58, +rot.toFixed(1));
  });
  add('A58', 'A', 2326, 4324, 72, 72);
  add('Sponsor 12', 'Sponsor', 2443, 4329, 72, 72, -8, 'S12');
  add('O1', 'O', 2592, 4370, 200, 110, -15);
  add('O2', 'O', 3027, 4471, 201, 102);
  add('Sponsor 13', 'Sponsor', 4185, 3100, 80, 56, 0, 'S13');

  // ---------- Pasar Kopi stalls (no exhibitor link) ----------
  var stalls = [];
  function stall(code, X, Y, w, h) { stalls.push({ code: code, x: mx(X), y: my(Y), w: ms(w), h: ms(h) }); }
  rng(16, 8).forEach(function (n, k) { stall('P' + (n < 10 ? '0' : '') + n, 2988 + k * 55.1, 1320, 55.1, 60); });
  [17, 18, 19].forEach(function (n, k) { stall('P' + n, 2926, 1380 + k * 45.3, 60, 45.3); });
  rng(5, 1).forEach(function (n, k) { stall('P0' + n, 3484, 1382 + k * 45.2, 60, 45.2); });

  // ---------- Landmarks ----------
  var features = [
    ['Main Stage', 'MAIN STAGE', 'dark', 1950, 2470, 640, 460, true],
    ['Nordic Roasting Challenge', 'NORDIC ROASTING CHALLENGE', 'green', 780, 1374, 364, 168, true],
    ['Iron Tongue', 'IRON TONGUE', 'navy', 3591, 1347, 281, 164, true],
    ['Pasar Kopi', 'PASAR KOPI · SAKA DALA', 'green', 3117, 1473, 238, 117, true],
    ['Thailand Coffee Fest', 'THAILAND COFFEE FEST', 'orange', 2686, 2514, 416, 206, true],
    ['Tarung Tiga', 'TARUNG TIGA', 'orange', 3552, 3734, 296, 168, true],
    ['Jacoweek Merch', 'JACOWEEK MERCH', 'purple', 2748, 3188, 210, 230, true],
    ['Sponsor wall', 'MANDIRI · VISA', 'navy', 2748, 3418, 210, 232, false],
    ['Sudi Jaya display', 'SUDI JAYA', 'yellow', 1016, 1746, 210, 210, false],
    ['Roemah Koffie display', 'ROEMAH KOFFIE', 'yellow', 2056, 3500, 208, 208, false],
    ['Roemah Koffie display', 'ROEMAH KOFFIE', 'yellow', 2402, 3500, 208, 208, false],
    ['Ticket Box', 'TICKET BOX', 'yellow', 3320, 3951, 611, 164, true],
    ['Kids Area', 'KIDS AREA', 'outline', 730, 4150, 300, 240, true],
    ['Entrance', 'IN', 'dark', 2965, 4010, 110, 90, true],
    ['Exit', 'OUT', 'dark', 3185, 4010, 110, 90, false],
    ['Seating', 'SEATING', 'outline', 1350, 3975, 364, 125, false],
    ['Seating Area', 'SEATING AREA', 'outline', 4075, 2420, 240, 1300, true]
  ].map(function (f) { return { name: f[0], label: f[1], tone: f[2], x: mx(f[3]), y: my(f[4]), w: ms(f[5]), h: ms(f[6]), landmark: f[7] }; });

  var outdoorPts = [[3936, 2300], [4318, 2151], [4364, 2274], [4410, 2500], [4440, 2784], [4418, 3091], [4392, 3262], [4345, 3600], [4320, 3700], [4260, 4000], [4160, 4270], [4000, 4370], [3650, 4445], [3450, 4505], [3250, 4585], [3050, 4590], [2850, 4535], [2550, 4420], [2300, 4415], [2000, 4470], [1700, 4570], [1400, 4600], [1000, 4560], [705, 4470], [705, 3952], [3936, 3952]];
  var outdoorD = 'M' + outdoorPts.map(function (p) { return mx(p[0]) + ' ' + my(p[1]); }).join(' L') + ' Z';
  var hall = { x: mx(705), y: my(1293), w: ms(3231), h: ms(2659) };
  var walls = [[705, 1290, 3231, 12], [703, 1290, 12, 2662], [3926, 1290, 12, 1010], [705, 3952, 625, 164], [1734, 3952, 1197, 164]]
    .map(function (r) { return { x: mx(r[0]), y: my(r[1]), w: ms(r[2]), h: ms(r[3]) }; });
  var edge = { x: mx(3936), y1: my(2300), y2: my(3952) };

  // ---------- SVG rendering ----------
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function wrap(label, maxW, fs) {
    var words = label.split(' '), lines = [], cur = '';
    var cw = fs * 0.66;
    words.forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (t.length * cw > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur);
    return lines;
  }
  function textBlock(cx, cy, lines, fs, cls) {
    var lh = fs * 1.2, y0 = cy - (lines.length - 1) * lh / 2;
    return '<text class="' + cls + '" x="' + cx + '" y="' + y0.toFixed(2) + '" font-size="' + fs + '">' +
      lines.map(function (l, k) { return '<tspan x="' + cx + '" y="' + (y0 + k * lh).toFixed(2) + '">' + esc(l) + '</tspan>'; }).join('') + '</text>';
  }
  var CHECK = 'M-2.1 0.1 L-0.6 1.6 L2.2 -1.4';
  var MARK = 'M-1.6 -2.2 h3.2 v4.4 l-1.6 -1 l-1.6 1 z';
  function render() {
    var o = [];
    o.push('<path class="fp-outdoor" d="' + outdoorD + '"/>');
    o.push('<rect class="fp-hall" x="' + hall.x + '" y="' + hall.y + '" width="' + hall.w + '" height="' + hall.h + '"/>');
    walls.forEach(function (r) { o.push('<rect class="fp-wall" x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '"/>'); });
    o.push('<line class="fp-edge" x1="' + edge.x + '" y1="' + edge.y1 + '" x2="' + edge.x + '" y2="' + edge.y2 + '"/>');
    features.forEach(function (f) {
      var fs = 9, lines = wrap(f.label, f.w - 8, fs);
      while (lines.length * fs * 1.2 > f.h - 4 && fs > 6) { fs -= 1; lines = wrap(f.label, f.w - 8, fs); }
      o.push('<g class="fp-feature tone-' + f.tone + '"><rect x="' + f.x + '" y="' + f.y + '" width="' + f.w + '" height="' + f.h + '" rx="2"/>' +
        textBlock(+(f.x + f.w / 2).toFixed(2), +(f.y + f.h / 2).toFixed(2), lines, fs, 'fp-feature-label') + '</g>');
    });
    stalls.forEach(function (s) {
      o.push('<g class="fp-stall"><rect x="' + s.x + '" y="' + s.y + '" width="' + s.w + '" height="' + s.h + '" rx="1"/>' +
        '<text x="' + (s.x + s.w / 2).toFixed(2) + '" y="' + (s.y + s.h / 2).toFixed(2) + '" font-size="' + Math.min(7.5, (s.w - 2) / 1.9, s.h * 0.6).toFixed(1) + '">' + s.code + '</text></g>');
    });
    booths.forEach(function (b) {
      var fs = Math.min(8, (b.w - 2) / (b.label.length * 0.62), b.h * 0.55).toFixed(1);
      var tr = b.rot ? ' transform="rotate(' + (-b.rot) + ' ' + b.cx + ' ' + b.cy + ')"' : '';
      // Badge: 20-unit circle centred 8 units in from the right edge, on the top edge (sits above the code label)
      var badgeT = ' transform="translate(' + (b.x + b.w - 8).toFixed(2) + ' ' + b.y.toFixed(2) + ') scale(2.5)"';
      o.push('<g class="booth z-' + b.zone + '" data-code="' + b.code + '"' + tr + '>' +
        '<rect x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '" rx="1"/>' +
        '<text x="' + b.cx + '" y="' + b.cy + '" font-size="' + fs + '">' + esc(b.label) + '</text>' +
        '<g class="badge badge-saved"' + badgeT + '><circle r="4"/><path d="' + MARK + '"/></g>' +
        '<g class="badge badge-visited"' + badgeT + '><circle r="4"/><path d="' + CHECK + '"/></g>' +
        '</g>');
    });
    return o.join('');
  }

  window.JCW_FLOORPLAN = {
    width: W, height: H, hall: hall, booths: booths, stalls: stalls, features: features,
    render: render
  };
})();
