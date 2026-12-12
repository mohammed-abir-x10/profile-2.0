(function () {
  const resultsEl = document.getElementById('results');
  const rosterGridEl = document.getElementById('rosterGrid');
  const teamNameEl = document.getElementById('teamName');
  const teamLogoEl = document.getElementById('teamLogo');
  const adminPublishSlotEl = document.getElementById('adminPublishSlot');
  const teamAdminEl = document.getElementById('teamAdmin');
  const calcFilterLabelEl = document.getElementById('calcFilterLabel');

  let allResults = [];
  let teamData = { team_name: 'Our Team', logo_url: null };
  let rosterMembers = [];
  let activeFilter = 'All';
  let currentUser = null;

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));

  const isSafeMediaUrl = (u) => {
    if (!u) return false;
    const s = String(u).trim();
    return /^https?:\/\//i.test(s) || s.startsWith('/');
  };

  function parsePlcFromResultText(text) {
    if (!text) return null;
    const m = String(text).match(/PLC\s*(\d+)/i);
    return m ? Number(m[1]) : null;
  }

  function computeStats(items) {
    let games = 0;
    let booyahs = 0;
    let top1 = 0;
    let kills = 0;
    let plc = 0;
    let points = 0;
    let rankSum = 0;
    let rankCount = 0;

    for (const r of items) {
      const mp = Math.max(1, Number(r.match_played) || 1);
      games += mp;

      const bCount = r.booyah_count !== null && r.booyah_count !== undefined
        ? Math.max(0, Number(r.booyah_count) || 0)
        : (r.is_booyah || Number(r.placement) === 1 ? 1 : 0);
      booyahs += bCount;

      const rank = r.placement !== null && r.placement !== undefined && Number(r.placement) > 0
        ? Number(r.placement)
        : null;
      if (rank === 1 || r.is_booyah) top1 += 1;
      if (rank !== null) {
        rankSum += rank;
        rankCount += 1;
      }

      if (r.kills !== null && r.kills !== undefined) kills += Math.max(0, Number(r.kills) || 0);

      const plcVal = r.plc_points !== null && r.plc_points !== undefined
        ? Number(r.plc_points)
        : parsePlcFromResultText(r.result);
      if (plcVal !== null && Number.isFinite(plcVal)) plc += Math.max(0, plcVal);

      if (r.total_points !== null && r.total_points !== undefined) {
        points += Math.max(0, Number(r.total_points) || 0);
      }
    }

    const avgRank = rankCount > 0 ? `#${(rankSum / rankCount).toFixed(1)}` : '—';
    const winRate = games > 0 ? `${Math.round((booyahs / games) * 100)}%` : '0%';

    return { games, booyahs, top1, kills, plc, points, avgRank, winRate };
  }

  function renderStats(items) {
    const s = computeStats(items);
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    setText('statMatches', s.games);
    setText('statBooyahs', s.booyahs);
    setText('statTop1', s.top1);
    setText('statKills', s.kills);
    setText('statPlc', s.plc);
    setText('statPoints', s.points);
    setText('statAvgRank', s.avgRank);
    setText('statWinRate', s.winRate);
    if (calcFilterLabelEl) {
      calcFilterLabelEl.textContent = activeFilter === 'All' ? 'ALL MATCHES' : `${activeFilter.toUpperCase()}S`;
    }
  }

  function renderTeamHero() {
    if (teamNameEl) {
      teamNameEl.textContent = teamData.team_name || 'Our Team';
    }
    if (teamLogoEl) {
      if (teamData.logo_url && isSafeMediaUrl(teamData.logo_url)) {
        teamLogoEl.innerHTML = `<img src="${esc(teamData.logo_url)}" alt="${esc(teamData.team_name || 'Team Logo')}">`;
      } else {
        teamLogoEl.innerHTML = '<span>🏆</span>';
      }
    }
    const isAdmin = currentUser?.role === 'admin';
    if (adminPublishSlotEl) {
      adminPublishSlotEl.innerHTML = isAdmin
        ? '<a class="btn publish-btn" href="/esports-admin">＋ Publish Match Result</a>'
        : '';
    }
    if (teamAdminEl) {
      teamAdminEl.hidden = !isAdmin;
      if (isAdmin) {
        const nameInput = document.getElementById('teamNameInput');
        if (nameInput && !nameInput.value) nameInput.value = teamData.team_name || '';
      }
    }
  }

  function renderRoster() {
    if (!rosterGridEl) return;
    if (!rosterMembers.length) {
      rosterGridEl.innerHTML = '<p class="muted">No active roster members added yet.</p>';
      return;
    }
    const isAdmin = currentUser?.role === 'admin';
    rosterGridEl.innerHTML = rosterMembers.map((m) => {
      const photoHtml = m.photo_url && isSafeMediaUrl(m.photo_url)
        ? `<img src="${esc(m.photo_url)}" alt="${esc(m.in_game_name || m.real_name)}" loading="lazy">`
        : '<span>🎮</span>';
      const adminBlock = isAdmin
        ? `
          <div style="margin-top:8px;font-size:0.78rem;color:var(--secondary-text-clr);">
            ${m.contact_email ? `<div>📧 ${esc(m.contact_email)}</div>` : ''}
            ${m.contact_phone ? `<div>📞 ${esc(m.contact_phone)}</div>` : ''}
            ${m.private_notes ? `<div>📝 ${esc(m.private_notes)}</div>` : ''}
            ${!m.is_active ? '<div style="color:#fbbf24;">● Inactive</div>' : ''}
            <div style="display:flex;gap:6px;margin-top:6px;">
              <button class="btn ghost small" type="button" data-edit-member="${m.id}">Edit</button>
              <button class="btn danger small" type="button" data-del-member="${m.id}">Delete</button>
            </div>
          </div>
        `
        : '';

      return `
        <article class="roster-card">
          <div class="roster-photo">${photoHtml}</div>
          <div class="roster-info">
            <span class="roster-role">${esc(m.member_role || 'Player')}</span>
            <h3>${esc(m.in_game_name)}</h3>
            <p>${esc(m.real_name)}</p>
            <div class="roster-uid">UID: ${esc(m.uid)}</div>
            ${adminBlock}
          </div>
        </article>
      `;
    }).join('');

    if (isAdmin) {
      rosterGridEl.querySelectorAll('[data-edit-member]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const member = rosterMembers.find((x) => Number(x.id) === Number(btn.dataset.editMember));
          if (!member) return;
          document.getElementById('memberFormTitle').textContent = 'Edit roster member';
          document.getElementById('memberId').value = member.id;
          document.getElementById('memberPhotoCurrent').value = member.photo_url || '';
          document.getElementById('memberReal').value = member.real_name || '';
          document.getElementById('memberIgn').value = member.in_game_name || '';
          document.getElementById('memberUid').value = member.uid || '';
          document.getElementById('memberRole').value = member.member_role || 'Player';
          document.getElementById('memberEmail').value = member.contact_email || '';
          document.getElementById('memberPhone').value = member.contact_phone || '';
          document.getElementById('memberNotes').value = member.private_notes || '';
          document.getElementById('memberActive').checked = member.is_active !== false;
          document.getElementById('memberForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      });

      rosterGridEl.querySelectorAll('[data-del-member]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Remove this roster member?')) return;
          try {
            await window.api('/api/esports-team', { json: { action: 'delete-member', id: Number(btn.dataset.delMember) } });
            if (window.showToast) window.showToast('Roster member removed');
            await loadTeam();
          } catch (err) {
            alert(err.message);
          }
        });
      });
    }
  }

  function renderScoreboardCard(r) {
    const teamLabel = r.team_name || teamData.team_name || 'ASHBORNE !!';
    const rank = r.placement ?? (r.is_booyah ? 1 : '—');
    const mp = r.match_played ?? 1;
    const booyah = r.booyah_count ?? (r.is_booyah || Number(r.placement) === 1 ? 1 : 0);
    const plc = r.plc_points !== null && r.plc_points !== undefined ? r.plc_points : (parsePlcFromResultText(r.result) ?? 0);
    const elims = r.kills ?? 0;
    const pts = r.total_points ?? 0;

    const logoHtml = teamData.logo_url && isSafeMediaUrl(teamData.logo_url)
      ? `<img class="ff-p-team-logo" src="${esc(teamData.logo_url)}" alt="" loading="lazy">`
      : '<span class="ff-p-team-logo-fallback">🏆</span>';

    return `
      <div class="ff-parchment-card">
        <div class="ff-p-top">
          <div class="ff-p-heading">${esc(r.match_name || 'STANDINGS')}</div>
          <span class="ff-p-hdr">MP</span>
          <span class="ff-p-hdr">BOOYAH</span>
          <span class="ff-p-hdr">PLC</span>
          <span class="ff-p-hdr">ELIMS</span>
          <span class="ff-p-hdr">PTS</span>
        </div>
        <div class="ff-p-row">
          <div class="ff-p-rank"><span>${esc(rank)}</span></div>
          <div class="ff-p-team-cell">
            ${logoHtml}
            <span class="ff-p-team-name">${esc(teamLabel)}</span>
          </div>
          <div class="ff-p-num">${esc(mp)}</div>
          <div class="ff-p-num">${esc(booyah)}</div>
          <div class="ff-p-num">${esc(plc)}</div>
          <div class="ff-p-num">${esc(elims)}</div>
          <div class="ff-p-num">${esc(pts)}</div>
        </div>
      </div>
    `;
  }

  function renderResults() {
    if (!resultsEl) return;
    const filtered = activeFilter === 'All'
      ? allResults
      : allResults.filter((r) => String(r.category || '').toLowerCase() === activeFilter.toLowerCase());

    renderStats(filtered);

    if (!filtered.length) {
      resultsEl.innerHTML = `
        <div class="empty-results">
          <span>🎮</span>
          <h3>No ${activeFilter === 'All' ? 'esports' : esc(activeFilter.toLowerCase())} results yet</h3>
          <p>Match scorecards and results will appear here once published.</p>
        </div>
      `;
      return;
    }

    resultsEl.innerHTML = filtered.map((r) => {
      const isScrim = String(r.category) === 'Scrim';
      const tagClass = isScrim ? 'result-tag scrim' : 'result-tag';
      const dateStr = r.played_at ? new Date(r.played_at).toLocaleString() : '';

      const imgHtml = r.image_url && isSafeMediaUrl(r.image_url)
        ? `
          <img class="result-media" src="${esc(r.image_url)}" alt="${esc(r.title)}" loading="lazy">
          <div class="esports-result-actions">
            <a class="download-link" href="${esc(r.image_url)}" download target="_blank" rel="noopener">⬇ Download Image</a>
          </div>
        `
        : '';

      const vidHtml = r.video_url && isSafeMediaUrl(r.video_url)
        ? `
          <p class="highlight-label">🎬 Match Highlight</p>
          <video class="result-media" src="${esc(r.video_url)}" controls playsinline preload="metadata"></video>
          <div class="esports-result-actions">
            <a class="download-link" href="${esc(r.video_url)}" download target="_blank" rel="noopener">⬇ Download Video</a>
          </div>
        `
        : '';

      return `
        <article class="card esports-card">
          <div class="result-card-top">
            <span class="${tagClass}">${esc(r.category || 'Match')}</span>
            <time>${esc(dateStr)}</time>
          </div>
          <h3>${esc(r.title)}</h3>
          ${renderScoreboardCard(r)}
          <p class="esports-result-text">${esc(r.result || '')}</p>
          ${imgHtml}
          ${vidHtml}
        </article>
      `;
    }).join('');
  }

  async function loadTeam() {
    try {
      const data = await window.api('/api/esports-team');
      if (data.team) teamData = data.team;
      rosterMembers = Array.isArray(data.members) ? data.members : [];
      renderTeamHero();
      renderRoster();
      renderResults();
    } catch (err) {
      if (rosterGridEl) {
        rosterGridEl.innerHTML = `<p class="muted">Could not load roster: ${esc(err.message)}</p>`;
      }
    }
  }

  async function loadResults() {
    if (!resultsEl) return;
    try {
      const data = await window.api('/api/esports');
      allResults = Array.isArray(data.results) ? data.results : [];
      renderResults();
    } catch (err) {
      resultsEl.innerHTML = `
        <div class="empty-results">
          <span>⚠️</span>
          <h3>Failed to load esports results</h3>
          <p>${esc(err.message)}</p>
        </div>
      `;
    }
  }

  async function uploadBlobFile(file) {
    if (!file) return '';
    if (file.size > 4 * 1024 * 1024) throw new Error(`${file.name} exceeds the 4 MB limit.`);
    const res = await fetch('/api/upload', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Upload-Filename': encodeURIComponent(file.name)
      },
      body: file
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.url;
  }

  function bindAdminForms() {
    const teamForm = document.getElementById('teamForm');
    if (teamForm) {
      teamForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const msgEl = document.getElementById('teamMsg');
        if (msgEl) msgEl.textContent = 'Saving team profile…';
        try {
          const file = document.getElementById('teamLogoFile')?.files?.[0];
          const logoUrl = file ? await uploadBlobFile(file) : (teamData.logo_url || '');
          const teamName = document.getElementById('teamNameInput')?.value?.trim() || '';
          await window.api('/api/esports-team', {
            json: { action: 'save-team', team_name: teamName, logo_url: logoUrl }
          });
          if (msgEl) msgEl.textContent = 'Team profile saved!';
          if (window.showToast) window.showToast('Team profile updated');
          await loadTeam();
        } catch (err) {
          if (msgEl) msgEl.textContent = err.message;
        }
      });
    }

    const memberForm = document.getElementById('memberForm');
    if (memberForm) {
      memberForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const msgEl = document.getElementById('memberMsg');
        if (msgEl) msgEl.textContent = 'Saving member…';
        try {
          const photoFile = document.getElementById('memberPhoto')?.files?.[0];
          const uploadedPhoto = photoFile
            ? await uploadBlobFile(photoFile)
            : (document.getElementById('memberPhotoCurrent')?.value || '');

          await window.api('/api/esports-team', {
            json: {
              action: 'save-member',
              id: Number(document.getElementById('memberId')?.value) || 0,
              real_name: document.getElementById('memberReal')?.value?.trim() || '',
              in_game_name: document.getElementById('memberIgn')?.value?.trim() || '',
              uid: document.getElementById('memberUid')?.value?.trim() || '',
              member_role: document.getElementById('memberRole')?.value?.trim() || 'Player',
              photo_url: uploadedPhoto,
              contact_email: document.getElementById('memberEmail')?.value?.trim() || '',
              contact_phone: document.getElementById('memberPhone')?.value?.trim() || '',
              private_notes: document.getElementById('memberNotes')?.value?.trim() || '',
              is_active: Boolean(document.getElementById('memberActive')?.checked)
            }
          });
          if (msgEl) msgEl.textContent = 'Roster member saved!';
          if (window.showToast) window.showToast('Roster member saved');
          resetMemberForm();
          await loadTeam();
        } catch (err) {
          if (msgEl) msgEl.textContent = err.message;
        }
      });
    }

    const cancelBtn = document.getElementById('memberCancel');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', resetMemberForm);
    }
  }

  function resetMemberForm() {
    document.getElementById('memberForm')?.reset();
    const titleEl = document.getElementById('memberFormTitle');
    if (titleEl) titleEl.textContent = 'Add roster member';
    const idEl = document.getElementById('memberId');
    if (idEl) idEl.value = '';
    const photoCurEl = document.getElementById('memberPhotoCurrent');
    if (photoCurEl) photoCurEl.value = '';
    const activeEl = document.getElementById('memberActive');
    if (activeEl) activeEl.checked = true;
  }

  document.querySelectorAll('.filter[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter || 'All';
      document.querySelectorAll('.filter[data-filter]').forEach((b) => {
        b.classList.toggle('on', b === btn);
        b.classList.toggle('ghost', b !== btn);
      });
      renderResults();
    });
  });

  bindAdminForms();

  (window.me || Promise.resolve(null)).then((user) => {
    currentUser = user;
    renderTeamHero();
    renderRoster();
  });

  loadTeam();
  loadResults();
})();
