'use strict';

const state = {
  policies: [],
  overrides: {},       // { policyId: { settingKey: value } }
  selected: new Set(), // selected policy ids
  activeTab: 'browse',
  activeCategory: 'All',
  searchQuery: '',
  detailPolicyId: null,
};

async function init() {
  try {
    const res = await fetch('policies.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.policies = data.policies;
    buildUI();
  } catch (err) {
    document.getElementById('policy-grid').innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <p style="color:red">Failed to load policies.json — ${err.message}</p>
        <p style="margin-top:8px;font-size:12px">Make sure you are running via a local server (e.g. <code>npx serve .</code>) and not via <code>file://</code>.</p>
      </div>`;
  }
}

function buildUI() {
  renderChips();
  renderGrid();
  syncExportPanel();
}

function getVal(policyId, key) {
  return state.overrides[policyId]?.[key] !== undefined
    ? state.overrides[policyId][key]
    : state.policies.find(p => p.id === policyId)?.settings.find(s => s.key === key)?.default;
}

function setVal(policyId, key, value) {
  if (!state.overrides[policyId]) state.overrides[policyId] = {};
  state.overrides[policyId][key] = value;
}

function resetVal(policyId, key) {
  if (state.overrides[policyId]) {
    delete state.overrides[policyId][key];
    if (!Object.keys(state.overrides[policyId]).length) delete state.overrides[policyId];
  }
}

function isModified(policyId, key) {
  const policy = state.policies.find(p => p.id === policyId);
  const setting = policy?.settings.find(s => s.key === key);
  return state.overrides[policyId]?.[key] !== undefined &&
    state.overrides[policyId][key] !== setting?.default;
}

function hasAnyOverride(policyId) {
  return !!(state.overrides[policyId] && Object.keys(state.overrides[policyId]).length);
}

function badgeClass(type) {
  return type === 'compliance' ? 'badge-compliance'
    : type === 'security' ? 'badge-security'
    : 'badge-config';
}

function typeLabel(type) {
  return { compliance: 'Compliance', config: 'Configuration', security: 'Security' }[type] || type;
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

function switchTab(name) {
  state.activeTab = name;
  ['browse', 'detail', 'export'].forEach((t, i) => {
    document.getElementById(`tab-${t}`).style.display = t === name ? 'block' : 'none';
    document.querySelectorAll('.tab')[i].classList.toggle('active', t === name);
  });
  if (name === 'export') syncExportPanel();
}

window.switchTab = switchTab;

function renderChips() {
  const categories = ['All', ...new Set(state.policies.map(p => p.category))];
  document.getElementById('filter-chips').innerHTML = categories
    .map(cat => `<button class="chip${state.activeCategory === cat ? ' active' : ''}"
      onclick="setCategory('${cat}')">${cat}</button>`)
    .join('');
}

function setCategory(cat) {
  state.activeCategory = cat;
  renderChips();
  renderGrid();
}

window.setCategory = setCategory;

function renderGrid() {
  const q = state.searchQuery.toLowerCase();
  const visible = state.policies.filter(p => {
    const matchCat = state.activeCategory === 'All' || p.category === state.activeCategory;
    const matchQ = !q || p.name.toLowerCase().includes(q)
      || p.description.toLowerCase().includes(q)
      || p.tags.some(t => t.toLowerCase().includes(q));
    return matchCat && matchQ;
  });

  const grid = document.getElementById('policy-grid');
  if (!visible.length) {
    grid.innerHTML = `<div class="empty-state">
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z"/></svg>
      <p>No policies match your search</p>
    </div>`;
    return;
  }

  grid.innerHTML = visible.map(p => `
    <div class="policy-card${state.selected.has(p.id) ? ' selected' : ''}"
      onclick="toggleSelect('${p.id}')" role="checkbox" aria-checked="${state.selected.has(p.id)}" tabindex="0"
      onkeydown="if(event.key==='Enter'||event.key===' ')toggleSelect('${p.id}')">
      <div class="card-top">
        <span class="card-title">
          ${p.name}
          ${hasAnyOverride(p.id) ? '<span class="modified-dot" title="Has customised values"></span>' : ''}
        </span>
        <span class="badge ${badgeClass(p.type)}">${typeLabel(p.type)}</span>
      </div>
      <div class="card-desc">${p.description}</div>
      <div class="card-footer">
        ${p.tags.map(t => `<span class="tag">${t}</span>`).join('')}
        <button class="edit-link" onclick="event.stopPropagation();openDetail('${p.id}')">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          Edit settings
        </button>
      </div>
    </div>`).join('');
}

function toggleSelect(id) {
  if (state.selected.has(id)) state.selected.delete(id);
  else state.selected.add(id);
  renderGrid();
  updateExportBadge();
}

window.toggleSelect = toggleSelect;

function openDetail(id) {
  state.detailPolicyId = id;
  renderDetail();
  switchTab('detail');
}

window.openDetail = openDetail;

function renderDetail() {
  const p = state.policies.find(x => x.id === state.detailPolicyId);
  if (!p) return;

  const modCount = p.settings.filter(s => isModified(p.id, s.key)).length;
  const inExport = state.selected.has(p.id);

  document.getElementById('detail-content').innerHTML = `
    <div class="detail-header">
      <div class="detail-title">
        ${p.name}
        <span class="badge ${badgeClass(p.type)}">${typeLabel(p.type)}</span>
      </div>
      <div class="detail-meta">${p.category} &mdash; ${p.description}</div>
      <div class="detail-graph-type">OData type: ${p.graphType}</div>
      ${modCount > 0 ? `<div class="modified-notice">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        ${modCount} setting${modCount > 1 ? 's' : ''} modified from default
      </div>` : ''}
    </div>

    <div class="settings-section-label">Settings (${p.settings.length})</div>
    <div id="settings-list">
      ${p.settings.map(s => renderSettingRow(p.id, s)).join('')}
    </div>

    <div class="action-row">
      <button class="btn-primary" onclick="toggleSelectFromDetail('${p.id}')">
        ${inExport
          ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Added to export'
          : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Add to export'}
      </button>
      <button class="btn-secondary" onclick="switchTab('browse')">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        Back to browse
      </button>
    </div>`;
}

function renderSettingRow(policyId, s) {
  const cur = getVal(policyId, s.key);
  const mod = isModified(policyId, s.key);
  const defVal = s.default;

  let control = '';
  if (s.type === 'boolean') {
    control = `<select onchange="updateVal('${policyId}','${s.key}',this.value==='true')">
      ${[true, false].map(v => `<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${v ? 'True' : 'False'}</option>`).join('')}
    </select>`;
  } else if (s.type === 'select') {
    control = `<select onchange="updateVal('${policyId}','${s.key}',this.value)">
      ${s.options.map(o => `<option${o === cur ? ' selected' : ''}>${o}</option>`).join('')}
    </select>`;
  } else if (s.type === 'number') {
    control = `<input type="number" value="${cur}" min="${s.min ?? 0}" max="${s.max ?? 9999}"
      onchange="updateVal('${policyId}','${s.key}',Number(this.value))">`;
  } else if (s.type === 'time') {
    control = `<input type="time" value="${cur}"
      onchange="updateVal('${policyId}','${s.key}',this.value)">`;
  } else {
    control = `<input type="text" value="${cur}"
      onchange="updateVal('${policyId}','${s.key}',this.value)">`;
  }

  return `<div class="setting-row" id="row-${policyId}-${s.key}">
    <div class="setting-info">
      <div class="setting-name">
        ${s.name}
        ${mod ? '<span class="modified-dot" title="Modified from default"></span>' : ''}
      </div>
      <div class="setting-desc">${s.description}</div>
      <div class="setting-graph-prop">${s.graphProperty}</div>
      ${mod ? `<div class="setting-default">
        Default: <code>${defVal}</code>
        <button class="reset-btn" onclick="resetSetting('${policyId}','${s.key}')">Reset</button>
      </div>` : `<div class="setting-default">Default: <code>${defVal}</code></div>`}
    </div>
    <div class="setting-control">${control}</div>
  </div>`;
}

function updateVal(policyId, key, value) {
  setVal(policyId, key, value);
  const p = state.policies.find(x => x.id === policyId);
  const s = p.settings.find(x => x.key === key);
  const row = document.getElementById(`row-${policyId}-${key}`);
  if (row) row.outerHTML = renderSettingRow(policyId, s);
  renderGrid();
  updateExportBadge();
}

window.updateVal = updateVal;

function resetSetting(policyId, key) {
  resetVal(policyId, key);
  const p = state.policies.find(x => x.id === policyId);
  const s = p.settings.find(x => x.key === key);
  const row = document.getElementById(`row-${policyId}-${key}`);
  if (row) row.outerHTML = renderSettingRow(policyId, s);
  renderGrid();
  updateExportBadge();
}

window.resetSetting = resetSetting;

function toggleSelectFromDetail(id) {
  if (state.selected.has(id)) state.selected.delete(id);
  else state.selected.add(id);
  renderDetail();
  updateExportBadge();
}

window.toggleSelectFromDetail = toggleSelectFromDetail;

function updateExportBadge() {
  const n = state.selected.size;
  const badge = document.getElementById('export-badge');
  badge.textContent = n;
  badge.style.display = n > 0 ? 'inline' : 'none';
}

function syncExportPanel() {
  const sel = state.policies.filter(p => state.selected.has(p.id));
  const chips = document.getElementById('selected-chips');
  const btn = document.getElementById('generate-btn');

  if (!sel.length) {
    chips.innerHTML = '<span class="empty-note">No policies selected — go to Browse to add some.</span>';
    btn.disabled = true;
  } else {
    chips.innerHTML = sel.map(p => `
      <span class="sel-chip">
        <span class="badge ${badgeClass(p.type)}" style="font-size:10px">${typeLabel(p.type)}</span>
        ${p.name}
        ${hasAnyOverride(p.id) ? '<span class="modified-dot" title="Has custom values"></span>' : ''}
        <button class="sel-chip-remove" onclick="removeFromExport('${p.id}')" aria-label="Remove ${p.name}">×</button>
      </span>`).join('');
    btn.disabled = false;
  }

  document.getElementById('json-section').style.display = 'none';
  updateExportBadge();
}

function removeFromExport(id) {
  state.selected.delete(id);
  syncExportPanel();
  renderGrid();
}

window.removeFromExport = removeFromExport;

function generateExport() {
  const sel = state.policies.filter(p => state.selected.has(p.id));

  const output = {
    exportMetadata: {
      tool: 'Intune Policy Builder',
      exportedAt: new Date().toISOString(),
      policyCount: sel.length,
      schemaVersion: '1.0',
    },
    policies: sel.map(p => {
      const settingsObj = {};
      p.settings.forEach(s => {
        settingsObj[s.graphProperty] = getVal(p.id, s.key);
      });
      return {
        '@odata.type': p.graphType,
        displayName: p.name,
        description: p.description,
        ...settingsObj,
      };
    }),
  };

  document.getElementById('json-out').textContent = JSON.stringify(output, null, 2);
  document.getElementById('json-section').style.display = 'block';
}

window.generateExport = generateExport;

function copyJson() {
  const text = document.getElementById('json-out').textContent;
  navigator.clipboard.writeText(text).then(() => {
    showToast('Copied to clipboard');
  });
}

window.copyJson = copyJson;

function downloadJson() {
  const text = document.getElementById('json-out').textContent;
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `intune-policies-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

window.downloadJson = downloadJson;

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('search-input').addEventListener('input', e => {
    state.searchQuery = e.target.value;
    renderGrid();
  });
  init();
});