
let rosterOptions = [];
const lineupPickerEl = document.getElementById('lineupPicker');
const playedByInputEl = document.getElementById('played_by');

function getSelectedLineup() {
  if (!playedByInputEl) return [];
  return Array.from(new Set(
    String(playedByInputEl.value || '').split(',').map(s => s.trim()).filter(Boolean)
  ));
}

function syncLineupChips() {
  if (!lineupPickerEl) return;
  const selected = new Set(getSelectedLineup().map(s => s.toLowerCase()));
  lineupPickerEl.querySelectorAll('[data-player-chip]').forEach(btn => {
    const name = String(btn.dataset.playerChip || '').trim().toLowerCase();
    const active = selected.has(name);
    btn.classList.toggle('is-picked', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function setSelectedLineup(names) {
  const cleanList = Array.from(new Set(
    (Array.isArray(names) ? names : String(names || '').split(','))
      .map(s => String(s || '').trim()).filter(Boolean)
  ));
  if (playedByInputEl) playedByInputEl.value = cleanList.join(', ');
  syncLineupChips();
}

function renderLineupPicker() {
  if (!lineupPickerEl) return;
  if (!rosterOptions.length) {
    lineupPickerEl.innerHTML = '<span class="muted" style="font-size:0.8rem;">No roster players found — type names below or add players in Esports Hub.</span>';
    return;
  }
  lineupPickerEl.innerHTML = rosterOptions.map(m => {
    const label = m.in_game_name || m.real_name || 'Player';
    const sub = m.member_role ? ` · ${m.member_role}` : '';
    return `<button type="button" class="lineup-chip" data-player-chip="${esc(label)}" aria-pressed="false">${esc(label)}<small>${esc(sub)}</small></button>`;
  }).join('');

  lineupPickerEl.querySelectorAll('[data-player-chip]').forEach(btn => {
    btn.addEventListener('click', () => {
      const player = String(btn.dataset.playerChip || '').trim();
      if (!player) return;
      const current = getSelectedLineup();
      const idx = current.findIndex(x => x.toLowerCase() === player.toLowerCase());
      if (idx >= 0) current.splice(idx, 1);
      else current.push(player);
      setSelectedLineup(current);
    });
  });
  syncLineupChips();
}

async function loadRosterForLineup() {
  try {
    const d = await api('/api/esports-team');
    rosterOptions = Array.isArray(d.members) ? d.members : [];
    renderLineupPicker();
  } catch (_) {
    if (lineupPickerEl) lineupPickerEl.innerHTML = '';
  }
}

playedByInputEl?.addEventListener('input', syncLineupChips);

const form = document.getElementById('resultForm');
const msg = document.getElementById('msg');
const list = document.getElementById('adminResults');
const extractStatus = document.getElementById('extractStatus');
const previewBox = document.getElementById('liveThemePreview');
let allResults = [];

const money = v => `৳${Number(v || 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function updateResultFinanceCalc() {
  const price = Number(document.getElementById('slot_price')?.value || 0);
  const slots = Number(document.getElementById('slots_taken')?.value || 0);
  const income = Number(document.getElementById('total_income')?.value || 0);
  const cost = price * slots;
  const profit = income - cost;
  const out = document.getElementById('resultFinanceCalc');
  if (out) out.textContent = `Total Cost: ${money(cost)} · Income: ${money(income)} · ${profit >= 0 ? 'Profit' : 'Loss'}: ${money(Math.abs(profit))}`;
}
function syncFinanceVisibility() {
  const isScrim = document.getElementById('category').value === 'Scrim';
  const section = document.getElementById('resultFinanceFields');
  if (section) section.hidden = !isScrim;
  ['slot_price', 'slots_taken', 'total_income'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.required = isScrim;
  });
  updateResultFinanceCalc();
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function upload(file) {
  if (!file) return '';
  if (file.size > 4 * 1024 * 1024) throw Error(`${file.name} is larger than 4 MB.`);
  const r = await fetch('/api/upload', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream', 'X-Upload-Filename': encodeURIComponent(file.name) }, body: file });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || 'Upload failed');
  return d.url;
}

function toDatetimeLocal(isoStr) {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function renderThemePreview() {
  if (!previewBox) return;
  const team = document.getElementById('team_name').value.trim() || 'ASHBORNE !!';
  const rank = document.getElementById('placement').value || '1';
  const plc = document.getElementById('plc_points').value || '9';
  const kills = document.getElementById('kills').value || '11';
  const pts = document.getElementById('total_points').value || '20';
  const mp = document.getElementById('match_played').value || '1';
  const booyah = document.getElementById('booyah_count').value || '0';
  const tag = team.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'ASH';

  previewBox.innerHTML = `
    <div class="parchment-head">
      <div class="parchment-meta-title">${esc(document.getElementById('match_name').value.trim() || 'STANDINGS')}</div>
      <div class="p-col-hdr">MP</div><div class="p-col-hdr">BOOYAH</div><div class="p-col-hdr">PLC</div><div class="p-col-hdr">ELIMS</div><div class="p-col-hdr">PTS</div>
    </div>
    <div class="p-row">
      <div class="p-rank"><span>${esc(rank)}</span></div>
      <div class="p-tag"><span>${esc(tag)}</span></div>
      <div class="p-team is-focus"><span>${esc(team)}</span></div>
      <div class="p-num">${esc(mp)}</div><div class="p-num">${esc(booyah)}</div>
      <div class="p-num">${esc(plc)}</div>
      <div class="p-num">${esc(kills)}</div>
      <div class="p-num p-pts">${esc(pts)}</div>
    </div>
  `;
}

function syncSummaryFromStats() {
  const rank = document.getElementById('placement').value;
  const plc = document.getElementById('plc_points').value;
  const kills = document.getElementById('kills').value;
  const pts = document.getElementById('total_points').value;
  const booyah = document.getElementById('is_booyah').checked;
  const parts = [];
  if (rank) parts.push(`#${rank}${booyah || Number(rank) === 1 ? ' Booyah' : ''}`);
  else if (booyah) parts.push('Booyah');
  if (plc !== '') parts.push(`PLC ${plc}`);
  if (kills !== '') parts.push(`${kills} ELIMS`);
  if (pts !== '') parts.push(`${pts} PTS`);
  if (parts.length) {
    document.getElementById('resultText').value = parts.join(' · ');
  }
  renderThemePreview();
}

['team_name', 'match_name', 'match_played', 'booyah_count', 'placement', 'plc_points', 'kills', 'total_points', 'is_booyah'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', syncSummaryFromStats);
    el.addEventListener('change', syncSummaryFromStats);
  }
});

document.getElementById('fetchScoreboardBtn').addEventListener('click', async () => {
  const fileInput = document.getElementById('scoreboardFile');
  const file = fileInput.files[0];
  if (!file) {
    extractStatus.textContent = 'Please choose a Free Fire scoreboard image first.';
    return;
  }
  const btn = document.getElementById('fetchScoreboardBtn');
  btn.disabled = true;
  extractStatus.textContent = 'Uploading & scanning Free Fire scoreboard…';
  try {
    const tempUrl = await upload(file);
    const teamHint = document.getElementById('team_name').value.trim();
    const res = await api('/api/scoreboard-extract', {
      json: { image_url: tempUrl, team_name: teamHint, delete_source: true }
    });
    const ex = res.extracted || {};
    if (ex.team_name) document.getElementById('team_name').value = ex.team_name;
    if (ex.mp !== null && ex.mp !== undefined) document.getElementById('match_played').value = ex.mp;
    if (ex.booyah !== null && ex.booyah !== undefined) document.getElementById('booyah_count').value = ex.booyah;
    if (ex.rank !== null && ex.rank !== undefined) document.getElementById('placement').value = ex.rank;
    if (ex.plc !== null && ex.plc !== undefined) document.getElementById('plc_points').value = ex.plc;
    if (ex.elims !== null && ex.elims !== undefined) document.getElementById('kills').value = ex.elims;
    if (ex.total_points !== null && ex.total_points !== undefined) document.getElementById('total_points').value = ex.total_points;
    document.getElementById('is_booyah').checked = Boolean(ex.is_booyah || Number(ex.rank) === 1);
    syncSummaryFromStats();
    fileInput.value = '';
    extractStatus.textContent = `${ex.note || 'Data extracted.'} ${res.deletedImage ? '✓ Source scoreboard image deleted from storage.' : ''}`;
    if (window.showToast) window.showToast('Scoreboard data fetched & source image deleted!');
  } catch (err) {
    extractStatus.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

function parsePlcFallback(item) {
  if (item.plc_points !== null && item.plc_points !== undefined) return item.plc_points;
  if (item.result) {
    const m = String(item.result).match(/PLC\s*(\d+)/i);
    if (m) return Number(m[1]);
  }
  return '';
}

function startEdit(id) {
  const item = allResults.find(r => Number(r.id) === Number(id));
  if (!item) return;
  document.getElementById('resultId').value = item.id;
  document.getElementById('title').value = item.title || '';
  document.getElementById('category').value = item.category || 'Scrim';
  document.getElementById('match_name').value = item.match_name || '';
  document.getElementById('team_name').value = item.team_name || 'ASHBORNE !!';
  document.getElementById('played_at').value = toDatetimeLocal(item.played_at);
  document.getElementById('slot_price').value = item.slot_price ?? '';
  document.getElementById('slots_taken').value = item.slots_taken ?? 0;
  document.getElementById('total_income').value = item.total_income ?? 0;
  document.getElementById('finance_notes').value = item.finance_notes || '';
  syncFinanceVisibility();
  document.getElementById('match_played').value = item.match_played ?? 1;
  document.getElementById('booyah_count').value = item.booyah_count ?? (item.is_booyah ? 1 : 0);
  document.getElementById('placement').value = item.placement ?? '';
  document.getElementById('plc_points').value = parsePlcFallback(item);
  document.getElementById('kills').value = item.kills ?? '';
  document.getElementById('total_points').value = item.total_points ?? '';
  document.getElementById('is_booyah').checked = Boolean(item.is_booyah || Number(item.placement) === 1);
  setSelectedLineup(item.played_by || '');
  document.getElementById('resultText').value = item.result || '';
  document.getElementById('existingImageUrl').value = item.image_url || '';
  document.getElementById('existingVideoUrl').value = item.video_url || '';
  document.getElementById('currentImageNote').textContent = item.image_url ? 'Existing image attached (upload new to replace)' : '';
  document.getElementById('currentVideoNote').textContent = item.video_url ? 'Existing video attached (upload new to replace)' : '';
  document.getElementById('formHeading').textContent = `Edit Match: ${item.title}`;
  document.getElementById('submitBtn').textContent = 'Save Changes to Match ✓';
  document.getElementById('cancelEditBtn').hidden = false;
  renderThemePreview();
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetFormMode() {
  form.reset();
  document.getElementById('team_name').value = 'ASHBORNE !!';
  document.getElementById('slot_price').value = '';
  document.getElementById('slots_taken').value = '0';
  document.getElementById('total_income').value = '0';
  document.getElementById('finance_notes').value = '';
  syncFinanceVisibility();
  setSelectedLineup([]);
  document.getElementById('resultId').value = '';
  document.getElementById('existingImageUrl').value = '';
  document.getElementById('existingVideoUrl').value = '';
  document.getElementById('currentImageNote').textContent = '';
  document.getElementById('currentVideoNote').textContent = '';
  extractStatus.textContent = '';
  document.getElementById('formHeading').textContent = 'Publish Match Result';
  document.getElementById('submitBtn').textContent = 'Publish Match & Update Stats →';
  document.getElementById('cancelEditBtn').hidden = true;
  renderThemePreview();
}

document.getElementById('cancelEditBtn').addEventListener('click', resetFormMode);

async function load() {
  try {
    const d = await api('/api/esports');
    allResults = d.results || [];
    if (!list) return; // Publish-only page: no published list UI
    list.innerHTML = allResults.length
      ? allResults.map(x => `
        <div class="card admin-result-row">
          <div>
            <b>${esc(x.title)}</b>
            <span class="muted"> · ${esc(x.category)} · ${esc(x.match_name)}</span>
            <p class="muted" style="margin:4px 0;">
              ${x.placement ? `Rank #${esc(x.placement)} · ` : ''}
              ${x.kills !== null && x.kills !== undefined ? `${esc(x.kills)} ELIMS · ` : ''}
              ${x.total_points !== null && x.total_points !== undefined ? `${esc(x.total_points)} PTS · ` : ''}
              ${esc(x.result)}${x.played_by ? ` · <b>Played by:</b> ${esc(x.played_by)}` : ''}
            </p>
            <p class="muted" style="font-size:0.82rem;">
              ${new Date(x.played_at).toLocaleString()}
            </p>
          </div>
          <div class="admin-row-actions">
            <button class="btn ghost small" type="button" data-edit="${x.id}">✏️ Edit</button>
            <button class="btn danger small" type="button" data-del="${x.id}">Delete</button>
          </div>
        </div>
      `).join('')
      : '<p class="muted">No results published yet.</p>';

    list.querySelectorAll('[data-edit]').forEach(b => {
      b.onclick = () => startEdit(Number(b.dataset.edit));
    });
    list.querySelectorAll('[data-del]').forEach(b => {
      b.onclick = async () => {
        if (confirm('Delete this result?')) {
          await api('/api/esports', { json: { action: 'delete', id: b.dataset.del } });
          if (Number(document.getElementById('resultId').value) === Number(b.dataset.del)) resetFormMode();
          await load();
          if (typeof loadFinance === 'function') await loadFinance();
        }
      };
    });
  } catch (e) {
    if (list) list.textContent = e.message;
  }
}

form.onsubmit = async e => {
  e.preventDefault();
  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  msg.textContent = 'Saving match data…';
  try {
    const uploadedImg = await upload(document.getElementById('imageFile').files[0]);
    const uploadedVid = await upload(document.getElementById('videoFile').files[0]);
    const fd = Object.fromEntries(new FormData(form));
    const payload = {
      action: 'save',
      id: fd.id || undefined,
      title: fd.title,
      category: fd.category,
      match_name: fd.match_name,
      team_name: fd.team_name,
      played_by: getSelectedLineup(),
      result: fd.result,
      slot_price: fd.category === 'Scrim' ? fd.slot_price : 0,
      slots_taken: fd.category === 'Scrim' ? fd.slots_taken : 0,
      total_income: fd.category === 'Scrim' ? fd.total_income : 0,
      finance_notes: fd.category === 'Scrim' ? fd.finance_notes : '',
      match_played: fd.match_played,
      booyah_count: fd.booyah_count,
      plc_points: fd.plc_points,
      placement: fd.placement,
      kills: fd.kills,
      total_points: fd.total_points,
      is_booyah: document.getElementById('is_booyah').checked,
      played_at: new Date(fd.played_at).toISOString(),
      image_url: uploadedImg || fd.image_url || '',
      video_url: uploadedVid || fd.video_url || '',
    };
    const wasEdit = Boolean(fd.id);
    await api('/api/esports', { json: payload });
    msg.textContent = 'Saved successfully! Redirecting to Esports Hub…';
    if (window.showToast) window.showToast(wasEdit ? 'Match updated!' : 'Match published!');
    // Always return to results list (edit + publish)
    setTimeout(() => { location.href = '/esports'; }, 600);
    return;
  } catch (err) {
    msg.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
};

renderThemePreview();

// Finance is calculated from the Scrim result rows; this panel is read-only.
['slot_price', 'slots_taken', 'total_income'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', updateResultFinanceCalc);
});
document.getElementById('category').addEventListener('change', syncFinanceVisibility);
syncFinanceVisibility();

async function loadFinance() {
  const overall = document.getElementById('financeOverall');
  const rows = document.getElementById('financeRows');
  if (!overall || !rows) return;
  try {
    const data = await api('/api/esports-finance');
    const totals = data.overall || {};
    const profit = Number(totals.overall_profit || 0);
    const profitLabel = profit >= 0 ? 'Overall Profit' : 'Overall Loss';
    const profitColor = profit >= 0 ? '#22c55e' : '#ef4444';

    // Clean card grid — avoids long single-line text that blocks scrolling
    overall.innerHTML = `
      <div class="finance-summary-grid">
        <div class="finance-stat"><span>Total Cost</span><b>${money(totals.overall_total)}</b></div>
        <div class="finance-stat"><span>Total Income</span><b>${money(totals.overall_income)}</b></div>
        <div class="finance-stat"><span>${profitLabel}</span><b style="color:${profitColor}">${money(Math.abs(profit))}</b></div>
        <div class="finance-stat"><span>Slots Taken</span><b>${Number(totals.overall_slots || 0)}</b></div>
        <div class="finance-stat"><span>Scrims</span><b>${Number(totals.scrims_count || 0)}</b></div>
      </div>`;

    rows.innerHTML = (data.entries || []).length ? data.entries.map(x => {
      const net = Number(x.net_profit || 0);
      const netLabel = net >= 0 ? 'Profit' : 'Loss';
      const netColor = net >= 0 ? '#22c55e' : '#ef4444';
      const dateStr = new Date(x.played_at).toLocaleString();
      return `
      <div class="finance-row-card">
        <div class="finance-row-top">
          <b class="finance-row-title">${esc(x.scrim_name || 'Scrim')}</b>
          <time class="finance-row-date">${esc(dateStr)}</time>
        </div>
        <div class="finance-row-stats">
          <span>Cost/Slot <b>${money(x.slot_price)}</b></span>
          <span>Slots <b>${esc(x.slots_taken)}</b></span>
          <span>Cost <b>${money(x.total_cost)}</b></span>
          <span>Income <b>${money(x.total_income)}</b></span>
          <span class="finance-profit">${netLabel} <b style="color:${netColor}">${money(Math.abs(net))}</b></span>
        </div>
        ${x.notes ? `<small class="muted finance-notes">${esc(x.notes)}</small>` : ''}
      </div>`;
    }).join('') : '<p class="muted">No Scrim finance data yet. Publish a Scrim result to add finance details.</p>';
  } catch (err) {
    overall.textContent = err.message;
  }
}

window.me.then(async u => {
  if (!u || u.role !== 'admin') {
    if (form) form.innerHTML = '<div class="flash err">Admin access required. Sign in with an administrator account to publish or edit esports results.</div>';
    const finance = document.getElementById('financeOverview');
    if (finance) finance.hidden = true;
    return;
  }
  await loadRosterForLineup();
  await load();
  if (typeof loadFinance === 'function' && document.getElementById('financeOverall')) {
    await loadFinance();
  }
  // Open edit mode when coming from Esports Hub "Edit" button
  const params = new URLSearchParams(location.search);
  const editId = params.get('edit');
  if (editId) {
    startEdit(Number(editId));
    // Clean URL without reload
    history.replaceState({}, '', '/esports-admin');
  }
});
