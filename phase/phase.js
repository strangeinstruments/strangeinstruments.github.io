/*
 * Phase — interference cloth from thread phases.
 * No dependencies. Works in the browser (window.Phase) and Node (CommonJS).
 *
 * Every warp end and every weft pick carries a phase angle. At each crossing
 * (x, y) the thread whose phase leans farther toward the surface comes on top,
 * so the cloth is a pure interference pattern of two phase fields: no
 * automaton, no random seed, just deterministic phase relationships.
 *
 * Fields: ramp (phase climbs linearly), sine (phase oscillates), blocks
 * (phase flips between 0 and pi in bands), constant (uniform phase).
 * Crossing rule: warp on top when cos(warpPhase - weftPhase) > threshold;
 * threshold tunes float length from balanced plain weave (0) to long floats.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Phase = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '1.0.0';
  const TAU = 2 * Math.PI;
  const PI = Math.PI;

  const PALETTES = Object.freeze({
    indigo: Object.freeze({
      name: 'Indigo & Saffron',
      bg: '#101722',
      warp: '#4f80b8',
      weft: '#e2a64a',
      ink: '#efe7d4'
    }),
    moss: Object.freeze({
      name: 'Moss & Clay',
      bg: '#141811',
      warp: '#7e9a58',
      weft: '#cc7651',
      ink: '#eee7d4'
    }),
    dusk: Object.freeze({
      name: 'Dusk & Coral',
      bg: '#17121d',
      warp: '#9070b5',
      weft: '#ed8273',
      ink: '#f2e5da'
    }),
    bone: Object.freeze({
      name: 'Bone & Slate',
      bg: '#171918',
      warp: '#d6cfbf',
      weft: '#5b6763',
      ink: '#e7e1d3'
    })
  });

  /*
   * Normalize a phase to [0, TAU).
   */
  function norm(p) {
    return ((p % TAU) + TAU) % TAU;
  }

  // Default parameters per field, keyed by field name.
  const FIELD_DEFAULTS = Object.freeze({
    ramp: Object.freeze({ cycles: 1, offset: 0 }),
    sine: Object.freeze({ cycles: 1, offset: 0, amplitude: PI / 2 }),
    blocks: Object.freeze({ blocks: 2, offset: 0 }),
    constant: Object.freeze({ value: 0 })
  });

  function assertField(key) {
    if (!FIELDS[key]) throw new Error('Unknown phase field: ' + key);
    return FIELDS[key];
  }

  function assertThreshold(t) {
    const n = Number(t);
    if (!isFinite(n) || n < -1 || n > 1) {
      throw new RangeError('threshold must be between -1 and 1');
    }
    return n;
  }

  /*
   * Phase fields. Each returns a Float64Array of length n holding phases in
   * [0, TAU). `p` is the parameter object; missing members fall back to the
   * field's defaults so a field can be called with just a width.
   */
  const FIELDS = Object.freeze({
    ramp: Object.freeze({
      key: 'ramp',
      name: 'Ramp',
      note: 'phase climbs linearly across the thread',
      fn: function (n, p) {
        const o = Object.assign({}, FIELD_DEFAULTS.ramp, p || {});
        const out = new Float64Array(n);
        for (let i = 0; i < n; i++) out[i] = norm(o.offset + TAU * o.cycles * i / n);
        return out;
      }
    }),
    sine: Object.freeze({
      key: 'sine',
      name: 'Sine',
      note: 'phase oscillates, producing waves',
      fn: function (n, p) {
        const o = Object.assign({}, FIELD_DEFAULTS.sine, p || {});
        const out = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          out[i] = norm(o.offset + o.amplitude * Math.sin(TAU * o.cycles * i / n));
        }
        return out;
      }
    }),
    blocks: Object.freeze({
      key: 'blocks',
      name: 'Blocks',
      note: 'phase flips between 0 and pi in equal bands',
      fn: function (n, p) {
        const o = Object.assign({}, FIELD_DEFAULTS.blocks, p || {});
        const out = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          out[i] = norm(o.offset + (Math.floor(i * o.blocks / n) % 2) * PI);
        }
        return out;
      }
    }),
    constant: Object.freeze({
      key: 'constant',
      name: 'Constant',
      note: 'one phase everywhere; a uniform ground weave',
      fn: function (n, p) {
        const o = Object.assign({}, FIELD_DEFAULTS.constant, p || {});
        const out = new Float64Array(n);
        const v = norm(o.value);
        for (let i = 0; i < n; i++) out[i] = v;
        return out;
      }
    })
  });

  /*
   * One crossing. `threshold` in [-1, 1]: warp rides the surface when the
   * cosine of the phase difference clears it. threshold = 0 is balanced
   * plain-weave parity; positive values favour weft floats (longer horizontal
   * runs), negative values favour warp floats.
   */
  function crossing(wp, wf, threshold) {
    return Math.cos(wp - wf) > assertThreshold(threshold === undefined ? 0 : threshold);
  }

  /*
   * The full weave matrix: matrix[y][x] is 1 when the warp is on top at
   * crossing (x, y), 0 when the weft is on top.
   */
  function weaveMatrix(warp, weft, threshold) {
    const thr = assertThreshold(threshold);
    const W = warp.length;
    const H = weft.length;
    const matrix = [];
    for (let y = 0; y < H; y++) {
      const out = new Uint8Array(W);
      const wf = weft[y];
      for (let x = 0; x < W; x++) {
        out[x] = Math.cos(warp[x] - wf) > thr ? 1 : 0;
      }
      matrix.push(out);
    }
    return matrix;
  }

  /*
   * Build a cloth record from two phase fields and a threshold.
   */
  function generateCloth(opts) {
    const o = opts || {};
    const width = Number.isFinite(o.width) ? Math.max(1, Math.round(o.width)) : 64;
    const height = Number.isFinite(o.height) ? Math.max(1, Math.round(o.height)) : 64;
    const warpKey = o.warpField === undefined ? 'ramp' : o.warpField;
    const weftKey = o.weftField === undefined ? 'sine' : o.weftField;
    assertField(warpKey);
    assertField(weftKey);
    const threshold = o.threshold === undefined ? 0 : assertThreshold(o.threshold);
    const warp = FIELDS[warpKey].fn(width, o.warpParams);
    const weft = FIELDS[weftKey].fn(height, o.weftParams);
    const matrix = weaveMatrix(warp, weft, threshold);
    return {
      width: width,
      height: height,
      warpField: warpKey,
      weftField: weftKey,
      warpParams: o.warpParams || {},
      weftParams: o.weftParams || {},
      threshold: threshold,
      warp: warp,
      weft: weft,
      matrix: matrix
    };
  }

  /*
   * Lit density: fraction of crossings where the warp is on top.
   */
  function clothProfile(cloth) {
    if (!cloth || !cloth.matrix) throw new TypeError('cloth with a matrix is required');
    const H = cloth.matrix.length;
    const W = cloth.matrix[0] ? cloth.matrix[0].length : 0;
    let warpOnTop = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) if (cloth.matrix[y][x]) warpOnTop += 1;
    }
    const total = W * H;
    return {
      width: W,
      height: H,
      total: total,
      warpOnTop: warpOnTop,
      density: total ? warpOnTop / total : 0,
      weftDensity: total ? (total - warpOnTop) / total : 0
    };
  }

  function fx(n) {
    return Number(n.toFixed(2));
  }

  /*
   * Continuous thread SVG. One vertical path per warp end (full height) plus
   * one path per weft pick whose subpaths cover only the runs where the weft
   * rides on top (matrix === 0). Painting weft segments over the warps
   * occludes the warp exactly where the weft passes over, so the phase
   * interference appears through the crossings: width + height paths, no
   * per-cell stamps.
   */
  function renderSVG(cloth, options) {
    const opts = options || {};
    const palette = assertPalette(opts.palette || 'indigo');
    const cell = opts.cell === undefined ? 12 : opts.cell;
    if (typeof cell !== 'number' || !isFinite(cell) || cell < 4 || cell > 64) {
      throw new RangeError('cell must be a number from 4 to 64');
    }
    const pad = opts.padding === undefined ? Math.max(12, Math.round(cell * 1.5)) : opts.padding;
    if (typeof pad !== 'number' || !isFinite(pad) || pad < 0) {
      throw new RangeError('padding must be a non-negative number');
    }
    const profile = clothProfile(cloth);
    const W = profile.width;
    const H = profile.height;
    const matrix = cloth.matrix;
    const thread = cell * 0.5;

    const clothW = W * cell;
    const clothH = H * cell;
    const totalW = pad * 2 + clothW;
    const totalH = pad * 2 + clothH;

    const parts = [];
    parts.push(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + fx(totalW) + ' ' + fx(totalH) +
      '" width="' + fx(totalW) + '" height="' + fx(totalH) + '" role="img" aria-labelledby="phase-title phase-desc">'
    );
    parts.push('<title id="phase-title">Phase cloth — ' + cloth.warpField + ' × ' + cloth.weftField + '</title>');
    parts.push(
      '<desc id="phase-desc">A ' + W + ' by ' + H +
      ' cell phase-interference cloth (' + cloth.warpField + ' warp, ' + cloth.weftField +
      ' weft, threshold ' + cloth.threshold + ').</desc>'
    );
    parts.push('<rect width="' + fx(totalW) + '" height="' + fx(totalH) + '" rx="10" fill="' + palette.bg + '"/>');

    // Warp ends: one unbroken vertical path per column.
    for (let x = 0; x < W; x++) {
      const cx = pad + x * cell + cell / 2;
      parts.push(
        '<path d="M ' + fx(cx) + ' ' + fx(pad) + ' L ' + fx(cx) + ' ' + fx(pad + clothH) +
        '" fill="none" stroke="' + palette.warp + '" stroke-width="' + fx(thread) + '"/>'
      );
    }

    // Weft picks: one path per row, subpaths merged over each run of weft-on-top.
    for (let y = 0; y < H; y++) {
      const cy = pad + y * cell + cell / 2;
      let d = '';
      let runStart = -1;
      for (let x = 0; x <= W; x++) {
        const onTop = x < W && matrix[y][x] === 0;
        if (onTop && runStart === -1) runStart = x;
        if (!onTop && runStart !== -1) {
          d += 'M ' + fx(pad + runStart * cell) + ' ' + fx(cy) +
            ' L ' + fx(pad + x * cell) + ' ' + fx(cy) + ' ';
          runStart = -1;
        }
      }
      if (d) {
        parts.push(
          '<path d="' + d.trim() + '" fill="none" stroke="' + palette.weft +
          '" stroke-width="' + fx(thread) + '"/>'
        );
      }
    }

    parts.push(
      '<rect x="' + fx(pad - 5) + '" y="' + fx(pad - 5) + '" width="' + fx(clothW + 10) +
      '" height="' + fx(clothH + 10) + '" rx="5" fill="none" stroke="' + palette.ink +
      '" stroke-opacity="0.28" stroke-width="1"/>'
    );
    parts.push('</svg>');
    return parts.join('\n');
  }

  function assertPalette(key) {
    const palette = PALETTES[key];
    if (!palette) throw new Error('Unknown palette: ' + key);
    return palette;
  }

  return {
    VERSION: VERSION,
    PALETTES: PALETTES,
    FIELDS: FIELDS,
    norm: norm,
    assertField: assertField,
    assertThreshold: assertThreshold,
    crossing: crossing,
    weaveMatrix: weaveMatrix,
    generateCloth: generateCloth,
    clothProfile: clothProfile,
    renderSVG: renderSVG
  };
});
