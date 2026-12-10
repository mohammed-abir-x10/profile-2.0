const form = document.getElementById('resultForm');
const msg = document.getElementById('msg');
const list = document.getElementById('adminResults');
const extractStatus = document.getElementById('extractStatus');
const previewBox = document.getElementById('liveThemePreview');
let allResults = [];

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
  document.getElementById('match_played').value = item.match_played ?? 1;
  document.getElementById('booyah_count').value = item.booyah_count ?? (item.is_booyah ? 1 : 0);
  document.getElementById('placement').value = item.placement ?? '';
  document.getElementById('plc_points').value = parsePlcFallback(item);
  document.getElementById('kills').value = item.kills ?? '';
  document.getElementById('total_points').value = item.total_points ?? '';
  document.getElementById('is_booyah').checked = Boolean(item.is_booyah || Number(item.placement) === 1);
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
              ${esc(x.result)}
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
          load();
        }
      };
    });
  } catch (e) {
    list.textContent = e.message;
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
      result: fd.result,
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
    await api('/api/esports', { json: payload });
    resetFormMode();
    msg.textContent = 'Saved successfully! Overall Free Fire stats and Esports Hub are updated.';
    if (window.showToast) window.showToast('Match saved & stats recalculated!');
    load();
  } catch (err) {
    msg.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
};

renderThemePreview();

window.me.then(u => {
  if (!u || u.role !== 'admin') {
    form.innerHTML = '<div class="flash err">Admin access required. Sign in with an administrator account to publish or edit esports results.</div>';
    return;
  }
  load();
});

// Private finance ledger: the endpoint enforces admin authorization on every request.
const financeForm = document.getElementById('financeForm');
const financeRows = document.getElementById('financeRows');
const money = v => `৳${Number(v || 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function updateFinanceCalc() {
  const price = Number(document.getElementById('financePrice').value || 0);
  const slots = Number(document.getElementById('financeSlots').value || 0);
  const income = Number(document.getElementById('financeIncome').value || 0);
  const cost = price * slots, profit = income - cost;
  document.getElementById('financeCalc').textContent = `Total Cost: ${money(cost)} · Income: ${money(income)} · ${profit >= 0 ? 'Profit' : 'Loss'}: ${money(Math.abs(profit))}`;
}
['financePrice', 'financeSlots', 'financeIncome'].forEach(id => document.getElementById(id).addEventListener('input', updateFinanceCalc));
function clearFinanceForm() {
  financeForm.reset();
  document.getElementById('financeId').value = '';
  document.getElementById('financeDate').value = new Date().toISOString().slice(0,10);
  document.getElementById('financeMsg').textContent = '';
  document.getElementById('financeSave').textContent = 'Save Finance Entry';
  updateFinanceCalc();
}
async function loadFinance() {
  try {
    const data = await api('/api/esports-finance');
    document.getElementById('financeOverall').textContent = `Total Cost: ${money(data.overall?.overall_total)} · Total Income: ${money(data.overall?.overall_income)} · ${Number(data.overall?.overall_profit || 0) >= 0 ? 'Overall Profit' : 'Overall Loss'}: ${money(Math.abs(Number(data.overall?.overall_profit || 0)))} · Slots Taken: ${Number(data.overall?.overall_slots || 0)} · Scrims: ${Number(data.overall?.scrims_count || 0)}`;
    financeRows.innerHTML = (data.entries || []).length ? data.entries.map(x => `
      <div class="card admin-result-row" style="padding:14px;margin:8px 0;">
        <div><b>${esc(x.scrim_name)}</b><p class="muted" style="margin:4px 0;">${esc(String(x.played_at).slice(0,10))} · Cost/Slot: ${money(x.slot_price)} · Slots: ${esc(x.slots_taken)} · Cost: ${money(x.total_cost)} · Income: ${money(x.total_income)} · <strong>${Number(x.net_profit || 0) >= 0 ? 'Profit' : 'Loss'}: ${money(Math.abs(Number(x.net_profit || 0)))}</strong></p>${x.notes ? `<small class="muted">${esc(x.notes)}</small>` : ''}</div>
        <div class="admin-row-actions"><button class="btn ghost small" type="button" data-fin-edit="${x.id}">Edit</button><button class="btn danger small" type="button" data-fin-del="${x.id}">Delete</button></div>
      </div>`).join('') : '<p class="muted">No finance entries yet.</p>';
    financeRows.querySelectorAll('[data-fin-edit]').forEach(btn => btn.onclick = () => {
      const x = data.entries.find(e => Number(e.id) === Number(btn.dataset.finEdit));
      if (!x) return;
      document.getElementById('financeId').value = x.id;
      document.getElementById('financeName').value = x.scrim_name;
      document.getElementById('financeDate').value = String(x.played_at).slice(0,10);
      document.getElementById('financePrice').value = x.slot_price;
      document.getElementById('financeSlots').value = x.slots_taken;
      document.getElementById('financeIncome').value = x.total_income ?? 0;
      document.getElementById('financeNotes').value = x.notes || '';
      document.getElementById('financeSave').textContent = 'Update Finance Entry';
      updateFinanceCalc();
      financeForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    financeRows.querySelectorAll('[data-fin-del]').forEach(btn => btn.onclick = async () => {
      if (!confirm('Delete this finance entry?')) return;
      await api('/api/esports-finance', { json: { action: 'delete', id: btn.dataset.finDel } });
      await loadFinance();
    });
  } catch (err) { financeRows.textContent = err.message; }
}
financeForm.onsubmit = async e => {
  e.preventDefault();
  const msg = document.getElementById('financeMsg');
  const btn = document.getElementById('financeSave');
  btn.disabled = true;
  try {
    await api('/api/esports-finance', { json: {
      id: document.getElementById('financeId').value || undefined,
      scrim_name: document.getElementById('financeName').value,
      played_at: document.getElementById('financeDate').value,
      slot_price: document.getElementById('financePrice').value,
      total_income: document.getElementById('financeIncome').value,
      slots_taken: document.getElementById('financeSlots').value,
      notes: document.getElementById('financeNotes').value
    }});
    msg.textContent = 'Finance entry saved.';
    clearFinanceForm();
    await loadFinance();
  } catch (err) { msg.textContent = err.message; }
  finally { btn.disabled = false; }
};
document.getElementById('financeCancel').addEventListener('click', clearFinanceForm);
clearFinanceForm();
window.me.then(u => { if (u?.role === 'admin') { document.getElementById('financeSection').hidden = false; loadFinance(); } });
