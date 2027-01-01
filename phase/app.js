(function () {
  'use strict';

  const P = window.Phase;
  const FIELD_ORDER = ['ramp', 'sine', 'blocks', 'constant'];

  // Slider specs per field parameter: { min, max, step, format, label }.
  const PARAM_SPECS = {
    cycles: { min: 0, max: 8, step: 0.25, label: 'cycles' },
    blocks: { min: 1, max: 8, step: 1, label: 'bands' },
    offset: { min: 0, max: Math.PI * 2, step: 0.1, label: 'offset', format: function (v) { return v.toFixed(1); } },
    value: { min: 0, max: Math.PI * 2, step: 0.1, label: 'phase', format: function (v) { return v.toFixed(1); } }
  };

  // Parameter names each field actually uses.
  const FIELD_PARAMS = {
    ramp: ['cycles', 'offset'],
    sine: ['cycles', 'offset'],
    blocks: ['blocks', 'offset'],
    constant: ['value']
  };

  const DEFAULTS = {
    width: 64,
    height: 64,
    warpField: 'ramp',
    weftField: 'sine',
    warpParams: { cycles: 2, offset: 0 },
    weftParams: { cycles: 2, offset: 0 },
    threshold: 0,
    palette: 'indigo'
  };

  function clamp(value, lo, hi) {
    return Math.max(lo, Math.min(hi, value));
  }

  function readHash() {
    const state = Object.assign({}, DEFAULTS);
    state.warpParams = Object.assign({}, DEFAULTS.warpParams);
    state.weftParams = Object.assign({}, DEFAULTS.weftParams);
    try {
      const raw = window.location.hash.replace(/^#/, '');
      if (!raw) return state;
      const params = new URLSearchParams(raw);
      if (params.has('w')) state.width = Math.max(4, Math.min(256, Math.round(Number(params.get('w')) || DEFAULTS.width)));
      if (params.has('h')) state.height = Math.max(4, Math.min(256, Math.round(Number(params.get('h')) || DEFAULTS.height)));
      const hasOwn = Object.prototype.hasOwnProperty;
      if (params.has('wf') && hasOwn.call(P.FIELDS, params.get('wf'))) state.warpField = params.get('wf');
      if (params.has('weft') && hasOwn.call(P.FIELDS, params.get('weft'))) state.weftField = params.get('weft');
      if (params.has('wp')) {
        try { state.warpParams = Object.assign({}, DEFAULTS.warpParams, JSON.parse(decodeURIComponent(params.get('wp')))); } catch (err) { /* keep defaults */ }
      }
      if (params.has('weftp')) {
        try { state.weftParams = Object.assign({}, DEFAULTS.weftParams, JSON.parse(decodeURIComponent(params.get('weftp')))); } catch (err) { /* keep defaults */ }
      }
      if (params.has('t')) state.threshold = Math.max(-1, Math.min(1, Number(params.get('t')) || 0));
      if (params.has('p') && hasOwn.call(P.PALETTES, params.get('p'))) state.palette = params.get('p');
    } catch (err) {
      return Object.assign({}, DEFAULTS);
    }
    return state;
  }

  const state = readHash();

  const el = {
    width: document.getElementById('width'),
    height: document.getElementById('height'),
    warpField: document.getElementById('warp-field'),
    weftField: document.getElementById('weft-field'),
    warpParams: document.getElementById('warp-params'),
    weftParams: document.getElementById('weft-params'),
    threshold: document.getElementById('threshold'),
    thresholdOut: document.getElementById('threshold-out'),
    palettes: document.getElementById('palettes'),
    shuffle: document.getElementById('shuffle'),
    saveSvg: document.getElementById('save-svg'),
    stage: document.getElementById('stage'),
    caption: document.getElementById('caption'),
    exportSize: document.getElementById('export-size'),
    footerSize: document.getElementById('footer-size'),
    footerMode: document.getElementById('footer-mode')
  };

  let queuedFrame = 0;

  function scheduleRender() {
    if (queuedFrame) return;
    queuedFrame = window.requestAnimationFrame(function () {
      queuedFrame = 0;
      render();
    });
  }

  function buildPaletteOptions() {
    Object.keys(P.PALETTES).forEach(function (key) {
      const palette = P.PALETTES[key];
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
      const a = document.createElement('i'); a.style.background = palette.warp;
      const b = document.createElement('i'); b.style.background = palette.weft;
      swatch.append(a, b);
      const name = document.createElement('span');
      name.className = 'palette-name';
      name.textContent = palette.name;
      label.append(input, swatch, name);
      el.palettes.append(label);
    });
  }

  function formatParam(key, value) {
    const spec = PARAM_SPECS[key];
    if (spec && spec.format) return spec.format(value);
    if (key === 'offset' || key === 'value') return Number(value).toFixed(1);
    return Number(value).toFixed(2);
  }

  /*
   * Rebuild the parameter sliders for one field side.
   */
  function buildFieldParams(side, container) {
    container.innerHTML = '';
    const fieldKey = side === 'warp' ? state.warpField : state.weftField;
    const params = side === 'warp' ? state.warpParams : state.weftParams;
    const names = FIELD_PARAMS[fieldKey] || [];
    names.forEach(function (name) {
      const spec = PARAM_SPECS[name];
      const current = Number(params[name] !== undefined ? params[name] : (spec ? spec.min : 0));
      const min = spec.min === undefined ? 0 : spec.min;
      const max = spec.max === undefined ? Math.PI * 2 : spec.max;
      const step = spec.step === undefined ? 0.1 : spec.step;

      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.gap = '8px';
      row.style.width = '100%';

      const label = document.createElement('label');
      label.textContent = spec.label;
      label.style.fontSize = '12px';
      label.style.color = '#9aa3b2';
      label.style.flex = '0 0 34px';

      const out = document.createElement('output');
      out.textContent = formatParam(name, current);
      out.style.fontSize = '12px';
      out.style.color = '#e2a64a';
      out.style.minWidth = '34px';
      out.style.textAlign = 'right';

      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(current);

      input.addEventListener('input', function () {
        const v = Number(input.value);
        params[name] = v;
        out.textContent = formatParam(name, v);
        scheduleRender();
      });

      row.append(label, input, out);
      container.append(row);
    });
  }

  function buildFieldSelects() {
    FIELD_ORDER.forEach(function (key) {
      const field = P.FIELDS[key];
      const o1 = document.createElement('option'); o1.value = key; o1.textContent = field.name;
      o1.selected = key === state.warpField;
      el.warpField.append(o1);
      const o2 = document.createElement('option'); o2.value = key; o2.textContent = field.name;
      o2.selected = key === state.weftField;
      el.weftField.append(o2);
    });
  }

  function syncControls() {
    el.width.value = String(state.width);
    el.height.value = String(state.height);
    el.warpField.value = state.warpField;
    el.weftField.value = state.weftField;
    el.threshold.value = String(state.threshold);
    el.thresholdOut.textContent = state.threshold.toFixed(2);
    buildFieldParams('warp', el.warpParams);
    buildFieldParams('weft', el.weftParams);
  }

  function fieldLabel(key) {
    return P.FIELDS[key].name;
  }

  function currentSeedLabel() {
    return fieldLabel(state.warpField) + ' &times; ' + fieldLabel(state.weftField);
  }

  function writeHash() {
    const params = new URLSearchParams();
    params.set('w', String(state.width));
    params.set('h', String(state.height));
    params.set('wf', state.warpField);
    params.set('weft', state.weftField);
    params.set('wp', encodeURIComponent(JSON.stringify(state.warpParams)));
    params.set('weftp', encodeURIComponent(JSON.stringify(state.weftParams)));
    params.set('t', String(state.threshold));
    params.set('p', state.palette);
    const hash = '#' + params.toString();
    if (window.location.hash !== hash) {
      try { window.history.replaceState(null, '', hash); } catch (err) { /* file:// may refuse */ }
    }
  }

  function render() {
    const cloth = P.generateCloth({
      width: state.width,
      height: state.height,
      warpField: state.warpField,
      weftField: state.weftField,
      warpParams: state.warpParams,
      weftParams: state.weftParams,
      threshold: state.threshold
    });
    const svg = P.renderSVG(cloth, { palette: state.palette });
    el.stage.innerHTML = svg;

    const palette = P.PALETTES[state.palette];
    const profile = P.clothProfile(cloth);
    el.caption.textContent =
      fieldLabel(state.warpField) + ' warp &times; ' + fieldLabel(state.weftField) + ' weft &middot; ' +
      'threshold ' + state.threshold.toFixed(2) + ' &middot; ' + palette.name +
      ' &middot; ' + (profile.density * 100).toFixed(1) + '% warp on top';
    el.footerSize.textContent = profile.width + ' &times; ' + profile.height + ' threads';
    el.footerMode.textContent = fieldLabel(state.warpField) + ' &times; ' + fieldLabel(state.weftField) +
      ' &middot; threshold ' + state.threshold.toFixed(2);
    const sizeKB = Math.round(svg.length / 1024);
    el.exportSize.textContent =
      'SVG ' + sizeKB + ' KB &middot; ' + (profile.width * profile.height).toLocaleString('en-US') + ' crossings';
    writeHash();
  }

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

  el.saveSvg.addEventListener('click', function () {
    const svg = el.stage.querySelector('svg');
    if (!svg) return;
    const serializer = new XMLSerializer();
    const src = serializer.serializeToString(svg);
    download(
      src,
      'image/svg+xml;charset=utf-8',
      'phase-' + state.warpField + '-' + state.weftField + '-t' + state.threshold.toFixed(2) + '-' + state.palette + '.svg'
    );
  });

  el.warpField.addEventListener('change', function () {
    state.warpField = el.warpField.value;
    state.warpParams = Object.assign({}, DEFAULTS.warpParams);
    syncControls();
    render();
  });
  el.weftField.addEventListener('change', function () {
    state.weftField = el.weftField.value;
    state.weftParams = Object.assign({}, DEFAULTS.weftParams);
    syncControls();
    render();
  });

  el.width.addEventListener('change', function () {
    state.width = Math.max(4, Math.min(256, Math.round(Number(el.width.value) || DEFAULTS.width)));
    render();
  });
  el.height.addEventListener('change', function () {
    state.height = Math.max(4, Math.min(256, Math.round(Number(el.height.value) || DEFAULTS.height)));
    render();
  });
  el.threshold.addEventListener('input', function () {
    state.threshold = Number(el.threshold.value);
    el.thresholdOut.textContent = state.threshold.toFixed(2);
    scheduleRender();
  });

  el.shuffle.addEventListener('click', function () {
    state.warpField = FIELD_ORDER[Math.floor(Math.random() * FIELD_ORDER.length)];
    state.weftField = FIELD_ORDER[Math.floor(Math.random() * FIELD_ORDER.length)];
    state.warpParams = Object.assign({}, DEFAULTS.warpParams);
    state.weftParams = Object.assign({}, DEFAULTS.weftParams);
    // Randomize a couple of parameters.
    const wpNames = FIELD_PARAMS[state.warpField] || [];
    const weNames = FIELD_PARAMS[state.weftField] || [];
    if (wpNames.length) state.warpParams[wpNames[Math.floor(Math.random() * wpNames.length)]] = Math.random();
    if (weNames.length) state.weftParams[weNames[Math.floor(Math.random() * weNames.length)]] = Math.random();
    state.threshold = (Math.random() * 2 - 1);
    syncControls();
    render();
  });

  window.addEventListener('hashchange', function () {
    const next = readHash();
    state.width = next.width;
    state.height = next.height;
    state.warpField = next.warpField;
    state.weftField = next.weftField;
    state.warpParams = next.warpParams;
    state.weftParams = next.weftParams;
    state.threshold = next.threshold;
    state.palette = next.palette;
    syncControls();
    render();
  });

  buildPaletteOptions();
  buildFieldSelects();
  syncControls();
  render();
})();
