/* Khipu — interactive loom & reader. */
(function () {
  'use strict';

  var K = window.Khipu;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var state = {
    khipu: null,
    presetId: 'sample',
    view: 'loom',
    selectedId: null,
    revealed: {},
    showValues: true,
    showRegisters: true
  };

  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function signed(n) {
    return (n > 0 ? '+' : '−') + K.formatNumber(Math.abs(n));
  }

  function defaultSelection(khipu) {
    return K.countCords(khipu) ? khipu.groups[0].cords[0].id : null;
  }

  // ------------------------------------------------------------ hash state

  function loadFromHash() {
    var params = new URLSearchParams(location.hash.replace(/^#/, ''));
    var k = params.get('k');
    var v = params.get('v');
    var loaded = k ? K.decodeState(k) : null;
    if (loaded) {
      state.khipu = loaded;
      state.presetId = 'custom';
    } else {
      state.khipu = K.getPreset('sample');
      state.presetId = 'sample';
    }
    state.view = v === 'read' ? 'read' : 'loom';
    state.revealed = {};
    state.selectedId = state.view === 'read' ? null : defaultSelection(state.khipu);
  }

  function writeHash() {
    var params = new URLSearchParams();
    if (state.view === 'read') params.set('v', 'read');
    params.set('k', K.encodeState(state.khipu));
    var h = '#' + params.toString();
    if (location.hash !== h) {
      try { history.replaceState(null, '', h); } catch (e) { location.hash = h; }
    }
  }

  // ------------------------------------------------------------ rendering

  function canvasOpts(exporting) {
    var read = state.view === 'read';
    return {
      showValues: read ? false : state.showValues,
      showRegisters: state.showRegisters,
      showGroups: true,
      readMode: read,
      revealed: read ? state.revealed : null,
      highlightId: (read || exporting) ? null : state.selectedId,
      interactive: !exporting
    };
  }

  function renderCanvas() {
    $('#khipu-view').innerHTML = K.renderKhipuSVG(state.khipu, canvasOpts(false));
  }

  function renderTabs() {
    var read = state.view === 'read';
    $('#tab-loom').classList.toggle('is-active', !read);
    $('#tab-read').classList.toggle('is-active', read);
    $('#tab-loom').setAttribute('aria-selected', String(!read));
    $('#tab-read').setAttribute('aria-selected', String(read));
    $('#loom-panel').hidden = read;
    $('#read-panel').hidden = !read;
    $('#mode-pill').textContent = read ? 'Read' : 'Loom';
    $('#stage-sub').textContent = read
      ? 'Click a cord to reveal its reading — or hide it again.'
      : 'Click a cord to inspect it.';
  }

  function renderSummary() {
    var a = K.auditKhipu(state.khipu).summary;
    var parts = [a.cords + ' cords', a.groups + (a.groups === 1 ? ' group' : ' groups')];
    if (a.balanced) parts.push(a.balanced + ' balanced');
    if (a.off) parts.push(a.off + ' off');
    if (a.invalid) parts.push(a.invalid + ' invalid');
    if (a.open) parts.push(a.open + ' open');
    $('#khipu-summary').textContent = parts.join(' · ');
    $('#stage-title').textContent = state.khipu.title;
  }

  function renderInspector() {
    var found = state.selectedId ? K.findCord(state.khipu, state.selectedId) : null;
    var insp = $('#inspector');
    var empty = $('#inspector-empty');
    if (!found) {
      state.selectedId = null;
      insp.hidden = true;
      empty.hidden = false;
      $('#selected-tag').textContent = '';
      return;
    }
    insp.hidden = false;
    empty.hidden = true;
    var c = found.cord;
    $('#selected-tag').textContent = 'Group ' + (found.groupIndex + 1) + ' · cord ' + (found.cordIndex + 1) + (c.total ? ' · Σ' : '');
    $('#cord-value').value = c.value;
    $('#cord-breakdown').textContent = K.describeNumber(c.value);

    var sw = $('#swatches');
    sw.innerHTML = '';
    K.YARNS.forEach(function (y) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch' + (y.id === c.color ? ' is-active' : '');
      b.style.background = y.hex;
      b.setAttribute('data-color', y.id);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(y.id === c.color));
      b.setAttribute('aria-label', y.name);
      b.title = y.name;
      sw.appendChild(b);
    });
    $$('#twist-seg button').forEach(function (b) {
      var on = b.getAttribute('data-twist') === c.twist;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', String(on));
    });
    $('#cord-total').checked = !!c.total;
    $('#cord-del').disabled = K.countCords(state.khipu) <= 1;
  }

  function auditRowHtml(gi, a, memberCount) {
    var badge, detail, status = a.status;
    if (status === 'balanced') {
      badge = '✓ Σ ' + K.formatNumber(a.total);
      detail = memberCount + ' member cord' + (memberCount === 1 ? '' : 's') + ' sum to the total';
    } else if (status === 'off') {
      badge = 'off by ' + signed(a.diff);
      detail = 'Σ ' + K.formatNumber(a.total) + ' vs member sum ' + K.formatNumber(a.sum);
    } else if (status === 'invalid') {
      badge = a.totals + ' total cords';
      detail = 'only one Σ total cord is allowed per group';
    } else {
      badge = 'open';
      detail = memberCount + ' member cord' + (memberCount === 1 ? '' : 's') + ' · sum ' + K.formatNumber(a.sum);
    }
    return '<span class="audit-head"><span class="audit-name">Group ' + (gi + 1) + '</span><span class="audit-badge">' +
      escHtml(badge) + '</span></span><span class="audit-detail">' + escHtml(detail) + '</span>';
  }

  function renderAudit() {
    var res = K.auditKhipu(state.khipu);
    var ul = $('#audit-list');
    ul.innerHTML = '';
    res.groups.forEach(function (a, gi) {
      var g = state.khipu.groups[gi];
      if (!g) return;
      var members = g.cords.filter(function (c) { return !c.total; }).length;
      var li = document.createElement('li');
      li.className = 'audit-row is-' + a.status;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'audit-btn';
      btn.setAttribute('data-group-index', String(gi));
      btn.innerHTML = auditRowHtml(gi, a, members);
      li.appendChild(btn);
      ul.appendChild(li);
    });
  }

  function renderRead() {
    var cords = [];
    state.khipu.groups.forEach(function (g) { g.cords.forEach(function (c) { cords.push(c); }); });
    var seen = 0;
    cords.forEach(function (c) { if (state.revealed[c.id]) seen++; });
    var pct = cords.length ? Math.round((seen / cords.length) * 100) : 100;
    $('#read-progress-text').textContent = seen + ' of ' + cords.length + ' cords read';
    $('#read-progress-pct').textContent = pct + '%';
    $('#read-progress-fill').style.width = pct + '%';
    $('#read-progress-bar').setAttribute('aria-valuenow', String(pct));

    var ul = $('#read-group-list');
    ul.innerHTML = '';
    state.khipu.groups.forEach(function (g, gi) {
      var r = 0;
      g.cords.forEach(function (c) { if (state.revealed[c.id]) r++; });
      var complete = r === g.cords.length;
      var a = K.auditGroup(g);
      var li = document.createElement('li');
      li.className = 'audit-row ' + (complete ? 'is-' + a.status : 'is-pending');
      var detail = complete ? K.auditText(a) : r + ' of ' + g.cords.length + ' cords read';
      li.innerHTML = '<div class="audit-static"><span class="audit-head"><span class="audit-name">Group ' + (gi + 1) +
        '</span><span class="audit-badge">' + escHtml(complete ? 'read' : (g.cords.length - r) + ' left') +
        '</span></span><span class="audit-detail">' + escHtml(detail) + '</span></div>';
      ul.appendChild(li);
    });
  }

  function renderAll() {
    renderTabs();
    var sel = $('#preset-select');
    if (sel.value !== state.presetId) sel.value = state.presetId;
    renderSummary();
    if (state.view === 'loom') {
      renderInspector();
      renderAudit();
    } else {
      renderRead();
    }
    renderCanvas();
    writeHash();
  }

  function markCustom() {
    state.presetId = 'custom';
    $('#preset-select').value = 'custom';
  }

  function renderKnotKey() {
    var specs = [
      ['simple', K.knotGlyphSVG('simple', 3, { color: '#dfa23a' })],
      ['long', K.knotGlyphSVG('long', 4, { color: '#d04a40' })],
      ['figure8', K.knotGlyphSVG('figure8', 1, { color: '#5b86c4' })],
      ['none', K.knotGlyphSVG('none', 0, { color: '#e6d8b8' })]
    ];
    specs.forEach(function (s) {
      var el = $('.key-glyph[data-key="' + s[0] + '"]');
      if (el) el.innerHTML = s[1];
    });
  }

  function buildPresetSelect() {
    var sel = $('#preset-select');
    sel.innerHTML = '';
    K.presetList().forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.name;
      sel.appendChild(o);
    });
    var c = document.createElement('option');
    c.value = 'custom';
    c.textContent = 'Custom (edited)';
    sel.appendChild(c);
    sel.value = state.presetId;
  }

  // ------------------------------------------------------------ actions

  function activateCord(id) {
    if (!id) return;
    if (state.view === 'read') {
      if (state.revealed[id]) delete state.revealed[id];
      else state.revealed[id] = true;
      renderRead();
      renderCanvas();
      var el = document.querySelector('#khipu-view .khipu-cord[data-cord-id="' + id + '"]');
      if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
    } else {
      if (!K.findCord(state.khipu, id)) return;
      state.selectedId = id;
      renderInspector();
      renderCanvas();
    }
  }

  function selected() {
    return state.selectedId ? K.findCord(state.khipu, state.selectedId) : null;
  }

  function applyValue(raw, fromInput) {
    var found = selected();
    if (!found) return;
    if (raw === '' || !isFinite(Number(raw))) return;
    var n = Number(raw);
    if (typeof raw === 'number') n = raw;
    n = Math.max(0, Math.min(K.MAX_VALUE, Math.round(n)));
    found.cord.value = n;
    markCustom();
    $('#cord-breakdown').textContent = K.describeNumber(n);
    if (!fromInput || Number(raw) !== n) $('#cord-value').value = n;
    renderSummary();
    renderAudit();
    renderCanvas();
    writeHash();
  }

  function nudgeValue(delta) {
    var found = selected();
    if (!found) return;
    applyValue(found.cord.value + delta, false);
  }

  function duplicateSelected() {
    var found = selected();
    if (!found) return;
    var c = found.cord;
    var copy = { id: K.nextCordId(state.khipu), value: c.value, color: c.color, twist: c.twist, total: false };
    found.group.cords.splice(found.cordIndex + 1, 0, copy);
    state.selectedId = copy.id;
    markCustom();
    renderAll();
  }

  function renumberGroups() {
    state.khipu.groups.forEach(function (g, i) {
      g.id = 'g' + (i + 1);
      g.name = 'Group ' + (i + 1);
    });
  }

  function deleteSelected() {
    var found = selected();
    if (!found || K.countCords(state.khipu) <= 1) return;
    var gi = found.groupIndex;
    var remaining = found.group.cords.slice();
    remaining.splice(found.cordIndex, 1);
    found.group.cords = remaining;
    if (!remaining.length) {
      state.khipu.groups.splice(gi, 1);
    }
    renumberGroups();
    delete state.revealed[found.cord.id];
    var groups = state.khipu.groups;
    if (remaining.length) {
      var ci = Math.min(found.cordIndex, remaining.length - 1);
      state.selectedId = remaining[ci].id;
    } else {
      var g = groups[Math.min(gi, groups.length - 1)];
      state.selectedId = g.cords[g.cords.length - 1].id;
    }
    markCustom();
    renderAll();
  }

  function addCord() {
    var found = selected();
    var group = found ? found.group : state.khipu.groups[state.khipu.groups.length - 1];
    var n = K.countCords(state.khipu);
    var cord = {
      id: K.nextCordId(state.khipu),
      value: 0,
      color: K.YARNS[n % K.YARNS.length].id,
      twist: n % 2 ? 'S' : 'Z',
      total: false
    };
    var idx = (found && found.group === group) ? found.cordIndex + 1 : group.cords.length;
    group.cords.splice(idx, 0, cord);
    state.selectedId = cord.id;
    markCustom();
    renderAll();
    requestAnimationFrame(function () {
      var inp = $('#cord-value');
      if (inp && !$('#inspector').hidden) { inp.focus(); inp.select(); }
    });
  }

  function addSumGroup() {
    var gi = state.khipu.groups.length;
    var group = { id: 'g' + (gi + 1), name: 'Group ' + (gi + 1), cords: [] };
    var maxId = 0;
    state.khipu.groups.forEach(function (g) {
      g.cords.forEach(function (c) {
        var m = /^c(\d+)$/.exec(c.id || '');
        if (m) maxId = Math.max(maxId, parseInt(m[1], 10));
      });
    });
    var n = K.countCords(state.khipu);
    maxId++;
    var totalCord = { id: 'c' + maxId, value: 0, color: 'brown', twist: 'Z', total: true };
    group.cords.push(totalCord);
    for (var i = 0; i < 3; i++) {
      maxId++;
      group.cords.push({
        id: 'c' + maxId,
        value: 0,
        color: K.YARNS[(n + i + 1) % K.YARNS.length].id,
        twist: i % 2 ? 'S' : 'Z',
        total: false
      });
    }
    state.khipu.groups.push(group);
    state.selectedId = totalCord.id;
    markCustom();
    renderAll();
    var sc = $('#view-scroll');
    if (sc) requestAnimationFrame(function () { sc.scrollLeft = sc.scrollWidth; });
    requestAnimationFrame(function () {
      var inp = $('#cord-value');
      if (inp && !$('#inspector').hidden) { inp.focus(); inp.select(); }
    });
  }

  function fixTotals() {
    var changed = false;
    state.khipu.groups.forEach(function (g) {
      var totals = g.cords.filter(function (c) { return c.total; });
      if (!totals.length) return;
      totals.forEach(function (t, i) { t.total = i === 0; });
      var sum = 0;
      g.cords.forEach(function (c) { if (!c.total) sum += c.value; });
      totals[0].value = sum;
      changed = true;
    });
    if (!changed) return;
    markCustom();
    renderAll();
  }

  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function slug(s) {
    return (s || 'khipu').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'khipu';
  }

  // ------------------------------------------------------------ events

  function bindEvents() {
    var viewport = $('#khipu-view');
    viewport.addEventListener('click', function (e) {
      var g = e.target.closest ? e.target.closest('.khipu-cord') : null;
      if (g) activateCord(g.getAttribute('data-cord-id'));
    });
    viewport.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
      var g = e.target.closest ? e.target.closest('.khipu-cord') : null;
      if (!g) return;
      e.preventDefault();
      activateCord(g.getAttribute('data-cord-id'));
    });

    $$('.tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = btn.getAttribute('data-view');
        if (v === state.view) return;
        state.view = v;
        if (v === 'read') {
          state.revealed = {};
        } else if (!state.selectedId || !K.findCord(state.khipu, state.selectedId)) {
          state.selectedId = defaultSelection(state.khipu);
        }
        renderAll();
      });
    });

    $('#preset-select').addEventListener('change', function () {
      var v = this.value;
      if (v === 'custom') return;
      state.khipu = K.getPreset(v);
      state.presetId = v;
      state.selectedId = defaultSelection(state.khipu);
      state.revealed = {};
      renderAll();
    });

    $('#cord-value').addEventListener('input', function () { applyValue(this.value, true); });
    $('#cord-value').addEventListener('change', function () {
      var found = selected();
      if (found && (this.value === '' || !isFinite(Number(this.value)))) this.value = found.cord.value;
    });
    $('#cord-value').addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') { e.preventDefault(); nudgeValue(1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); nudgeValue(-1); }
    });
    $('#val-dec').addEventListener('click', function () { nudgeValue(-1); });
    $('#val-inc').addEventListener('click', function () { nudgeValue(1); });

    $('#swatches').addEventListener('click', function (e) {
      var b = e.target.closest('.swatch');
      if (!b) return;
      var found = selected();
      if (!found) return;
      found.cord.color = b.getAttribute('data-color');
      markCustom();
      renderInspector();
      renderCanvas();
      writeHash();
    });

    $('#twist-seg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-twist]');
      if (!b) return;
      var found = selected();
      if (!found) return;
      found.cord.twist = b.getAttribute('data-twist');
      markCustom();
      renderInspector();
      renderCanvas();
      writeHash();
    });

    $('#cord-total').addEventListener('change', function () {
      var found = selected();
      if (!found) return;
      if (this.checked) {
        found.group.cords.forEach(function (c) { c.total = c.id === found.cord.id; });
      } else {
        found.cord.total = false;
      }
      markCustom();
      renderInspector();
      renderAudit();
      renderCanvas();
      writeHash();
    });

    $('#cord-dup').addEventListener('click', duplicateSelected);
    $('#cord-del').addEventListener('click', deleteSelected);
    $('#add-cord').addEventListener('click', addCord);
    $('#add-group').addEventListener('click', addSumGroup);
    $('#fix-totals').addEventListener('click', fixTotals);

    $('#audit-list').addEventListener('click', function (e) {
      var btn = e.target.closest('.audit-btn');
      if (!btn) return;
      var gi = parseInt(btn.getAttribute('data-group-index'), 10);
      var g = state.khipu.groups[gi];
      if (!g) return;
      var target = g.cords.filter(function (c) { return c.total; })[0] || g.cords[0];
      if (target) {
        state.selectedId = target.id;
        renderInspector();
        renderCanvas();
      }
    });

    $('#toggle-values').addEventListener('change', function () {
      state.showValues = this.checked;
      renderCanvas();
    });
    $('#toggle-registers').addEventListener('change', function () {
      state.showRegisters = this.checked;
      renderCanvas();
    });

    $('#reveal-all').addEventListener('click', function () {
      state.khipu.groups.forEach(function (g) { g.cords.forEach(function (c) { state.revealed[c.id] = true; }); });
      renderRead();
      renderCanvas();
    });
    $('#hide-all').addEventListener('click', function () {
      state.revealed = {};
      renderRead();
      renderCanvas();
    });

    $('#save-svg').addEventListener('click', function () {
      var opts = canvasOpts(true);
      opts.revealed = state.view === 'read' ? state.revealed : null;
      var svg = K.renderKhipuSVG(state.khipu, opts);
      download(slug(state.khipu.title) + '.svg', svg, 'image/svg+xml;charset=utf-8');
    });
    $('#save-json').addEventListener('click', function () {
      var payload = { format: 'khipu/1', title: state.khipu.title, groups: state.khipu.groups };
      download(slug(state.khipu.title) + '.json', JSON.stringify(payload, null, 2) + '\n', 'application/json');
    });

    window.addEventListener('hashchange', function () {
      var params = new URLSearchParams(location.hash.replace(/^#/, ''));
      var k = params.get('k');
      if (!k || k !== K.encodeState(state.khipu)) {
        loadFromHash();
        renderAll();
      }
    });
  }

  function init() {
    buildPresetSelect();
    renderKnotKey();
    loadFromHash();
    bindEvents();
    renderAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
