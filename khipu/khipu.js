/* Khipu — decimal arithmetic tied in knots.
 * A dependency-free UMD core: knot encoding/decoding, group audits,
 * state serialisation, layout, and standalone SVG rendering.
 *
 * Encoding follows the standard decimal khipu reading (Locke; Ascher &
 * Ascher):
 *   - tens, hundreds, thousands ...  one simple (overhand) knot per unit,
 *     stacked in a register;
 *   - units 2–9  a single long knot with that many turns;
 *   - units 1    a figure-eight knot;
 *   - zero       no knot in that register.
 * Cord values are integers 0 .. 999999.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Khipu = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_VALUE = 999999;
  var PLACE_NAMES = ['units', 'tens', 'hundreds', 'thousands', 'ten-thousands', 'hundred-thousands'];

  var YARNS = [
    { id: 'natural',   name: 'Natural cotton', hex: '#e6d8b8' },
    { id: 'brown',     name: 'Camelid brown',  hex: '#b06f42' },
    { id: 'carmine',   name: 'Carmine',        hex: '#d04a40' },
    { id: 'ochre',     name: 'Ochre',          hex: '#dfa23a' },
    { id: 'indigo',    name: 'Indigo',         hex: '#5b86c4' },
    { id: 'moss',      name: 'Moss green',     hex: '#86a854' },
    { id: 'aubergine', name: 'Aubergine',      hex: '#a95a96' },
    { id: 'turquoise', name: 'Turquoise',      hex: '#49b3ab' }
  ];

  var GEO = {
    slot: 48,
    groupGap: 34,
    marginX: 78,
    marginRight: 46,
    topY: 86,
    headRoom: 58,
    regSpan: 76,
    tailBase: 26,
    tailVar: 16,
    totalTail: 24
  };

  // ---------------------------------------------------------------- colours

  function yarnById(id) {
    for (var i = 0; i < YARNS.length; i++) if (YARNS[i].id === id) return YARNS[i];
    return YARNS[0];
  }

  function normalizeHex(hex) {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return '#e6d8b8';
    return hex.toLowerCase();
  }

  function shade(hex, amount) {
    hex = normalizeHex(hex);
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    function f(v) {
      var out = amount < 0 ? v * (1 + amount) : v + (255 - v) * amount;
      return Math.max(0, Math.min(255, Math.round(out)));
    }
    function h(v) { return ('0' + v.toString(16)).slice(-2); }
    return '#' + h(f(r)) + h(f(g)) + h(f(b));
  }

  // ---------------------------------------------------------------- numbers

  function checkValue(value) {
    if (typeof value !== 'number' || !isFinite(value) || Math.floor(value) !== value) {
      throw new RangeError('khipu value must be an integer');
    }
    if (value < 0 || value > MAX_VALUE) {
      throw new RangeError('khipu value must be between 0 and ' + MAX_VALUE);
    }
    return value;
  }

  function digitCount(value) {
    checkValue(value);
    return String(value).length;
  }

  function formatNumber(value) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /** Encode a value as the list of actual knots, from highest place to units. */
  function encodeKnots(value) {
    checkValue(value);
    var knots = [];
    var places = digitCount(value);
    for (var p = places - 1; p >= 0; p--) {
      var place = Math.pow(10, p);
      var digit = Math.floor(value / place) % 10;
      if (digit === 0) continue;
      if (p === 0) {
        knots.push({ place: 1, digit: digit, type: digit === 1 ? 'figure8' : 'long', count: digit });
      } else {
        knots.push({ place: place, digit: digit, type: 'simple', count: digit });
      }
    }
    return knots;
  }

  /** Decode a knot list back to its number. */
  function decodeKnots(knots) {
    var total = 0;
    for (var i = 0; i < knots.length; i++) {
      var k = knots[i];
      total += k.count * k.place;
    }
    return total;
  }

  /** Full register table for one cord, high place down to units, including gaps. */
  function cordRegisters(value, places) {
    checkValue(value);
    var need = digitCount(value);
    var count = Math.max(places || 0, need);
    var regs = [];
    for (var p = count - 1; p >= 0; p--) {
      var place = Math.pow(10, p);
      var digit = Math.floor(value / place) % 10;
      var kind;
      if (digit === 0) kind = 'none';
      else if (p === 0) kind = digit === 1 ? 'figure8' : 'long';
      else kind = 'simple';
      regs.push({ place: p, digit: digit, kind: kind, count: digit });
    }
    return regs;
  }

  function decodeRegisters(regs) {
    var total = 0;
    for (var i = 0; i < regs.length; i++) total += regs[i].digit * Math.pow(10, regs[i].place);
    return total;
  }

  function placeName(p) {
    return PLACE_NAMES[p] || ('10^' + p);
  }

  /** Plain-language reading of the knots on one cord (for inspector / guide). */
  function describeNumber(value) {
    checkValue(value);
    var places = digitCount(value);
    var parts = [];
    for (var p = places - 1; p >= 0; p--) {
      var digit = Math.floor(value / Math.pow(10, p)) % 10;
      if (p === 0) {
        if (digit === 0) parts.push('no units knot');
        else if (digit === 1) parts.push('figure-eight knot');
        else parts.push('long knot of ' + digit + ' turns');
      } else if (digit === 0) {
        parts.push('no ' + placeName(p));
      } else {
        parts.push(digit + ' simple knot' + (digit === 1 ? '' : 's') + ' in the ' + placeName(p) + ' place');
      }
    }
    return parts.join(' · ');
  }

  // ---------------------------------------------------------------- khipu model

  function makeCord(value, opts) {
    opts = opts || {};
    return {
      id: opts.id || '',
      value: checkValue(value),
      color: yarnById(opts.color).id,
      twist: opts.twist === 'S' ? 'S' : 'Z',
      total: !!opts.total
    };
  }

  function countCords(khipu) {
    var n = 0;
    for (var i = 0; i < khipu.groups.length; i++) n += khipu.groups[i].cords.length;
    return n;
  }

  function findCord(khipu, id) {
    for (var gi = 0; gi < khipu.groups.length; gi++) {
      var g = khipu.groups[gi];
      for (var ci = 0; ci < g.cords.length; ci++) {
        if (g.cords[ci].id === id) return { group: g, cord: g.cords[ci], groupIndex: gi, cordIndex: ci };
      }
    }
    return null;
  }

  function nextCordId(khipu) {
    var max = 0;
    for (var gi = 0; gi < khipu.groups.length; gi++) {
      var cords = khipu.groups[gi].cords;
      for (var ci = 0; ci < cords.length; ci++) {
        var m = /^c(\d+)$/.exec(cords[ci].id || '');
        if (m) max = Math.max(max, parseInt(m[1], 10));
      }
    }
    return 'c' + (max + 1);
  }

  function nextGroupId(khipu) {
    var max = 0;
    for (var gi = 0; gi < khipu.groups.length; gi++) {
      var m = /^g(\d+)$/.exec(khipu.groups[gi].id || '');
      if (m) max = Math.max(max, parseInt(m[1], 10));
    }
    return 'g' + (max + 1);
  }

  /** Validate / sanitise an imported khipu object. Throws on unusable input. */
  function normalizeKhipu(input) {
    if (!input || typeof input !== 'object' || !Array.isArray(input.groups)) {
      throw new TypeError('not a khipu: expected { title, groups }');
    }
    var counter = 0;
    var groups = [];
    input.groups.forEach(function (g, gi) {
      if (!g || !Array.isArray(g.cords)) return;
      var cords = [];
      g.cords.forEach(function (c) {
        if (!c || typeof c !== 'object') return;
        var v = Number(c.value);
        if (!isFinite(v)) return;
        v = Math.max(0, Math.min(MAX_VALUE, Math.round(v)));
        counter++;
        cords.push({
          id: 'c' + counter,
          value: v,
          color: yarnById(c.color).id,
          twist: c.twist === 'S' ? 'S' : 'Z',
          total: !!c.total
        });
      });
      if (cords.length) {
        var gid = groups.length + 1;
        groups.push({ id: 'g' + gid, name: 'Group ' + gid, cords: cords });
      }
    });
    if (!groups.length) throw new TypeError('khipu has no cords');
    return {
      title: typeof input.title === 'string' && input.title.trim() ? input.title.trim().slice(0, 80) : 'Untitled khipu',
      groups: groups
    };
  }

  /** Build a khipu from compact group specs (used for presets). */
  function buildFromSpecs(title, specs) {
    var khipu = { title: title, groups: [] };
    var cordN = 0;
    specs.forEach(function (spec, gi) {
      var group = { id: 'g' + (gi + 1), name: 'Group ' + (gi + 1), cords: [] };
      var members = spec.members || [];
      var sum = members.reduce(function (a, m) { return a + m[0]; }, 0);
      if (!spec.open) {
        cordN++;
        group.cords.push({
          id: 'c' + cordN,
          value: spec.totalOverride !== undefined ? spec.totalOverride : sum,
          color: yarnById(spec.totalColor || 'natural').id,
          twist: spec.totalTwist === 'S' ? 'S' : 'Z',
          total: true
        });
      }
      members.forEach(function (m) {
        cordN++;
        group.cords.push({
          id: 'c' + cordN,
          value: m[0],
          color: yarnById(m[1]).id,
          twist: m[2] === 'S' ? 'S' : 'Z',
          total: false
        });
      });
      khipu.groups.push(group);
    });
    return khipu;
  }

  var PRESET_SPECS = [
    {
      id: 'sample',
      name: 'Sample ledger — five tallies',
      title: 'Sample ledger — five tallies',
      specs: [
        { totalColor: 'brown', members: [[1207, 'carmine', 'Z'], [845, 'ochre', 'S'], [96, 'indigo', 'Z'], [1234, 'natural', 'S']] },
        { totalColor: 'carmine', members: [[804, 'natural', 'Z'], [107, 'aubergine', 'S'], [51, 'turquoise', 'Z'], [930, 'moss', 'S']] },
        { totalColor: 'moss', members: [[2001, 'indigo', 'Z'], [19, 'brown', 'S'], [400, 'ochre', 'Z'], [88, 'natural', 'S']] },
        { totalColor: 'indigo', members: [[500, 'turquoise', 'Z'], [300, 'aubergine', 'S'], [250, 'ochre', 'Z'], [49, 'carmine', 'S']] },
        { totalColor: 'ochre', members: [[3100, 'carmine', 'Z'], [240, 'natural', 'S'], [5, 'brown', 'Z'], [700, 'indigo', 'S']] }
      ]
    },
    {
      id: 'worked',
      name: 'Worked examples — 731, 804, 1493',
      title: 'Worked examples — 731, 804, 1493',
      specs: [
        { totalColor: 'ochre', members: [[731, 'carmine', 'Z'], [804, 'natural', 'S'], [1493, 'indigo', 'Z']] },
        { totalColor: 'brown', members: [[107, 'aubergine', 'S'], [51, 'turquoise', 'Z'], [40, 'moss', 'S']] }
      ]
    },
    {
      id: 'audit',
      name: 'Audit — one group adrift',
      title: 'Audit — one group adrift',
      specs: [
        { totalColor: 'natural', members: [[340, 'carmine', 'Z'], [225, 'ochre', 'S'], [118, 'indigo', 'Z']] },
        { totalColor: 'carmine', totalOverride: 575, members: [[410, 'moss', 'S'], [95, 'aubergine', 'Z'], [30, 'natural', 'S']] },
        { totalColor: 'indigo', members: [[1000, 'brown', 'Z'], [250, 'turquoise', 'S'], [25, 'ochre', 'Z']] }
      ]
    },
    {
      id: 'open',
      name: 'Open cords — a single reading',
      title: 'Open cords — a single reading',
      specs: [
        { open: true, members: [[2026, 'carmine', 'Z'], [120, 'natural', 'S'], [7, 'ochre', 'Z'], [51, 'indigo', 'S'], [800, 'moss', 'Z'], [14, 'aubergine', 'S']] }
      ]
    }
  ];

  var PRESET_CACHE = null;
  function presetList() {
    if (!PRESET_CACHE) {
      PRESET_CACHE = PRESET_SPECS.map(function (p) {
        return { id: p.id, name: p.name, build: function () { return buildFromSpecs(p.title, p.specs); } };
      });
    }
    return PRESET_CACHE.map(function (p) { return { id: p.id, name: p.name, build: p.build }; });
  }

  function getPreset(id) {
    var list = presetList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].build();
    return list[0].build();
  }

  // ---------------------------------------------------------------- audit

  /** Compare a group's total cord with the sum of its member cords. */
  function auditGroup(group) {
    var totals = [];
    var sum = 0;
    for (var i = 0; i < group.cords.length; i++) {
      var c = group.cords[i];
      if (c.total) totals.push(c);
      else sum += c.value;
    }
    if (totals.length === 0) {
      return { status: 'open', sum: sum, total: null, diff: null, totals: 0 };
    }
    var total = totals[0].value;
    if (totals.length > 1) {
      return { status: 'invalid', sum: sum, total: total, diff: total - sum, totals: totals.length };
    }
    if (total === sum) return { status: 'balanced', sum: sum, total: total, diff: 0, totals: 1 };
    return { status: 'off', sum: sum, total: total, diff: total - sum, totals: 1 };
  }

  function auditKhipu(khipu) {
    var groups = khipu.groups.map(auditGroup);
    var summary = { groups: groups.length, cords: countCords(khipu), balanced: 0, off: 0, open: 0, invalid: 0 };
    groups.forEach(function (a) { summary[a.status]++; });
    return { groups: groups, summary: summary };
  }

  function signed(n) {
    return (n > 0 ? '+' : '−') + formatNumber(Math.abs(n));
  }

  /** Short human phrase for an audit cell. */
  function auditText(a) {
    if (a.status === 'balanced') return '✓ Σ ' + formatNumber(a.total);
    if (a.status === 'off') return 'off by ' + signed(a.diff);
    if (a.status === 'invalid') return a.totals + ' total cords — only one allowed';
    return 'open group · sum ' + formatNumber(a.sum);
  }

  // ---------------------------------------------------------------- state string

  function encodeState(khipu) {
    var titlePart = '';
    if (khipu.title) titlePart = encodeURIComponent(khipu.title).replace(/~/g, '%7E') + '~';
    var body = khipu.groups.map(function (g) {
      return g.cords.map(function (c) {
        var ci = 0;
        for (var i = 0; i < YARNS.length; i++) if (YARNS[i].id === c.color) ci = i;
        return ci + c.twist + (c.total ? '*' : '') + ':' + c.value;
      }).join(';');
    }).join('|');
    return titlePart + body;
  }

  function decodeState(str) {
    if (typeof str !== 'string' || !str.length) return null;
    var title = 'Untitled khipu';
    var body = str;
    var tilde = str.indexOf('~');
    if (tilde !== -1) {
      try { title = decodeURIComponent(str.slice(0, tilde)) || title; } catch (e) { return null; }
      body = str.slice(tilde + 1);
    }
    if (!body) return null;
    var raw = { title: title, groups: [] };
    var gParts = body.split('|');
    for (var gi = 0; gi < gParts.length; gi++) {
      if (!gParts[gi]) return null;
      var cords = [];
      var cParts = gParts[gi].split(';');
      for (var ci = 0; ci < cParts.length; ci++) {
        var m = /^(\d)([SZ])(\*?):(\d{1,6})$/.exec(cParts[ci]);
        if (!m) return null;
        var colorIdx = parseInt(m[1], 10);
        if (colorIdx >= YARNS.length) return null;
        var val = parseInt(m[4], 10);
        if (val > MAX_VALUE) return null;
        cords.push({ value: val, color: YARNS[colorIdx].id, twist: m[2], total: m[3] === '*' });
      }
      raw.groups.push({ cords: cords });
    }
    try { return normalizeKhipu(raw); } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- layout

  function primaryY(x, viewW) {
    // topY plus a gentle catenary-like sag (quadratic curve control offset +12)
    var t = (x - 32) / (viewW - 64);
    t = Math.max(0, Math.min(1, t));
    return GEO.topY + 24 * t * (1 - t);
  }

  function layoutKhipu(khipu, opts) {
    opts = opts || {};
    var x = GEO.marginX;
    var items = [];
    var maxPlaces = 1;
    var lastX = GEO.marginX;
    var groupBoxes = [];

    khipu.groups.forEach(function (g, gi) {
      var startX = x;
      g.cords.forEach(function (c, ci) {
        var item = { cord: c, gi: gi, ci: ci, x: x };
        items.push(item);
        maxPlaces = Math.max(maxPlaces, digitCount(c.value));
        lastX = x;
        x += GEO.slot;
      });
      groupBoxes.push({ gi: gi, startX: startX, endX: lastX });
      x += GEO.groupGap;
    });

    var width = Math.max(480, Math.round(lastX + GEO.slot + GEO.marginRight));
    var regTopY = GEO.topY + GEO.headRoom;
    var onesY = regTopY + (maxPlaces - 1) * GEO.regSpan;

    items.forEach(function (item, idx) {
      var c = item.cord;
      var py = primaryY(item.x, width);
      var seed = (c.value * 7 + item.gi * 11 + item.ci * 13) >>> 0;
      var tail = GEO.tailBase + (seed % GEO.tailVar) + (c.total ? GEO.totalTail : 0);
      item.primaryY = py;
      item.y0 = py + 2;
      item.y1 = onesY + tail;
      item.tail = tail;
      item.registers = cordRegisters(c.value, maxPlaces);
      item.glyphs = [];
      item.registers.forEach(function (r) {
        var y = onesY - r.place * GEO.regSpan;
        if (r.kind === 'simple') {
          var sp = 7.4;
          var yStart = y - (r.count - 1) * sp / 2;
          for (var i = 0; i < r.count; i++) {
            item.glyphs.push({ type: 'simple', x: item.x, y: yStart + i * sp, rx: 4.9, ry: 3.1 });
          }
        } else if (r.kind === 'long') {
          item.glyphs.push({ type: 'long', x: item.x, y: y, turns: r.count, h: 13 + 6.2 * r.count });
        } else if (r.kind === 'figure8') {
          item.glyphs.push({ type: 'figure8', x: item.x, y: y, h: 24 });
        }
      });
      item.order = idx;
    });

    var bracketY = onesY + GEO.tailBase + GEO.tailVar + GEO.totalTail + 24;
    var panelTop = GEO.topY - 34;
    var grpAudits = khipu.groups.map(function (g) {
      return { audit: auditGroup(g), ids: g.cords.map(function (c) { return c.id; }) };
    });

    return {
      width: width,
      height: bracketY + 54,
      topY: GEO.topY,
      regTopY: regTopY,
      onesY: onesY,
      maxPlaces: maxPlaces,
      regSpan: GEO.regSpan,
      bracketY: bracketY,
      panelTop: panelTop,
      cords: items,
      groupBoxes: groupBoxes,
      groupAudits: grpAudits
    };
  }

  // ---------------------------------------------------------------- glyphs

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function glyphMarkup(g, yarnHex) {
    var dark = shade(yarnHex, -0.42);
    var light = shade(yarnHex, 0.5);
    if (g.type === 'simple') {
      return '<ellipse cx="' + g.x + '" cy="' + g.y.toFixed(2) + '" rx="' + g.rx + '" ry="' + g.ry +
        '" fill="' + yarnHex + '" stroke="' + dark + '" stroke-width="1"/>' +
        '<path d="M ' + (g.x - 2.5).toFixed(2) + ' ' + (g.y - 0.7).toFixed(2) + ' Q ' + g.x + ' ' + (g.y - 1.8).toFixed(2) + ' ' +
        (g.x + 2.5).toFixed(2) + ' ' + (g.y - 0.7).toFixed(2) + '" fill="none" stroke="' + light +
        '" stroke-width="0.8" stroke-linecap="round" opacity="0.65"/>';
    }
    if (g.type === 'long') {
      var h = g.h, half = h / 2, out = '';
      out += '<rect x="' + (g.x - 4.9).toFixed(2) + '" y="' + (g.y - half).toFixed(2) + '" width="9.8" height="' + h.toFixed(2) +
        '" rx="4.9" fill="' + yarnHex + '" stroke="' + dark + '" stroke-width="1.1"/>';
      for (var i = 0; i < g.turns; i++) {
        var yy = g.y + (i - (g.turns - 1) / 2) * 6.2;
        out += '<path d="M ' + (g.x - 4.4).toFixed(2) + ' ' + (yy + 1.5).toFixed(2) + ' L ' + (g.x + 4.4).toFixed(2) + ' ' +
          (yy - 1.5).toFixed(2) + '" stroke="' + dark + '" stroke-width="1.2" opacity="0.6" stroke-linecap="round"/>';
      }
      out += '<path d="M ' + (g.x - 1.2).toFixed(2) + ' ' + (g.y - half + 4).toFixed(2) + ' L ' + (g.x - 1.2).toFixed(2) + ' ' +
        (g.y + half - 4).toFixed(2) + '" stroke="' + light + '" stroke-width="0.9" opacity="0.5" stroke-linecap="round"/>';
      return out;
    }
    if (g.type === 'figure8') {
      return '<ellipse cx="' + g.x + '" cy="' + (g.y - 5.9).toFixed(2) + '" rx="5.0" ry="5.9" fill="none" stroke="' + yarnHex +
        '" stroke-width="3.2"/>' +
        '<ellipse cx="' + g.x + '" cy="' + (g.y + 5.9).toFixed(2) + '" rx="5.5" ry="6.3" fill="none" stroke="' + yarnHex +
        '" stroke-width="3.2"/>' +
        '<ellipse cx="' + g.x + '" cy="' + (g.y - 5.9).toFixed(2) + '" rx="5.0" ry="5.9" fill="none" stroke="' + light +
        '" stroke-width="0.8" opacity="0.45"/>';
    }
    return '';
  }

  /** Small standalone glyph tile for keys / guides. */
  function knotGlyphSVG(type, count, opts) {
    opts = opts || {};
    var yarnHex = normalizeHex(opts.color || '#e6d8b8');
    var w = opts.width || 44, h = opts.height || 58;
    var cx = w / 2, cy = h / 2;
    var g = '';
    g += '<line x1="' + cx + '" y1="2" x2="' + cx + '" y2="' + (h - 2) + '" stroke="#6d5c46" stroke-width="2.4" stroke-linecap="round"/>';
    if (type === 'simple') {
      var n = Math.max(1, count || 3), sp = 7.4, yStart = cy - (n - 1) * sp / 2;
      for (var i = 0; i < n; i++) g += glyphMarkup({ type: 'simple', x: cx, y: yStart + i * sp, rx: 4.9, ry: 3.1 }, yarnHex);
    } else if (type === 'long') {
      var turns = Math.max(2, count || 4);
      g += glyphMarkup({ type: 'long', x: cx, y: cy, turns: turns, h: 13 + 6.2 * turns }, yarnHex);
    } else if (type === 'figure8') {
      g += glyphMarkup({ type: 'figure8', x: cx, y: cy, h: 24 }, yarnHex);
    } else {
      g += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="7" ry="9" fill="none" stroke="#8b7b64" stroke-width="1.3" stroke-dasharray="2.5 3"/>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h +
      '" aria-hidden="true">' + g + '</svg>';
  }

  // ---------------------------------------------------------------- SVG render

  function renderKhipuSVG(khipu, options) {
    options = options || {};
    var readMode = !!options.readMode;
    var showValues = !readMode && options.showValues !== false;
    var showRegisters = options.showRegisters !== false;
    var showGroups = options.showGroups !== false;
    var revealed = options.revealed || null;
    var highlightId = options.highlightId || null;
    var interactive = !!options.interactive;
    var L = layoutKhipu(khipu);
    var out = [];
    var title = khipu.title || 'Khipu';

    out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + L.width + ' ' + L.height + '" width="' + L.width +
      '" height="' + L.height + '" role="img" aria-labelledby="kw-title kw-desc"' +
      (interactive ? ' class="khipu-svg interactive"' : ' class="khipu-svg"') + '>');
    out.push('<title id="kw-title">' + esc(title) + '</title>');
    out.push('<desc id="kw-desc">' + esc('A khipu of ' + countCords(khipu) + ' knotted cords in ' + khipu.groups.length +
      ' group' + (khipu.groups.length === 1 ? '' : 's') + '. ' + title + '.') + '</desc>');
    out.push('<defs>' +
      '<radialGradient id="kw-bg" cx="50%" cy="30%" r="80%">' +
      '<stop offset="0" stop-color="#261c14"/><stop offset="0.65" stop-color="#17110c"/><stop offset="1" stop-color="#0d0906"/>' +
      '</radialGradient>' +
      '<linearGradient id="kw-primary" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#e3d2ab"/><stop offset="1" stop-color="#a98f63"/>' +
      '</linearGradient></defs>');
    out.push('<rect x="0" y="0" width="' + L.width + '" height="' + L.height + '" fill="url(#kw-bg)"/>');

    // subtle vertical grain
    out.push('<g opacity="0.05" stroke="#f4e6c8" stroke-width="1">');
    for (var gx = 22; gx < L.width; gx += 46) {
      out.push('<line x1="' + gx + '" y1="0" x2="' + gx + '" y2="' + L.height + '"/>');
    }
    out.push('</g>');

    // group panels
    var highlightItem = null;
    L.cords.forEach(function (it) { if (it.cord.id === highlightId) highlightItem = it; });
    if (showGroups) {
      L.groupBoxes.forEach(function (box) {
        var active = highlightItem && highlightItem.gi === box.gi;
        var x0 = box.startX - 21;
        var w = box.endX - box.startX + 42;
        var yTop = L.panelTop;
        var h = L.bracketY + 34 - yTop;
        out.push('<rect x="' + x0 + '" y="' + yTop + '" width="' + w + '" height="' + h + '" rx="14" fill="#ffffff" fill-opacity="' +
          (active ? '0.065' : '0.03') + '" stroke="#f0e2c4" stroke-opacity="' + (active ? '0.18' : '0.06') + '" stroke-width="1"/>');
      });
    }

    // register guides
    if (showRegisters) {
      out.push('<g class="kw-registers" font-family="Georgia, \'Times New Roman\', serif" font-size="10.5" letter-spacing="1.2" fill="#a3937a">');
      for (var p = 0; p < L.maxPlaces; p++) {
        var ry = L.onesY - p * L.regSpan;
        out.push('<line x1="30" y1="' + ry + '" x2="' + (L.width - 26) + '" y2="' + ry +
          '" stroke="#eadcc0" stroke-opacity="0.09" stroke-width="1" stroke-dasharray="2 8" stroke-linecap="round"/>');
        out.push('<text x="34" y="' + (ry - 7) + '" text-anchor="start" opacity="0.85">' + esc(placeName(p).toUpperCase()) + '</text>');
      }
      out.push('</g>');
    }

    // primary cord
    var pc = 'M 32 ' + L.topY + ' Q ' + (L.width / 2).toFixed(1) + ' ' + (L.topY + 12) + ' ' + (L.width - 32) + ' ' + L.topY;
    out.push('<path d="' + pc + '" fill="none" stroke="#000000" stroke-opacity="0.4" stroke-width="8" stroke-linecap="round" transform="translate(2 3)"/>');
    out.push('<path d="' + pc + '" fill="none" stroke="url(#kw-primary)" stroke-width="6" stroke-linecap="round"/>');
    out.push('<path d="' + pc + '" fill="none" stroke="#5b4a33" stroke-opacity="0.5" stroke-width="5.4" stroke-dasharray="1.6 8" stroke-linecap="round"/>');

    // cords (hit targets first so primary cord sits above? no, cords below primary)
    L.cords.forEach(function (it) {
      var c = it.cord;
      var yarnHex = yarnById(c.color).hex;
      var dark = shade(yarnHex, -0.42);
      var isHi = c.id === highlightId;
      var isTotal = !!c.total;
      var labelVisible = showValues || (readMode && revealed && revealed[c.id]);
      var len = it.y1 - it.y0;
      var d = 'M ' + it.x + ' ' + it.y0.toFixed(2) + ' C ' + (it.x - 1.6) + ' ' + (it.y0 + len * 0.33).toFixed(2) + ', ' +
        (it.x + 1.6) + ' ' + (it.y0 + len * 0.66).toFixed(2) + ', ' + it.x + ' ' + it.y1.toFixed(2);
      var groupLabel = 'Group ' + (it.gi + 1) + ', cord ' + (it.ci + 1) + (isTotal ? ', total cord' : '');
      var aria = interactive ? (' role="button" tabindex="0" aria-label="' + esc(groupLabel + ', ' + (labelVisible ? 'value ' + formatNumber(c.value) : 'unrevealed') + '; activate') + '"') : '';

      out.push('<g class="khipu-cord' + (isHi ? ' is-selected' : '') + (isTotal ? ' is-total' : '') + '" data-cord-id="' + esc(c.id) +
        '" data-group="' + (it.gi + 1) + '"' + aria + '>');
      // generous invisible hit area
      if (interactive) {
        out.push('<path d="' + d + '" fill="none" stroke="transparent" stroke-width="34" pointer-events="stroke"/>');
      }
      if (isHi) {
        out.push('<path d="' + d + '" fill="none" stroke="#ffe6a6" stroke-opacity="0.34" stroke-width="11" stroke-linecap="round"/>');
      }
      // shadow, body, twist texture
      out.push('<path d="' + d + '" fill="none" stroke="#000000" stroke-opacity="0.4" stroke-width="4.6" stroke-linecap="round" transform="translate(1.6 2)"/>');
      out.push('<path d="' + d + '" fill="none" stroke="' + yarnHex + '" stroke-width="3.2" stroke-linecap="round"/>');
      out.push('<path d="' + d + '" fill="none" stroke="#1a120b" stroke-opacity="0.34" stroke-width="3.0" stroke-dasharray="1.8 6.4" stroke-linecap="round"' +
        (c.twist === 'S' ? ' stroke-dashoffset="4"' : '') + '/>');
      // attachment loop around primary cord
      out.push('<ellipse cx="' + it.x + '" cy="' + it.primaryY.toFixed(2) + '" rx="5.4" ry="4.1" fill="none" stroke="' + yarnHex +
        '" stroke-width="2.7"/>');
      out.push('<ellipse cx="' + it.x + '" cy="' + it.primaryY.toFixed(2) + '" rx="5.4" ry="4.1" fill="none" stroke="' + dark +
        '" stroke-opacity="0.35" stroke-width="4.4" stroke-dasharray="1.6 7"/>');

      // knots
      it.glyphs.forEach(function (g) { out.push(glyphMarkup(g, yarnHex)); });

      // total medallion
      if (isTotal) {
        var by = it.primaryY - 17;
        out.push('<g class="kw-total-badge"><circle cx="' + it.x + '" cy="' + by.toFixed(2) + '" r="8.4" fill="#17110c" stroke="#e6b552" stroke-width="1.4"/>' +
          '<text x="' + it.x + '" y="' + (by + 3.8).toFixed(2) + '" text-anchor="middle" font-family="Georgia, \'Times New Roman\', serif" font-size="11" fill="#f0c96a">Σ</text></g>');
      }

      // value label
      if (labelVisible) {
        var labelFill = readMode ? '#f4d688' : (isHi ? '#fff3d2' : '#eadfc8');
        out.push('<text class="kw-value" x="' + it.x + '" y="' + (it.y1 + 17).toFixed(2) + '" text-anchor="middle" font-family="Georgia, \'Times New Roman\', serif" font-size="12.5" fill="' + labelFill + '">' +
          esc(formatNumber(c.value)) + '</text>');
      }
      out.push('</g>');
    });

    // group brackets + ledgers
    if (showGroups) {
      L.groupBoxes.forEach(function (box, gi) {
        var ga = L.groupAudits[gi];
        var audit = ga.audit;
        var x1 = box.startX - 8, x2 = box.endX + 8, y = L.bracketY;
        var color = '#8f8069', labelText = '';
        if (readMode) {
          var seen = 0;
          ga.ids.forEach(function (id) { if (revealed && revealed[id]) seen++; });
          if (seen === ga.ids.length) {
            color = audit.status === 'balanced' ? '#8fc98b' : audit.status === 'off' || audit.status === 'invalid' ? '#ec8b7a' : '#b3a288';
            labelText = auditText(audit);
          } else {
            labelText = seen + ' of ' + ga.ids.length + ' cords read';
          }
        } else {
          if (audit.status === 'balanced') color = '#8fc98b';
          else if (audit.status === 'off' || audit.status === 'invalid') color = '#ec8b7a';
          labelText = auditText(audit);
        }
        out.push('<g class="kw-bracket" data-group="' + (gi + 1) + '">');
        out.push('<path d="M ' + x1 + ' ' + (y - 5) + ' L ' + x1 + ' ' + y + ' L ' + x2 + ' ' + y + ' L ' + x2 + ' ' + (y - 5) +
          '" fill="none" stroke="' + color + '" stroke-opacity="0.75" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"' +
          (readMode && labelText.indexOf('read') !== -1 ? ' stroke-dasharray="3 5"' : '') + '/>');
        out.push('<text x="' + ((box.startX + box.endX) / 2).toFixed(1) + '" y="' + (y + 19) + '" text-anchor="middle" font-family="Georgia, \'Times New Roman\', serif" font-size="12" fill="' + color + '">' +
          esc('Group ' + (gi + 1) + ' · ' + labelText) + '</text>');
        out.push('</g>');
      });
    }

    out.push('</svg>');
    return out.join('\n');
  }

  // ---------------------------------------------------------------- export

  return {
    MAX_VALUE: MAX_VALUE,
    YARNS: YARNS,
    GEO: GEO,
    yarnById: yarnById,
    shade: shade,
    checkValue: checkValue,
    digitCount: digitCount,
    formatNumber: formatNumber,
    encodeKnots: encodeKnots,
    decodeKnots: decodeKnots,
    cordRegisters: cordRegisters,
    decodeRegisters: decodeRegisters,
    placeName: placeName,
    describeNumber: describeNumber,
    makeCord: makeCord,
    countCords: countCords,
    findCord: findCord,
    nextCordId: nextCordId,
    nextGroupId: nextGroupId,
    normalizeKhipu: normalizeKhipu,
    presetList: presetList,
    getPreset: getPreset,
    auditGroup: auditGroup,
    auditKhipu: auditKhipu,
    auditText: auditText,
    encodeState: encodeState,
    decodeState: decodeState,
    layoutKhipu: layoutKhipu,
    glyphMarkup: glyphMarkup,
    knotGlyphSVG: knotGlyphSVG,
    renderKhipuSVG: renderKhipuSVG
  };
});
