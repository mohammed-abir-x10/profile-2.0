let all = [], filter = 'All', team = { team_name: 'Our Team', logo_url: null }, members = [], isAdmin = false, editingId = null;
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const results = $('results');

function parseFallbackNumbers(x) {
  let rank = x.placement != null ? Number(x.placement) : null;
  let kills = x.kills != null ? Number(x.kills) : null;
  let pts = x.total_points != null ? Number(x.total_points) : null;
  let booyah = Boolean(x.is_booyah || rank === 1);
  let plc = null;
  const txt = String(x.result || '');
  const plcMatch = txt.match(/PLC\s*(\d+)/i);
  if (plcMatch) plc = Number(plcMatch[1]);
  if (rank === null) {
    const m = txt.match(/#(\d+)/);
    if (m) rank = Number(m[1]);
  }
  if (kills === null) {
    const m = txt.match(/(\d+)\s*(?:kills?|elims?)/i);
    if (m) kills = Number(m[1]);
  }
  if (pts === null) {
    const m = txt.match(/(\d+)\s*pts?/i);
    if (m) pts = Number(m[1]);
  }
  if (!booyah && (rank === 1 || /booyah|1st place/i.test(txt))) booyah = true;
  return { rank, plc, kills, pts, booyah };
}

function updateOverallCalculator(rows) {
  const totalGames = rows.length;
  let booyahs = 0, totalKills = 0, totalPoints = 0;
  rows.forEach(r => {
    const n = parseFallbackNumbers(r);
    if (n.booyah) booyahs++;
    if (n.kills) totalKills += n.kills;
    if (n.pts) totalPoints += n.pts;
  });
  const winRate = totalGames > 0 ? Math.round((booyahs / totalGames) * 100) : 0;
  $('statMatches').textContent = String(totalGames);
  $('statBooyahs').textContent = String(booyahs);
  $('statKills').textContent = String(totalKills);
  $('statPoints').textContent = String(totalPoints);
  $('statWinRate').textContent = `${winRate}%`;
  $('calcFilterLabel').textContent = filter === 'All' ? 'ALL MATCHES' : `${filter.toUpperCase()} ONLY`;
}

function renderTeam() {
  $('teamName').textContent = team.team_name || 'Our Team';
  $('teamLogo').innerHTML = team.logo_url ? `<img src="${esc(team.logo_url)}" alt="Team logo">` : '<span>🏆</span>';
  $('rosterGrid').innerHTML = members.length ? members.map(m => `
    <article class="roster-card">
      <div class="roster-photo">${m.photo_url ? `<img src="${esc(m.photo_url)}" alt="${esc(m.in_game_name)}">` : '<span>👤</span>'}</div>
      <div class="roster-info">
        <span class="roster-role">${esc(m.member_role || 'Player')}</span>
        <h3>${esc(m.in_game_name)}</h3>
        <p>${esc(m.real_name)}</p>
        <div class="roster-uid">UID: <b>${esc(m.uid)}</b></div>
        ${isAdmin ? `<div class="private-info"><b>Admin-only details</b><span>Email: ${esc(m.contact_email || '—')}</span><span>Phone: ${esc(m.contact_phone || '—')}</span><span>Private notes: ${esc(m.private_notes || '—')}</span><span>Status: ${m.is_active ? 'Active' : 'Inactive'}</span><div class="roster-admin-actions"><button class="btn small ghost" data-edit-member="${m.id}">Edit</button><button class="btn small danger" data-delete-member="${m.id}">Delete</button></div></div>` : ''}
      </div>
    </article>
  `).join('') : '<div class="empty-results"><span>👥</span><h3>Roster coming soon</h3><p>Active team members will appear here.</p></div>';

  $('rosterGrid').querySelectorAll('[data-edit-member]').forEach(b => b.onclick = () => editMember(Number(b.dataset.editMember)));
  $('rosterGrid').querySelectorAll('[data-delete-member]').forEach(b => b.onclick = async () => {
    if (confirm('Remove this roster member?')) {
      await api('/api/esports-team', { json: { action: 'delete-member', id: b.dataset.deleteMember } });
      await loadTeam();
    }
  });
}

function renderResults() {
  const rows = all.filter(x => filter === 'All' || x.category === filter);
  updateOverallCalculator(rows);

  results.innerHTML = rows.length ? rows.map(x => {
    const n = parseFallbackNumbers(x);
    const focusTeam = x.team_name || team.team_name || 'ASHBORNE !!';
    const tag = focusTeam.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'ASH';
    return `
      <article class="feature-card esports-card">
        <div class="result-card-top">
          <span class="result-tag ${x.category === 'Scrim' ? 'scrim' : 'tournament'}">${esc(x.category)}</span>
          <time>${new Date(x.played_at).toLocaleString()}</time>
        </div>
        <h3>${esc(x.title)}</h3>
        <p><b>Match:</b> ${esc(x.match_name)}</p>
        <div class="ff-parchment-card">
          <div class="ff-p-top">
            <div style="font-weight:900;font-style:italic;font-size:0.78rem;padding-left:4px;">STANDINGS</div>
            <div class="ff-p-hdr">PLC</div>
            <div class="ff-p-hdr">ELIMS</div>
            <div class="ff-p-hdr">PTS</div>
          </div>
          <div class="ff-p-row">
            <div class="ff-p-rank"><span>${esc(n.rank ?? '—')}</span></div>
            <div class="ff-p-tag"><span>${esc(tag)}</span></div>
            <div class="ff-p-team"><span>${esc(focusTeam)}</span></div>
            <div class="ff-p-num">${esc(n.plc ?? '—')}</div>
            <div class="ff-p-num">${esc(n.kills ?? '—')}</div>
            <div class="ff-p-num">${esc(n.pts ?? '—')}</div>
          </div>
        </div>
        <p><b>Result:</b> ${esc(x.result)}</p>
        ${isAdmin && x.slot_price ? `<div class="secret-slot-pill">🔒 Admin Only · Slot Price: ${esc(x.slot_price)}</div>` : ''}
        ${isAdmin ? `<div style="margin-top:10px;"><a class="btn small ghost" href="/esports-admin">✏️ Edit in Admin</a></div>` : ''}
        ${x.image_url ? `<a href="${esc(x.image_url)}" target="_blank" rel="noopener"><img class="result-media" src="${esc(x.image_url)}" alt="Scorecard image"></a><a class="download-link" href="${esc(x.image_url)}" download>↓ Download image</a>` : ''}
        ${x.video_url ? `<div class="highlight-label">★ Match highlight</div><video class="result-media" controls preload="metadata" src="${esc(x.video_url)}"></video><a class="download-link" href="${esc(x.video_url)}" download>↓ Download highlight video</a>` : ''}
      </article>
    `;
  }).join('') : '<div class="empty-results"><span>🏆</span><h3>No results published yet</h3><p>Scrim and tournament results will appear here after an admin publishes them.</p></div>';
}

async function upload(file) {
  if (!file) return '';
  if (file.size > 4 * 1024 * 1024) throw Error(`${file.name} is larger than 4 MB.`);
  const r = await fetch('/api/upload', { method: 'POST', body: file });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || 'Upload failed');
  return d.url;
}

async function loadTeam() {
  const d = await api('/api/esports-team');
  team = d.team || team;
  members = d.members || [];
  isAdmin = !!d.isAdmin;
  renderTeam();
  if (isAdmin) {
    $('teamAdmin').hidden = false;
    $('teamNameInput').value = team.team_name || '';
  }
}

function editMember(id) {
  const m = members.find(x => x.id === id);
  if (!m) return;
  editingId = id;
  $('memberFormTitle').textContent = 'Edit roster member';
  $('memberId').value = m.id;
  $('memberReal').value = m.real_name || '';
  $('memberIgn').value = m.in_game_name || '';
  $('memberUid').value = m.uid || '';
  $('memberRole').value = m.member_role || 'Player';
  $('memberEmail').value = m.contact_email || '';
  $('memberPhone').value = m.contact_phone || '';
  $('memberNotes').value = m.private_notes || '';
  $('memberActive').checked = !!m.is_active;
  $('memberPhotoCurrent').value = m.photo_url || '';
  $('memberForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

$('teamForm').onsubmit = async e => {
  e.preventDefault();
  const msg = $('teamMsg');
  try {
    msg.textContent = 'Saving team profile…';
    const logo = await upload($('teamLogoFile').files[0]);
    await api('/api/esports-team', { json: { action: 'save-team', team_name: $('teamNameInput').value, logo_url: logo || team.logo_url || '' } });
    msg.textContent = 'Team profile saved.';
    await loadTeam();
  } catch (err) {
    msg.textContent = err.message;
  }
};

$('memberForm').onsubmit = async e => {
  e.preventDefault();
  const msg = $('memberMsg'), btn = $('memberSave');
  btn.disabled = true;
  try {
    msg.textContent = 'Saving roster member…';
    const photo = await upload($('memberPhoto').files[0]);
    await api('/api/esports-team', { json: { action: 'save-member', id: $('memberId').value || undefined, real_name: $('memberReal').value, in_game_name: $('memberIgn').value, uid: $('memberUid').value, member_role: $('memberRole').value, photo_url: photo || ($('memberPhotoCurrent').value || ''), contact_email: $('memberEmail').value, contact_phone: $('memberPhone').value, private_notes: $('memberNotes').value, is_active: $('memberActive').checked } });
    msg.textContent = 'Roster saved.';
    $('memberForm').reset();
    $('memberId').value = '';
    $('memberPhotoCurrent').value = '';
    $('memberFormTitle').textContent = 'Add roster member';
    await loadTeam();
  } catch (err) {
    msg.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
};

$('memberCancel').onclick = () => {
  $('memberForm').reset();
  $('memberId').value = '';
  $('memberPhotoCurrent').value = '';
  $('memberFormTitle').textContent = 'Add roster member';
  $('memberMsg').textContent = '';
};

document.querySelectorAll('.filter').forEach(b => b.onclick = () => {
  filter = b.dataset.filter;
  document.querySelectorAll('.filter').forEach(x => x.classList.toggle('on', x === b));
  renderResults();
});

Promise.all([
  api('/api/esports').then(d => {
    all = d.results || [];
    if (d.isAdmin) isAdmin = true;
    renderResults();
  }),
  loadTeam()
]).catch(e => {
  if (results) results.textContent = e.message;
});
