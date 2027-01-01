(function () {
  'use strict';

  const W = window.Weftwise;
  const WIDTH = 81;
  const HEIGHT = 51;
  const CELL = 12;
  const SEED_MODES = ['dot', 'stripes', 'noise', 'debruijn'];

  const DEFAULTS = {
    rule: 30,
    seedMode: 'dot',
    seed: 7,
    palette: 'indigo',
    weave: 'plain',
    boundary: 'wrap',
    renderMode: 'stamped',
    view: 'weave',
    compare: null
  };

  function isThreaded() {
    return state.renderMode === 'threaded';
  }

  function clampRule(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(255, Math.round(n)));
  }

  function normalizeSeed(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 1;
    return Math.max(0, Math.min(4294967295, Math.round(n)));
  }

  // The whole loom state lives in the URL hash so a cloth can be bookmarked or shared.
  function readHash() {
    const state = Object.assign({}, DEFAULTS);
    try {
      const raw = window.location.hash.replace(/^#/, '');
      if (!raw) return state;
      const params = new URLSearchParams(raw);
      if (params.has('r')) state.rule = clampRule(params.get('r'));
      if (params.has('s') && SEED_MODES.indexOf(params.get('s')) !== -1) state.seedMode = params.get('s');
      if (params.has('n')) state.seed = normalizeSeed(params.get('n'));
      const hasOwn = Object.prototype.hasOwnProperty;
      if (params.has('p') && hasOwn.call(W.PALETTES, params.get('p'))) state.palette = params.get('p');
      if (params.has('w') && hasOwn.call(W.WEAVES, params.get('w'))) state.weave = params.get('w');
      if (params.has('b') && hasOwn.call(W.BOUNDARIES, params.get('b'))) state.boundary = params.get('b');
      if (params.get('m') === 'threaded') state.renderMode = 'threaded';
      const view = params.get('v');
      if (view === 'read' || view === 'atlas' || view === 'minimal') state.view = view;
      if (params.has('c')) {
        const rules = params.get('c').split(',')
          .map(function (v) { return clampRule(v); })
          .filter(function (v, i, arr) { return arr.indexOf(v) === i; });
        if (rules.length) state.compare = rules;
      }
    } catch (err) {
      return Object.assign({}, DEFAULTS);
    }
    return state;
  }

  const state = readHash();

  const el = {
    range: document.getElementById('rule-range'),
    number: document.getElementById('rule-number'),
    readout: document.getElementById('rule-readout'),
    bits: document.getElementById('rule-bits'),
    prev: document.getElementById('rule-prev'),
    next: document.getElementById('rule-next'),
    seedMode: document.getElementById('seed-mode'),
    seedField: document.getElementById('seed-field'),
    seedNumber: document.getElementById('seed-number'),
    palettes: document.getElementById('palettes'),
    weaves: document.getElementById('weaves'),
    boundaries: document.getElementById('boundaries'),
    shuffle: document.getElementById('shuffle'),
    saveSvg: document.getElementById('save-svg'),
    saveWif: document.getElementById('save-wif'),
    exportSize: document.getElementById('export-size'),
    stage: document.getElementById('stage'),
    caption: document.getElementById('caption'),
    footerMode: document.getElementById('footer-mode'),
    compareRules: document.getElementById('compare-rules'),
    renderMode: document.getElementById('render-mode'),
    viewMode: document.getElementById('view-mode'),
    reader: document.getElementById('reader'),
    readerCanvas: document.getElementById('reader-canvas'),
    readerVotes: document.getElementById('reader-votes'),
    readerRules: document.getElementById('reader-rules'),
    readerSummary: document.getElementById('reader-summary'),
    readerReset: document.getElementById('reader-reset'),
    readerWear: document.getElementById('reader-wear'),
    readerWearHard: document.getElementById('reader-wear-hard'),
    readerClear: document.getElementById('reader-clear'),
    atlas: document.getElementById('atlas'),
    atlasFrame: document.getElementById('atlas-frame'),
    atlasCanvas: document.getElementById('atlas-canvas'),
    saveAtlas: document.getElementById('save-atlas'),
    seedCoverage: document.getElementById('seed-coverage'),
    proof: document.getElementById('proof'),
    proofSeed: document.getElementById('proof-seed'),
    proofNote: document.getElementById('proof-note'),
    proofCloth: document.getElementById('proof-cloth'),
    proofTable: document.getElementById('proof-table'),
    proofSummary: document.getElementById('proof-summary'),
    probeTitle: document.getElementById('probe-title'),
    probeLede: document.getElementById('probe-lede'),
    probeCloth: document.getElementById('probe-cloth'),
    probeFacts: document.getElementById('probe-facts'),
    probeStats: document.getElementById('probe-stats')
  };

  let currentCloth = null;
  let currentSvg = '';
  let queuedFrame = 0;
  let proofSeed = null;
  let compareState = { rules: state.compare ? new Set(state.compare) : null };

  // Range dragging fires faster than the cloth can be rebuilt; coalesce to one
  // render per animation frame so the slider stays responsive.
  function scheduleRender() {
    if (queuedFrame) return;
    queuedFrame = window.requestAnimationFrame(function () {
      queuedFrame = 0;
      render();
    });
  }

  function buildPaletteOptions() {
    Object.keys(W.PALETTES).forEach(function (key) {
      const palette = W.PALETTES[key];
      const label = document.createElement('label');
      label.className = 'palette-option';

      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'palette';
      input.value = key;
      input.checked = key === state.palette;
      input.addEventListener('change', function () {
        if (input.checked) {
          state.palette = key;
          render();
        }
      });

      const swatch = document.createElement('span');
      swatch.className = 'swatch';
      swatch.setAttribute('aria-hidden', 'true');
      const a = document.createElement('i');
      a.style.background = palette.warp;
      const b = document.createElement('i');
      b.style.background = palette.weft;
      swatch.append(a, b);

      const name = document.createElement('span');
      name.className = 'palette-name';
      name.textContent = palette.name;

      label.append(input, swatch, name);
      el.palettes.append(label);
    });
  }

  function buildSeg(container, keys, info, current, name, stateKey) {
    keys.forEach(function (key) {
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      input.value = key;
      input.checked = key === current;
      input.addEventListener('change', function () {
        if (input.checked) {
          state[stateKey] = key;
          render();
        }
      });

      const label = document.createElement('label');
      label.className = 'seg-option';
      label.title = info[key].note || info[key].name;

      const text = document.createElement('span');
      text.textContent = info[key].name;

      label.append(input, text);
      container.append(label);
    });
  }

  function compareActive() {
    return !!(compareState.rules && compareState.rules.size > 0);
  }

  function buildCompareSeg(container, keys, info) {
    const inputs = [];
    keys.forEach(function (key) {
      const rule = Number(key);
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.name = 'compare-rules';
      input.value = key;
      input.checked = compareActive() && compareState.rules.has(rule);
      input.addEventListener('change', function () {
        compareState.rules = compareState.rules || new Set();
        if (input.checked) {
          compareState.rules.add(rule);
        } else {
          compareState.rules.delete(rule);
          if (compareState.rules.size === 0) compareState.rules = null;
        }
        render();
      });

      const label = document.createElement('label');
      label.className = 'seg-option';
      label.title = info[key].note || info[key].name;

      const text = document.createElement('span');
      text.textContent = info[key].name;

      label.append(input, text);
      container.append(label);
      inputs.push(input);
    });
    return inputs;
  }

  function syncCompareChecks() {
    const inputs = document.querySelectorAll('input[name="compare-rules"]');
    for (let i = 0; i < inputs.length; i++) {
      inputs[i].checked = compareActive() && compareState.rules.has(Number(inputs[i].value));
    }
  }

  function syncRadios(name, value) {
    const inputs = document.querySelectorAll('input[name="' + name + '"]');
    for (let i = 0; i < inputs.length; i++) inputs[i].checked = inputs[i].value === value;
  }

  function syncControls() {
    el.range.value = String(state.rule);
    el.number.value = String(state.rule);
    el.readout.textContent = 'Rule ' + state.rule;
    el.bits.textContent = W.formatRuleBits(state.rule);
    el.seedMode.value = state.seedMode;
    el.seedField.hidden = state.seedMode !== 'noise';
    el.seedNumber.value = String(state.seed);
  }

  function currentSeedLabel() {
    if (state.seedMode === 'debruijn') return 'de Bruijn row 00010111';
    if (state.seedMode === 'noise') return 'noise seed ' + state.seed;
    return state.seedMode + ' seed';
  }

  /*
   * The seed-coverage readout in the sidebar: which of the eight 3-cell
   * neighbourhoods the current seed row already exposes under the chosen edge.
   * Complete coverage means every one of the 256 rules is named by row 2.
   */
  function renderSeedCoverage() {
    if (!el.seedCoverage) return;
    const row = W.seedRow(state.seedMode, WIDTH, state.seed);
    const coverage = W.seedCoverage(row, state.boundary);
    const parts = ['<div class="coverage-chips" aria-hidden="true">'];
    for (let i = 7; i >= 0; i--) {
      const on = coverage.seen.indexOf(i) !== -1;
      parts.push('<span class="coverage-chip' + (on ? ' on' : '') + '">' +
        i.toString(2).padStart(3, '0') + '</span>');
    }
    parts.push('</div>');
    const count = coverage.seen.length;
    if (coverage.complete) {
      parts.push('<p class="coverage-text complete"><strong>' + count + ' / 8 neighbourhoods</strong> in the seed row \u2014 every rule is named by row 2.</p>');
    } else {
      parts.push('<p class="coverage-text"><strong>' + count + ' / 8 neighbourhoods</strong> in the seed row \u2014 evolution may supply the other ' +
        (8 - count) + ', or the cloth stays ambiguous.</p>');
    }
    el.seedCoverage.innerHTML = parts.join('');
    el.seedCoverage.setAttribute('aria-label',
      'Seed row covers ' + count + ' of 8 three-cell neighbourhoods' + (coverage.complete ? ', complete' : ''));
  }

  function writeHash() {
    const params = new URLSearchParams();
    params.set('r', String(state.rule));
    params.set('s', state.seedMode);
    if (state.seedMode === 'noise') params.set('n', String(state.seed));
    params.set('p', state.palette);
    params.set('w', state.weave);
    params.set('b', state.boundary);
    if (state.renderMode === 'threaded') params.set('m', 'threaded');
    if (state.view !== 'weave') params.set('v', state.view);
    if (compareActive()) {
      params.set('c', Array.from(compareState.rules).sort(function (a, b) { return a - b; }).join(','));
    }
    const hash = '#' + params.toString();
    if (window.location.hash !== hash) {
      try {
        window.history.replaceState(null, '', hash);
      } catch (err) {
        // Some browsers refuse history writes on file:// URLs; the cloth still renders.
      }
    }
  }

  function setRule(value) {
    state.rule = clampRule(value);
    render();
  }

  function buildSvg(cloth) {
    return isThreaded()
      ? W.renderSVGThreaded(cloth, { palette: state.palette, cell: CELL })
      : W.renderSVG(cloth, { palette: state.palette, cell: CELL });
  }

  function render() {
    const reading = state.view === 'read';
    const atlasView = state.view === 'atlas';
    const atlasFitView = state.view === 'atlas-fit';
    const minimalView = state.view === 'minimal';
    el.stage.hidden = reading || atlasView || atlasFitView || minimalView;
    el.reader.hidden = !reading;
    el.atlas.hidden = !atlasView;
    if (el.atlasFit) el.atlasFit.hidden = !atlasFitView;
    el.proof.hidden = !minimalView;
    el.saveSvg.hidden = atlasView || atlasFitView || minimalView;
    el.saveWif.hidden = atlasView || atlasFitView || minimalView;
    el.saveAtlas.hidden = !atlasView;
    renderSeedCoverage();
    if (atlasView) {
      renderAtlas();
      return;
    }
    if (atlasFitView) {
      renderAtlasFit();
      return;
    }
    if (reading) {
      renderReader();
      return;
    }
    if (minimalView) {
      renderProof();
      return;
    }
    if (compareActive()) {
      renderCompare();
      return;
    }
    currentCloth = W.generateCloth({
      width: WIDTH,
      height: HEIGHT,
      rule: state.rule,
      seedMode: state.seedMode,
      seed: state.seed,
      weave: state.weave,
      boundary: state.boundary
    });
    currentSvg = buildSvg(currentCloth);
    el.stage.innerHTML = currentSvg;

    const palette = W.PALETTES[state.palette];
    const weaveInfo = W.WEAVES[state.weave];
    const boundaryInfo = W.BOUNDARIES[state.boundary];
    el.caption.textContent =
      'Rule ' + state.rule + ' · ' + W.formatRuleBits(state.rule) + ' · ' +
      currentSeedLabel() + ' · ' + weaveInfo.name + ' · ' + boundaryInfo.name + ' edge · ' + palette.name;
    el.footerMode.textContent = weaveInfo.name + ' · ' + boundaryInfo.name + ' edge';
    const sizeKB = Math.round(currentSvg.length / 1024);
    const crossingDesc = (WIDTH * HEIGHT).toLocaleString('en-US') + ' crossings';
    const tileDesc = isThreaded() ? 'continuous threads' : '2 tiles';
    el.exportSize.textContent = 'SVG ' + sizeKB + ' KB · ' + crossingDesc + ' · ' + tileDesc;
    syncControls();
    writeHash();
  }

  const PROBE_EDGES = ['wrap', 'void', 'mirror'];
  let probeStatsCache = null;

  // How the 256 rules spread over probe sizes, per edge and across all edges.
  function probeStats() {
    if (probeStatsCache) return probeStatsCache;
    const table = {};
    PROBE_EDGES.forEach(function (boundary) {
      const row = { 12: 0, 15: 0, 16: 0 };
      for (let rule = 0; rule < 256; rule++) {
        const probe = W.probeCloth(rule, boundary);
        row[probe.width * probe.height] += 1;
      }
      table[boundary] = row;
    });
    const union = { 12: 0, 15: 0, 16: 0 };
    for (let rule = 0; rule < 256; rule++) {
      let best = Infinity;
      PROBE_EDGES.forEach(function (boundary) {
        const probe = W.probeCloth(rule, boundary);
        best = Math.min(best, probe.width * probe.height);
      });
      union[best] += 1;
    }
    probeStatsCache = { table: table, union: union };
    return probeStatsCache;
  }

  /*
   * The probe card in the Minimum view: the smallest cloth that names the
   * current rule under the current edge, woven live, plus how the 256 rules
   * spread over probe sizes for each edge.
   */
  function renderProbe() {
    const edge = state.boundary;
    const probe = W.probeCloth(state.rule, edge);
    const cells = probe.width * probe.height;
    const edgeName = W.BOUNDARIES[edge].name;
    el.probeTitle.textContent = probe.width + ' \u00d7 ' + probe.height + ' cloth \u00b7 ' + cells + ' crossings';
    if (cells === 16) {
      el.probeLede.textContent = 'Under the ' + edgeName.toLowerCase() +
        ' edge no smaller cloth can name Rule ' + state.rule +
        ': this 8 \u00d7 2 de Bruijn probe is as small as it gets.';
    } else {
      el.probeLede.textContent = 'Under the ' + edgeName.toLowerCase() +
        ' edge this ' + probe.width + ' \u00d7 ' + probe.height + ' cloth is the smallest that names Rule ' + state.rule +
        ' \u2014 ' + (16 - cells) + ' crossing' + (cells === 15 ? '' : 's') + ' fewer than the universal 8 \u00d7 2 proof.';
    }
    el.probeCloth.innerHTML = W.renderSVG(probe, { palette: state.palette, cell: 40, padding: 26 });
    el.probeCloth.style.maxWidth = Math.min(340, probe.width * 40 + 52) + 'px';
    el.probeCloth.setAttribute('role', 'img');
    el.probeCloth.setAttribute('aria-label', 'Smallest probe cloth for rule ' + state.rule + ': ' +
      probe.width + ' by ' + probe.height + ', seed ' + probe.seed + ', ' + edgeName.toLowerCase() + ' edge');

    el.probeFacts.innerHTML =
      '<span class="probe-fact"><em>Seed row</em><code>' + probe.seed + '</code></span>' +
      '<span class="probe-fact"><em>Edge</em>' + edgeName + '</span>' +
      '<span class="probe-fact"><em>Crossings</em>' + cells + ' of 16</span>' +
      '<span class="probe-fact"><em>Names</em>Rule ' + state.rule + ' alone</span>';

    const stats = probeStats();
    const rows = PROBE_EDGES.map(function (boundary) {
      const row = stats.table[boundary];
      const current = boundary === edge;
      return '<tr' + (current ? ' class="is-current"' : '') + '>' +
        '<th scope="row">' + W.BOUNDARIES[boundary].name + (current ? ' \u00b7 now' : '') + '</th>' +
        '<td>' + row[12] + '</td><td>' + row[15] + '</td><td>' + row[16] + '</td></tr>';
    }).join('');
    const union = stats.union;

    // Recommend the edge that gives the smallest probe for this rule.
    let bestEdge = edge;
    let bestCells = cells;
    let bestProbe = probe;
    PROBE_EDGES.forEach(function (boundary) {
      const p = W.probeCloth(state.rule, boundary);
      const c = p.width * p.height;
      if (c < bestCells) {
        bestCells = c;
        bestEdge = boundary;
        bestProbe = p;
      }
    });
    const bestEdgeName = W.BOUNDARIES[bestEdge].name.toLowerCase();
    let sizeWords;
    if (bestCells === 12) sizeWords = '4 \u00d7 3';
    else if (bestCells === 15) sizeWords = bestProbe.width === 3 ? '3 \u00d7 5' : '5 \u00d7 3';
    else sizeWords = '8 \u00d7 2';
    const recommendation = bestEdge === edge
      ? 'This is the smallest edge for Rule ' + state.rule + ' (' + sizeWords + ', ' + bestCells + ' crossings).'
      : 'Smaller on the <em>' + bestEdgeName + '</em> edge: ' + sizeWords + ' (' + bestCells + ' crossings) for Rule ' + state.rule + '.';

    el.probeStats.innerHTML =
      '<table class="probe-table-data">' +
      '<caption>Rules whose smallest probe has \u2026 crossings</caption>' +
      '<thead><tr><th scope="col">Edge</th><th scope="col">12</th><th scope="col">15</th><th scope="col">16</th></tr></thead>' +
      '<tbody>' + rows +
      '<tr class="is-any"><th scope="row">Any edge</th><td>' + union[12] + '</td><td>' + union[15] + '</td><td>' + union[16] + '</td></tr>' +
      '</tbody></table>' +
      '<p class="probe-recommendation">' + recommendation + '</p>';
  }

  /*
   * The Minimum view: the smallest cloth that can name any rule with certainty.
   * An 8-cell de Bruijn seed row plus one pick (16 crossings) exposes all eight
   * neighbourhoods, so every one of the 256 rules has a distinct 8 x 2 cloth.
   */
  function renderProof() {
    const seeds = W.minimalLoomSeeds(state.boundary);
    if (seeds.indexOf(proofSeed) === -1) proofSeed = seeds[0];
    const signature = state.boundary + ':' + seeds.join(',');
    if (el.proofSeed.dataset.signature !== signature) {
      el.proofSeed.innerHTML = seeds.map(function (s) {
        return '<option value="' + s + '">' + s + '</option>';
      }).join('');
      el.proofSeed.dataset.signature = signature;
    }
    el.proofSeed.value = proofSeed;

    const bits = Uint8Array.from(proofSeed, function (ch) { return ch === '1' ? 1 : 0; });
    const rows = [bits, W.stepRow(bits, state.rule, state.boundary)];
    const cloth = {
      width: 8,
      height: 2,
      rule: state.rule,
      seedMode: 'proof',
      seed: proofSeed,
      weave: 'plain',
      boundary: state.boundary,
      rows: rows
    };
    const palette = W.PALETTES[state.palette];
    el.proofCloth.innerHTML = W.renderSVG(cloth, {
      palette: state.palette,
      cell: 52,
      padding: 30
    });
    el.proofCloth.setAttribute('role', 'img');
    el.proofCloth.setAttribute('aria-label',
      'Minimum 8 by 2 cloth for rule ' + state.rule + ' from seed ' + proofSeed);

    const bitParts = [];
    for (let i = 7; i >= 0; i--) {
      const bit = (state.rule >> i) & 1;
      bitParts.push('<div class="proof-bit' + (bit ? '' : ' zero') + '">' +
        '<span class="pattern">' + i.toString(2).padStart(3, '0') + '</span>' +
        '<span class="out">' + bit + '</span></div>');
    }
    el.proofTable.innerHTML = bitParts.join('');

    const boundaryName = W.BOUNDARIES[state.boundary].name;
    el.proofNote.textContent = state.boundary === 'wrap'
      ? 'All 16 de Bruijn rows work under a wrap edge.'
      : state.boundary === 'void'
        ? '4 of the 16 de Bruijn rows work under a void edge.'
        : '2 of the 16 de Bruijn rows work under a mirror edge.';

    el.proofSummary.innerHTML =
      '<strong>Rule ' + state.rule + ' (' + W.formatRuleBits(state.rule) + ').</strong> ' +
      'The 8-cell seed <code>' + proofSeed + '</code> contains every 3-cell neighbourhood, ' +
      'so the second row fixes all eight output bits. No other rule can weave this cloth. ' +
      'The bound is tight: with fewer than 8 warp ends the seed has at most 7 windows, and ' +
      'rules 0 and 255 collapse to uniform rows before a missing neighbourhood can appear. ' +
      'Hence 16 crossings is the minimum single layout that identifies every elementary rule.';

    renderProbe();

    el.caption.textContent =
      'Minimum identifying cloth \u00b7 rule ' + state.rule + ' \u00b7 seed ' + proofSeed +
      ' \u00b7 8 \u00d7 2 = 16 crossings \u00b7 ' + boundaryName + ' edge \u00b7 ' + palette.name;
    el.footerMode.textContent = '8 \u00d7 2 \u00b7 minimum cloth \u00b7 ' + boundaryName + ' edge';
    el.exportSize.textContent = '16 crossings \u00b7 theoretical minimum';
    syncControls();
    writeHash();
  }

  function renderCompare() {
    // One standalone SVG holding every compared cloth as a nested <svg>,
    // so the preview is exactly what Save SVG downloads. (The previous
    // version injected bare <g> fragments into a <div>, spaced the full
    // 81x51 cloths 36px apart, and added a fresh <style> on every render.)
    const rules = Array.from(compareState.rules).sort(function (a, b) { return a - b; });
    const palette = W.PALETTES[state.palette];
    const weaveInfo = W.WEAVES[state.weave];
    const boundaryInfo = W.BOUNDARIES[state.boundary];
    const clothPad = Math.max(12, Math.round(CELL * 1.5));
    const clothW = clothPad * 2 + WIDTH * CELL;
    const clothH = clothPad * 2 + HEIGHT * CELL;
    const cols = Math.min(2, rules.length);
    const rows = Math.ceil(rules.length / cols);
    const outerPad = 16;
    const gapX = 24;
    const gapY = 64; // room for the label under each cloth
    const totalW = outerPad * 2 + cols * clothW + (cols - 1) * gapX;
    const totalH = outerPad * 2 + rows * clothH + (rows - 1) * gapY + 36;

    const parts = [];
    parts.push(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + totalW + ' ' + totalH +
      '" width="' + totalW + '" height="' + totalH + '" role="img" aria-label="Comparison of rules ' +
      rules.join(', ') + '">'
    );
    parts.push('<title>Weftwise comparison \u2014 rules ' + rules.join(', ') + '</title>');
    parts.push('<rect width="' + totalW + '" height="' + totalH + '" fill="' + palette.bg + '"/>');

    rules.forEach(function (rule, i) {
      const cloth = W.generateCloth({
        width: WIDTH,
        height: HEIGHT,
        rule: rule,
        seedMode: state.seedMode,
        seed: state.seed,
        weave: state.weave,
        boundary: state.boundary
      });
      if (i === 0) currentCloth = cloth;
      const svg = buildSvg(cloth);
      // Strip the outer <svg> wrapper plus its title/desc (ids would collide).
      const inner = svg
        .slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'))
        .replace(/<title[\s\S]*?<\/title>/, '')
        .replace(/<desc[\s\S]*?<\/desc>/, '');
      const x = outerPad + (i % cols) * (clothW + gapX);
      const y = outerPad + Math.floor(i / cols) * (clothH + gapY);
      parts.push(
        '<svg x="' + x + '" y="' + y + '" width="' + clothW + '" height="' + clothH +
        '" viewBox="0 0 ' + clothW + ' ' + clothH + '">' + inner + '</svg>'
      );
      parts.push(
        '<text x="' + (x + clothW / 2) + '" y="' + (y + clothH + 34) +
        '" text-anchor="middle" font-family="monospace" font-size="28" fill="' + palette.ink +
        '">Rule ' + rule + ' \u00b7 ' + W.formatRuleBits(rule) + '</text>'
      );
    });

    parts.push('</svg>');
    currentSvg = parts.join('\n');
    el.stage.innerHTML = currentSvg;

    el.caption.textContent =
      'Comparing rules ' + rules.join(', ') + ' \u00b7 ' + currentSeedLabel() + ' \u00b7 ' +
      weaveInfo.name + ' \u00b7 ' + boundaryInfo.name + ' edge \u00b7 ' + palette.name;
    el.footerMode.textContent = weaveInfo.name + ' \u00b7 ' + boundaryInfo.name + ' edge \u00b7 compare';
    const sizeKB = Math.round(currentSvg.length / 1024);
    el.exportSize.textContent =
      'SVG ' + sizeKB + ' KB \u00b7 ' + rules.length + ' cloths \u00b7 ' +
      (isThreaded() ? 'continuous threads' : '2 tiles');
    syncControls();
    writeHash();
  }

  /*
   * The reader. The loom weaves a rule into crossings; the reader runs the
   * other way: it takes crossings — generated, painted by hand, or worn
   * away — and reports which of the 256 elementary rules still explains
   * them. Scoring is cheap enough to repeat after every stroke, so the
   * ranking visibly collapses as the cloth is damaged.
   */
  const READ_CELL = 12;
  const READ_PAD = 18;

  const reader = {
    key: null,
    weave: null,
    results: null,
    best: null,
    drawing: false,
    lastCell: null,
    frame: 0
  };

  // Everything that decides what the reader cloth *is*. Palette is absent on
  // purpose: recolouring must not throw away a half-painted draft.
  function readerKey() {
    return [state.rule, state.seedMode, state.seed, state.weave, state.boundary].join('/');
  }

  function reweaveReader() {
    const cloth = W.generateCloth({
      width: WIDTH,
      height: HEIGHT,
      rule: state.rule,
      seedMode: state.seedMode,
      seed: state.seed,
      weave: state.weave,
      boundary: state.boundary
    });
    reader.weave = W.weaveMatrix(cloth, state.weave);
    reader.key = readerKey();
  }

  function readerCloth(rows) {
    return {
      width: WIDTH,
      height: HEIGHT,
      rule: reader.best ? reader.best.rule : state.rule,
      seedMode: 'painted',
      seed: 0,
      boundary: state.boundary,
      weave: state.weave,
      rows: rows
    };
  }

  function drawReader() {
    const canvas = el.readerCanvas;
    const ctx = canvas.getContext('2d');
    const palette = W.PALETTES[state.palette];
    const cell = READ_CELL;
    const pad = READ_PAD;
    const clothW = WIDTH * cell;
    const clothH = HEIGHT * cell;
    const thread = cell * 0.5;

    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Warp ends first: one unbroken vertical bar per column.
    ctx.fillStyle = palette.warp;
    for (let x = 0; x < WIDTH; x++) {
      ctx.fillRect(pad + x * cell + cell * 0.25, pad, thread, clothH);
    }

    // Then the weft rides over wherever the crossing says it does. Merging
    // runs keeps long floats to a single fill, as in the threaded SVG.
    ctx.fillStyle = palette.weft;
    for (let y = 0; y < HEIGHT; y++) {
      const yy = pad + y * cell + cell * 0.25;
      let run = -1;
      for (let x = 0; x <= WIDTH; x++) {
        const onTop = x < WIDTH && reader.weave[y][x] === 0;
        if (onTop && run < 0) run = x;
        if (!onTop && run >= 0) {
          ctx.fillRect(pad + run * cell, yy, (x - run) * cell, thread);
          run = -1;
        }
      }
    }

    // A faint grid so a stroke can be aimed at a single crossing.
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= WIDTH; x++) {
      ctx.moveTo(pad + x * cell + 0.5, pad);
      ctx.lineTo(pad + x * cell + 0.5, pad + clothH);
    }
    for (let y = 0; y <= HEIGHT; y++) {
      ctx.moveTo(pad, pad + y * cell + 0.5);
      ctx.lineTo(pad + clothW, pad + y * cell + 0.5);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.strokeRect(pad - 0.5, pad - 0.5, clothW + 1, clothH + 1);
  }

  /*
   * The eight rule bits as this cloth votes them, read straight from the
   * transition histogram. A bit is decided by strict majority (contested when
   * the minority is non-zero), tied when zeros and ones balance, or absent.
   * Every tied or absent bit is undecided, and fits = 2^undecided exactly.
   */
  function renderReaderVotes() {
    const v = reader.votes;
    const parts = [];
    parts.push(
      '<div class="votes-head">' +
      '<span class="votes-title">Rule bits the cloth votes</span>' +
      '<span class="votes-law" title="A tied or absent bit may take either value without losing a match, so the number of rules tying for the best score is 2 to the power of the undecided bits.">' +
      'fits = 2<sup>' + v.undecided + '</sup> = ' + v.fits + '</span>' +
      '</div><div class="vote-chips">'
    );
    for (let i = 7; i >= 0; i--) {
      const vote = v.votes[i];
      const loomBit = (state.rule >> i) & 1;
      const total = vote.zeros + vote.ones;
      const zPct = total ? (vote.zeros / total) * 100 : 50;
      let label;
      let cls;
      let tip;
      if (vote.state === 'decided') {
        label = String(vote.bit);
        cls = 'decided bit-' + vote.bit + (vote.minority > 0 ? ' contested' : '') + (vote.bit !== loomBit ? ' differs' : '');
        tip = vote.pattern + ': ' + vote.zeros + ' zero' + (vote.zeros === 1 ? '' : 's') + ' vs ' +
          vote.ones + ' one' + (vote.ones === 1 ? '' : 's') + ' \u2014 calls ' + vote.bit +
          (vote.minority > 0 ? ' (contested by ' + vote.minority + ')' : ' (unanimous)');
      } else if (vote.state === 'tied') {
        label = '?';
        cls = 'tied';
        tip = vote.pattern + ': tied ' + vote.zeros + ' to ' + vote.ones + ' \u2014 no majority';
      } else {
        label = '\u00b7';
        cls = 'absent';
        tip = vote.pattern + ': never occurs in this cloth';
      }
      tip += '; the loom\u2019s Rule ' + state.rule + ' has bit ' + loomBit + '.';
      parts.push(
        '<div class="vote-chip ' + cls + '" title="' + tip + '">' +
        '<span class="vote-pattern">' + vote.pattern + '</span>' +
        '<span class="vote-bit">' + label + '</span>' +
        '<span class="vote-split" aria-hidden="true">' +
        (total ? '<i class="z" style="width:' + zPct.toFixed(1) + '%"></i><i class="o" style="width:' + (100 - zPct).toFixed(1) + '%"></i>' : '') +
        '</span>' +
        '<span class="vote-count">' + (total ? vote.zeros + '\u00b7' + vote.ones : '\u2014') + '</span>' +
        '</div>'
      );
    }
    parts.push(
      '</div><p class="votes-caption">' +
      v.decided + ' decided (' + v.contested + ' contested) \u00b7 ' + v.tied + ' tied \u00b7 ' + v.absent + ' absent' +
      ' \u2014 each chip is one 3-cell neighbourhood; the split is zeros vs ones across all transitions.</p>'
    );
    el.readerVotes.innerHTML = parts.join('');
  }

  function updateReaderPanel() {
    const results = reader.results;
    const top = results[0];
    const votes = reader.votes;
    let ties = 0;
    for (let i = 0; i < results.length && results[i].matches === top.matches; i++) ties += 1;
    renderReaderVotes();

    el.readerRules.textContent = '';
    results.slice(0, 8).forEach(function (r, i) {
      const line = document.createElement('div');
      line.className = 'rule-line' +
        (i === 0 ? ' is-best' : '') +
        (r.rule === state.rule ? ' is-source' : '');

      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = 'Rule ' + r.rule;

      const bar = document.createElement('span');
      bar.className = 'bar';
      const fill = document.createElement('i');
      fill.style.width = (r.score * 100).toFixed(2) + '%';
      bar.append(fill);

      const pct = document.createElement('span');
      pct.className = 'pct';
      pct.textContent = (r.score * 100).toFixed(1) + '%';

      line.append(name, bar, pct);
      el.readerRules.append(line);
    });

    const boundaryInfo = W.BOUNDARIES[state.boundary];
    el.readerSummary.textContent = '';
    const strong = document.createElement('strong');
    strong.textContent = 'Best fit: Rule ' + top.rule;
    const rest = document.createElement('span');
    rest.textContent = ' \u2014 ' + (top.score * 100).toFixed(1) + '% of ' +
      top.total.toLocaleString('en-US') + ' transitions agree, assuming the ' +
      boundaryInfo.name.toLowerCase() + ' edge.';
    el.readerSummary.append(strong, rest);
    if (ties > 1) {
      el.readerSummary.append(' ' + ties + ' rules tie for the best score: fits = 2^' + votes.undecided +
        ' because ' + votes.undecided + ' of the 8 rule bits ' + (votes.undecided === 1 ? 'is' : 'are') + ' undecided (' +
        votes.tied + ' tied, ' + votes.absent + ' absent' +
        (votes.contested ? '; ' + votes.contested + ' more ' + (votes.contested === 1 ? 'is' : 'are') + ' contested but decided' : '') +
        '). A tied or absent bit never constrains the rule.');
    } else if (votes.contested > 0) {
      el.readerSummary.append(' One rule leads outright: all 8 rule bits hold a majority, ' +
        votes.contested + ' of them against dissent (contested bits).');
    } else {
      el.readerSummary.append(' Every rule bit is unanimous, so the cloth names exactly one rule.');
    }
    if (top.rule !== state.rule) {
      el.readerSummary.append(' The loom\u2019s Rule ' + state.rule + ' has fallen to ' +
        (results.find(function (r) { return r.rule === state.rule; }).score * 100).toFixed(1) + '%.');
    }
  }

  function readCloth() {
    if (!reader.weave || reader.key !== readerKey()) reweaveReader();
    const rows = W.rowsFromWeave(reader.weave, state.weave);
    reader.results = W.inferRules({
      width: WIDTH,
      height: HEIGHT,
      rows: rows,
      boundary: state.boundary
    });
    reader.votes = W.ruleVotes({
      width: WIDTH,
      height: HEIGHT,
      rows: rows,
      boundary: state.boundary
    }, { boundary: state.boundary });
    reader.best = reader.results[0];
    currentCloth = readerCloth(rows);
    currentSvg = null; // built on demand: a stroke should not cost 150 KB

    drawReader();
    updateReaderPanel();

    const palette = W.PALETTES[state.palette];
    const boundaryInfo = W.BOUNDARIES[state.boundary];
    const weaveInfo = W.WEAVES[state.weave];
    el.caption.textContent =
      'Reading \u00b7 best fit Rule ' + reader.best.rule + ' \u00b7 ' +
      (reader.best.score * 100).toFixed(1) + '% \u00b7 ' + weaveInfo.name +
      ' ground \u00b7 ' + boundaryInfo.name.toLowerCase() + ' edge assumed \u00b7 ' + palette.name;
    el.footerMode.textContent = 'reading \u00b7 ' + boundaryInfo.name.toLowerCase() + ' edge';
    el.exportSize.textContent =
      (WIDTH * HEIGHT).toLocaleString('en-US') + ' crossings \u00b7 painted \u00b7 export on save';
    syncControls();
    writeHash();
  }

  // Re-run the inference once per animation frame, no matter how many
  // crossings a drag flipped in the meantime.
  function scheduleRead() {
    if (reader.frame) return;
    reader.frame = window.requestAnimationFrame(function () {
      reader.frame = 0;
      if (state.view === 'read') readCloth();
    });
  }

  function renderReader() {
    if (!reader.weave || reader.key !== readerKey()) reweaveReader();
    readCloth();
  }

  function readerCellAt(evt) {
    const canvas = el.readerCanvas;
    const rect = canvas.getBoundingClientRect();
    const px = (evt.clientX - rect.left) * (canvas.width / rect.width);
    const py = (evt.clientY - rect.top) * (canvas.height / rect.height);
    const x = Math.floor((px - READ_PAD) / READ_CELL);
    const y = Math.floor((py - READ_PAD) / READ_CELL);
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return null;
    return { x: x, y: y };
  }

  function flipCrossing(cell) {
    reader.weave[cell.y][cell.x] ^= 1;
    drawReader();
    scheduleRead();
  }

  function wearReader(fraction) {
    const flips = Math.round(WIDTH * HEIGHT * fraction);
    for (let i = 0; i < flips; i++) {
      const x = Math.floor(Math.random() * WIDTH);
      const y = Math.floor(Math.random() * HEIGHT);
      reader.weave[y][x] ^= 1;
    }
    drawReader();
    scheduleRead();
  }

  function bareReader() {
    const ground = W.WEAVES[state.weave].base;
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) reader.weave[y][x] = ground(x, y) ? 1 : 0;
    }
    drawReader();
    scheduleRead();
  }

  el.readerCanvas.addEventListener('pointerdown', function (evt) {
    if (state.view !== 'read') return;
    evt.preventDefault();
    const cell = readerCellAt(evt);
    if (!cell) return;
    try { el.readerCanvas.setPointerCapture(evt.pointerId); } catch (err) { /* optional */ }
    reader.drawing = true;
    reader.lastCell = cell;
    flipCrossing(cell);
  });

  el.readerCanvas.addEventListener('pointermove', function (evt) {
    if (!reader.drawing) return;
    const cell = readerCellAt(evt);
    if (!cell) return;
    if (reader.lastCell && cell.x === reader.lastCell.x && cell.y === reader.lastCell.y) return;
    reader.lastCell = cell;
    flipCrossing(cell);
  });

  function stopDrawing() {
    reader.drawing = false;
    reader.lastCell = null;
    scheduleRead();
  }

  el.readerCanvas.addEventListener('pointerup', stopDrawing);
  el.readerCanvas.addEventListener('pointercancel', stopDrawing);

  el.readerReset.addEventListener('click', function () {
    reweaveReader();
    drawReader();
    scheduleRead();
  });

  el.readerWear.addEventListener('click', function () { wearReader(0.02); });
  el.readerWearHard.addEventListener('click', function () { wearReader(0.08); });
  el.readerClear.addEventListener('click', bareReader);

  /*
   * The atlas. Every one of the 256 rules woven from the same seed row, ground
   * and edge, laid out as a contact sheet on one canvas. The sheet is drawn
   * into an offscreen canvas once per configuration and blitted on hover, so
   * moving over 256 tiles costs a single drawImage rather than a reweave. Each
   * tile carries a hairline bar for its lit density, and the caption reports
   * how many rules explain the tile perfectly — a cloth that never shows a
   * neighbourhood never names the rule that made it.
   */
  const ATLAS_COLS = 16;
  const ATLAS_ROWS = 16;
  const ATLAS_W = 41;
  const ATLAS_H = 25;
  const ATLAS_CELL = 4;
  const ATLAS_PAD = 6;
  const ATLAS_GAP = 6;
  const ATLAS_LABEL = 23;
  const ATLAS_MARGIN = 10;

  const atlas = { key: null, base: null, metrics: null, hover: -1 };

  function atlasKey() {
    return [state.seedMode, state.seed, state.weave, state.boundary, state.palette].join('/');
  }

  function atlasTile() {
    const clothW = ATLAS_W * ATLAS_CELL;
    const clothH = ATLAS_H * ATLAS_CELL;
    return {
      clothW: clothW,
      clothH: clothH,
      w: ATLAS_PAD * 2 + clothW,
      h: ATLAS_PAD * 2 + clothH + ATLAS_LABEL,
      pitchX: ATLAS_PAD * 2 + clothW + ATLAS_GAP,
      pitchY: ATLAS_PAD * 2 + clothH + ATLAS_LABEL + ATLAS_GAP
    };
  }

  function drawAtlasTile(ctx, ox, oy, cloth, profile, palette, tile) {
    const weave = W.weaveMatrix(cloth, state.weave);
    const thread = ATLAS_CELL * 0.5;
    const inset = ATLAS_CELL * 0.25;
    const x0 = ox + ATLAS_PAD;
    const y0 = oy + ATLAS_PAD;

    ctx.fillStyle = palette.bg;
    ctx.fillRect(ox, oy, tile.w, tile.h);

    ctx.fillStyle = palette.warp;
    for (let x = 0; x < ATLAS_W; x++) {
      ctx.fillRect(x0 + x * ATLAS_CELL + inset, y0, thread, tile.clothH);
    }

    ctx.fillStyle = palette.weft;
    for (let y = 0; y < ATLAS_H; y++) {
      const yy = y0 + y * ATLAS_CELL + inset;
      let run = -1;
      for (let x = 0; x <= ATLAS_W; x++) {
        const onTop = x < ATLAS_W && weave[y][x] === 0;
        if (onTop && run < 0) run = x;
        if (!onTop && run >= 0) {
          ctx.fillRect(x0 + run * ATLAS_CELL, yy, (x - run) * ATLAS_CELL, thread);
          run = -1;
        }
      }
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 - 0.5, y0 - 0.5, tile.clothW + 1, tile.clothH + 1);

    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = profile.silent ? 'rgba(235,228,213,0.5)' : 'rgba(235,228,213,0.78)';
    ctx.fillText(String(cloth.rule), ox + tile.w / 2, y0 + tile.clothH + 12);

    // Lit density as a hairline under the label: the sheet doubles as a chart.
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = palette.weft;
    ctx.fillRect(x0, y0 + tile.clothH + 16, Math.round(profile.density * tile.clothW), 3);
    ctx.globalAlpha = 1;
  }

  function buildAtlas() {
    const key = atlasKey();
    if (atlas.key === key && atlas.base) return;

    const tile = atlasTile();
    const palette = W.PALETTES[state.palette];
    const base = document.createElement('canvas');
    base.width = ATLAS_MARGIN * 2 + ATLAS_COLS * tile.pitchX - ATLAS_GAP;
    base.height = ATLAS_MARGIN * 2 + ATLAS_ROWS * tile.pitchY - ATLAS_GAP;
    const ctx = base.getContext('2d');
    ctx.fillStyle = '#0d1218';
    ctx.fillRect(0, 0, base.width, base.height);

    const metrics = [];
    for (let rule = 0; rule < 256; rule++) {
      const cloth = W.generateCloth({
        width: ATLAS_W,
        height: ATLAS_H,
        rule: rule,
        seedMode: state.seedMode,
        seed: state.seed,
        weave: state.weave,
        boundary: state.boundary
      });
      const profile = W.clothProfile(cloth);
      metrics[rule] = profile;
      const col = rule % ATLAS_COLS;
      const row = Math.floor(rule / ATLAS_COLS);
      drawAtlasTile(
        ctx,
        ATLAS_MARGIN + col * tile.pitchX,
        ATLAS_MARGIN + row * tile.pitchY,
        cloth,
        profile,
        palette,
        tile
      );
    }

    atlas.key = key;
    atlas.base = base;
    atlas.metrics = metrics;
  }

  function paintAtlas() {
    if (!atlas.base) return;
    const canvas = el.atlasCanvas;
    if (canvas.width !== atlas.base.width || canvas.height !== atlas.base.height) {
      canvas.width = atlas.base.width;
      canvas.height = atlas.base.height;
    }
    const ctx = canvas.getContext('2d');
    ctx.drawImage(atlas.base, 0, 0);
    if (atlas.hover >= 0) {
      const tile = atlasTile();
      const cols = atlas.cols || ATLAS_COLS;
      const rows = atlas.rows || ATLAS_ROWS;
      const ox = ATLAS_MARGIN + (atlas.hover % cols) * tile.pitchX;
      const oy = ATLAS_MARGIN + Math.floor(atlas.hover / cols) * tile.pitchY;
      ctx.fillStyle = 'rgba(226,166,74,0.16)';
      ctx.fillRect(ox + ATLAS_PAD, oy + ATLAS_PAD, tile.clothW, tile.clothH);
      ctx.strokeStyle = '#e2a64a';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox - 1, oy - 1, tile.w + 2, tile.h + 2);
    }
  }

  function updateAtlasCaption() {
    const palette = W.PALETTES[state.palette];
    const weaveInfo = W.WEAVES[state.weave];
    const boundaryInfo = W.BOUNDARIES[state.boundary];

    if (atlas.hover >= 0 && atlas.metrics) {
      const m = atlas.metrics[atlas.hover];
      el.caption.textContent =
        'Rule ' + m.rule + ' · ' + W.formatRuleBits(m.rule) + ' · ' +
        (m.density * 100).toFixed(1) + '% lit · ' +
        (m.silent
          ? m.fits + ' rules explain this cloth equally well'
          : 'this cloth names only Rule ' + m.rule) +
        ' · ' + weaveInfo.name + ' · ' + currentSeedLabel();
    } else {
      el.caption.textContent =
        'Atlas · 256 rules · ' + ATLAS_W + ' × ' + ATLAS_H + ' each · ' + currentSeedLabel() +
        ' · ' + weaveInfo.name + ' · ' + boundaryInfo.name + ' edge · ' + palette.name;
    }

    el.footerMode.textContent = 'atlas · 256 rules';
    const silent = atlas.metrics
      ? atlas.metrics.filter(function (m) { return m.silent; }).length
      : 0;
    el.exportSize.textContent =
      (atlas.base ? atlas.base.width + ' × ' + atlas.base.height + ' px · ' : '') +
      silent + ' of 256 cloths fail to name their own rule';
  }

  function renderAtlas() {
    buildAtlas();
    // The rule slider still works in this view: the highlight follows it —
    // and scrolls into view, otherwise the sheet is 16 columns wide and the
    // marked tile sits off-screen.
    atlas.hover = state.rule;
    paintAtlas();
    updateAtlasCaption();
    scrollAtlasIntoView();
    syncControls();
    writeHash();
  }

  /*
   * Atlas fit-width mode: computes the maximum number of columns that fit
   * within the atlas frame, so the highlighted rule stays in view without
   * horizontal scrolling. Fewer rules are shown at once with the same tile
   * detail zoom on hover.
   */
  function renderAtlasFit() {
    buildAtlas();
    const frame = el.atlasFrame;
    const tile = atlasTile();
    // Available width inside the margin Guthrie: subtract margins and gap
    const effectiveWidth = frame.clientWidth - ATLAS_MARGIN * 2 - ATLAS_GAP;
    // Each column takes pitchX pixels (pad*2 + weave width + gap)
    const colWidth = tile.pitchX;
    const cols = Math.max(1, Math.floor(effectiveWidth / colWidth));
    const rows = Math.ceil(256 / cols);

    // Recompute the base canvas size to match the new grid.
    const base = document.createElement('canvas');
    const pitchX = ATLAS_PAD * 2 + tile.w + ATLAS_GAP;
    const pitchY = ATLAS_PAD * 2 + tile.h + ATLAS_LABEL + ATLAS_GAP;
    base.width = ATLAS_MARGIN * 2 + cols * pitchX - ATLAS_GAP;
    base.height = ATLAS_MARGIN * 2 + rows * pitchY - ATLAS_GAP;
    const ctx = base.getContext('2d');
    ctx.fillStyle = '#0d1218';
    ctx.fillRect(0, 0, base.width, base.height);

    const metrics = [];
    for (let rule = 0; rule < 256; rule++) {
      const cloth = W.generateCloth({
        width: ATLAS_W,
        height: ATLAS_H,
        rule: rule,
        seedMode: state.seedMode,
        seed: state.seed,
        weave: state.weave,
        boundary: state.boundary
      });
      const profile = W.clothProfile(cloth);
      metrics[rule] = profile;
      const col = rule % cols;
      const row = Math.floor(rule / cols);
      const ox = ATLAS_MARGIN + col * pitchX;
      const oy = ATLAS_MARGIN + row * pitchY;
      drawAtlasTile(
        ctx, ox, oy, cloth, profile, W.PALETTES[state.palette], tile
      );
    }

    atlas.hover = state.rule;
    // Highlight the current rule's tile.
    const currentCol = state.rule % cols;
    const currentRow = Math.floor(state.rule / cols);
    const currentPox = ATLAS_MARGIN + currentCol * pitchX;
    const currentPoy = ATLAS_MARGIN + currentRow * pitchY;
    paintAtlas(); // re-paint on the existing canvas? No, we already drew to base.
    // Actually, we need to blit the base onto the atlas canvas.
    // The existing paintAtlas uses atlas.base; let's set it.
    atlas.base = base;
    paintAtlas();
    updateAtlasCaption();
    // Adjust scroll position so the highlighted tile is visible.
    const ox = ATLAS_MARGIN + currentCol * pitchX;
    const oy = ATLAS_MARGIN + currentRow * pitchY;
    if (ox < frame.scrollLeft) frame.scrollLeft = Math.max(0, ox - 8);
    else if (ox + pitchX > frame.scrollLeft + frame.clientWidth) {
      frame.scrollLeft = ox + pitchX - frame.clientWidth + 8;
    }
    if (oy < frame.scrollTop) frame.scrollTop = Math.max(0, oy - 8);
    else if (oy + pitchY > frame.scrollTop + frame.clientHeight) {
      frame.scrollTop = oy + pitchY - frame.clientHeight + 8;
    }
    syncControls();
    writeHash();
  }

  function atlasCellAt(evt) {
    const canvas = el.atlasCanvas;
    const rect = canvas.getBoundingClientRect();
    const scale = rect.width ? canvas.width / rect.width : 1;
    const px = (evt.clientX - rect.left) * scale;
    const py = (evt.clientY - rect.top) * scale;
    const tile = atlasTile();
    const col = Math.floor((px - ATLAS_MARGIN) / tile.pitchX);
    const row = Math.floor((py - ATLAS_MARGIN) / tile.pitchY);
    if (col < 0 || col >= ATLAS_COLS || row < 0 || row >= ATLAS_ROWS) return -1;
    const inX = px - ATLAS_MARGIN - col * tile.pitchX;
    const inY = py - ATLAS_MARGIN - row * tile.pitchY;
    if (inX >= tile.w || inY >= tile.h) return -1;
    return row * ATLAS_COLS + col;
  }

  function setAtlasHover(rule) {
    if (rule < 0 || rule > 255) return;
    if (atlas.hover === rule) return;
    atlas.hover = rule;
    paintAtlas();
    updateAtlasCaption();
  }

  function scrollAtlasIntoView() {
    const frame = el.atlasFrame;
    const tile = atlasTile();
    const ox = ATLAS_MARGIN + (atlas.hover % ATLAS_COLS) * tile.pitchX;
    const oy = ATLAS_MARGIN + Math.floor(atlas.hover / ATLAS_COLS) * tile.pitchY;
    if (ox < frame.scrollLeft) frame.scrollLeft = Math.max(0, ox - 8);
    else if (ox + tile.w > frame.scrollLeft + frame.clientWidth) {
      frame.scrollLeft = ox + tile.w - frame.clientWidth + 8;
    }
    if (oy < frame.scrollTop) frame.scrollTop = Math.max(0, oy - 8);
    else if (oy + tile.h > frame.scrollTop + frame.clientHeight) {
      frame.scrollTop = oy + tile.h - frame.clientHeight + 8;
    }
  }

  function weaveRule(rule) {
    state.rule = clampRule(rule);
    state.view = 'weave';
    atlas.hover = state.rule;
    syncRadios('view', 'weave');
    render();
  }

  el.atlasCanvas.addEventListener('mousemove', function (evt) {
    if (state.view !== 'atlas') return;
    setAtlasHover(atlasCellAt(evt));
  });

  el.atlasCanvas.addEventListener('mouseleave', function () {
    if (state.view !== 'atlas') return;
    setAtlasHover(-1);
  });

  el.atlasCanvas.addEventListener('click', function (evt) {
    if (state.view !== 'atlas') return;
    const rule = atlasCellAt(evt);
    if (rule >= 0) weaveRule(rule);
  });

  el.atlasCanvas.addEventListener('keydown', function (evt) {
    if (state.view !== 'atlas') return;
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '];
    if (keys.indexOf(evt.key) === -1) return;
    evt.preventDefault();
    if (evt.key === 'Enter' || evt.key === ' ') {
      if (atlas.hover >= 0) weaveRule(atlas.hover);
      return;
    }
    let next = atlas.hover < 0 ? state.rule : atlas.hover;
    if (evt.key === 'ArrowLeft') next = next % ATLAS_COLS === 0 ? next : next - 1;
    else if (evt.key === 'ArrowRight') next = next % ATLAS_COLS === ATLAS_COLS - 1 ? next : next + 1;
    else if (evt.key === 'ArrowUp') next = Math.max(0, next - ATLAS_COLS);
    else next = Math.min(255, next + ATLAS_COLS);
    setAtlasHover(next);
    scrollAtlasIntoView();
  });

  function downloadUrl(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  el.saveAtlas.addEventListener('click', function () {
    buildAtlas();
    const filename = 'weftwise-atlas-' + state.seedMode + '-' + state.weave + '-' +
      state.boundary + '-' + state.palette + '.png';
    if (typeof atlas.base.toBlob === 'function') {
      atlas.base.toBlob(function (blob) {
        if (blob) downloadUrl(URL.createObjectURL(blob), filename);
      }, 'image/png');
    } else {
      downloadUrl(atlas.base.toDataURL('image/png'), filename);
    }
  });

  function download(text, type, filename) {
    const blob = new Blob([text], { type: type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  el.range.addEventListener('input', function () {
    state.rule = clampRule(el.range.value);
    el.readout.textContent = 'Rule ' + state.rule;
    el.bits.textContent = W.formatRuleBits(state.rule);
    scheduleRender();
  });

  el.number.addEventListener('change', function () {
    setRule(el.number.value);
  });

  el.prev.addEventListener('click', function () {
    setRule(state.rule - 1);
  });

  el.next.addEventListener('click', function () {
    setRule(state.rule + 1);
  });

  el.seedMode.addEventListener('change', function () {
    state.seedMode = el.seedMode.value;
    render();
  });

  el.seedNumber.addEventListener('change', function () {
    state.seed = normalizeSeed(el.seedNumber.value);
    render();
  });

  el.proofSeed.addEventListener('change', function () {
    proofSeed = el.proofSeed.value;
    render();
  });

  el.shuffle.addEventListener('click', function () {
    state.rule = Math.floor(Math.random() * 256);
    if (state.seedMode === 'noise') {
      state.seed = Math.floor(Math.random() * 1000000);
    } else if (Math.random() < 0.35) {
      state.seedMode = SEED_MODES[Math.floor(Math.random() * SEED_MODES.length)];
      if (state.seedMode === 'noise') {
        state.seed = Math.floor(Math.random() * 1000000) || 1;
      }
    }
    render();
  });

  el.saveSvg.addEventListener('click', function () {
    const svg = currentSvg || (currentCloth ? buildSvg(currentCloth) : '');
    if (!svg) return;
    const modeTag = (state.view === 'read' ? 'read-' : '') + (isThreaded() ? 'threaded' : 'stamped');
    download(
      svg,
      'image/svg+xml;charset=utf-8',
      'weftwise-rule-' + (currentCloth ? currentCloth.rule : state.rule) + '-' + state.weave +
        '-' + state.palette + '-' + modeTag + '.svg'
    );
  });

  el.saveWif.addEventListener('click', function () {
    if (!currentCloth) return;
    const wif = W.renderWIF(currentCloth, { palette: state.palette });
    download(
      wif,
      'text/plain;charset=utf-8',
      'weftwise-rule-' + (currentCloth ? currentCloth.rule : state.rule) + '-' + state.weave + '-' + state.palette + '.wif'
    );
  });

  window.addEventListener('hashchange', function () {
    Object.assign(state, readHash());
    compareState.rules = state.compare ? new Set(state.compare) : null;
    syncRadios('palette', state.palette);
    syncRadios('weave', state.weave);
    syncRadios('boundary', state.boundary);
    syncRadios('render-mode', state.renderMode);
    syncRadios('view', state.view);
    syncCompareChecks();
    render();
  });

  buildPaletteOptions();
  buildSeg(el.weaves, Object.keys(W.WEAVES), W.WEAVES, state.weave, 'weave', 'weave');
  buildSeg(el.boundaries, Object.keys(W.BOUNDARIES), W.BOUNDARIES, state.boundary, 'boundary', 'boundary');
  // Build rendering mode toggle (stamped tiles vs threaded paths)
  function buildRenderModeToggle(container) {
    const modeNames = [
      { key: 'stamped', name: 'Stamped Tiles', desc: 'Per-crossing under/top/highlight rectangles' },
      { key: 'threaded', name: 'Threaded Paths', desc: 'One path per thread; weft segments painted only where on top' }
    ];
    modeNames.forEach(function (mode) {
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'render-mode';
      input.value = mode.key;
      input.checked = state.renderMode === mode.key;
      input.addEventListener('change', function () {
        if (input.checked) {
          state.renderMode = mode.key;
          render();
        }
      });
      const label = document.createElement('label');
      label.className = 'seg-option';
      label.title = mode.desc;
      const text = document.createElement('span');
      text.textContent = mode.name;
      label.append(input, text);
      container.append(label);
    });
  }

  // Build compare rule checkboxes (fixed set of interesting rules)
  const compareInfo = {
    '30': { name: 'Rule 30', note: 'chaotic, classic Sierpinski' },
    '90': { name: 'Rule 90', note: 'Sierpinski triangle' },
    '110': { name: 'Rule 110', note: 'complex, class 4' },
    '18': { name: 'Rule 18', note: 'pattern, void-like' },
    '60': { name: 'Rule 60', note: 'Sierpinski variant' },
    '170': { name: 'Rule 170', note: 'alternating, mirror' }
  };
  const compareKeys = Object.keys(compareInfo);
  buildCompareSeg(el.compareRules, compareKeys, compareInfo);
  buildRenderModeToggle(el.renderMode);
  buildSeg(el.viewMode, ['weave', 'read', 'atlas', 'atlas-fit', 'minimal'], {
    weave: { name: 'Weave', note: 'Spin the selected rule into a cloth' },
    read: { name: 'Read', note: 'Flip crossings by hand and see which rule explains them' },
    atlas: { name: 'Atlas', note: 'All 256 rules woven side by side; click a tile to weave it' },
    'atlas-fit': { name: 'Atlas Fit', note: 'Fewer larger rules; highlights stay in view' },
    minimal: { name: 'Minimum', note: 'The smallest 8 x 2 cloth that identifies any rule with certainty' }
  }, state.view, 'view', 'view');
  render();
})();
