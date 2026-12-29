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
  let searchQuery = '';
  let selectedPlayerFilter = '';
  let selectedDateFilter = '';
  let activeDashTab = 'stats';
  let financeLoaded = false;
  let currentUser = null;

  const money = (v) => `৳${Number(v || 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  function openAdminDrawer(mode) {
    const drawer = document.getElementById('teamAdminDrawer');
    const teamForm = document.getElementById('teamForm');
    const memberForm = document.getElementById('memberForm');
    const teamBtn = document.getElementById('toggleTeamFormBtn');
    const memberBtn = document.getElementById('toggleMemberFormBtn');
    if (!drawer || !teamForm || !memberForm) return;

    const isSameOpen = !drawer.hidden && (
      (mode === 'team' && !teamForm.hidden) ||
      (mode === 'member' && !memberForm.hidden)
    );

    if (!mode || isSameOpen) {
      drawer.hidden = true;
      teamForm.hidden = true;
      memberForm.hidden = true;
      if (teamBtn) { teamBtn.classList.remove('on'); teamBtn.setAttribute('aria-expanded', 'false'); }
      if (memberBtn) { memberBtn.classList.remove('on'); memberBtn.setAttribute('aria-expanded', 'false'); }
      return;
    }

    drawer.hidden = false;
    teamForm.hidden = mode !== 'team';
    memberForm.hidden = mode !== 'member';
    if (teamBtn) {
      teamBtn.classList.toggle('on', mode === 'team');
      teamBtn.setAttribute('aria-expanded', String(mode === 'team'));
    }
    if (memberBtn) {
      memberBtn.classList.toggle('on', mode === 'member');
      memberBtn.setAttribute('aria-expanded', String(mode === 'member'));
    }
  }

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

  function animateCount(el, target, opts = {}) {
    if (!el) return;
    const isPct = opts.suffix === '%';
    const isRank = opts.isRank;
    if (isRank || target === '—' || Number.isNaN(Number(target))) {
      el.textContent = String(target);
      return;
    }
    const end = Number(target) || 0;
    const start = Number(String(el.textContent).replace(/[^\d.-]/g, '')) || 0;
    if (start === end && el.textContent !== '') {
      el.textContent = isPct ? `${end}%` : String(end);
      return;
    }
    const dur = 700;
    const t0 = performance.now();
    el.classList.add('stat-animating');
    function frame(now) {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = Math.round(start + (end - start) * eased);
      el.textContent = isPct ? `${val}%` : String(val);
      if (p < 1) requestAnimationFrame(frame);
      else {
        el.textContent = isPct ? `${end}%` : String(end);
        el.classList.remove('stat-animating');
      }
    }
    requestAnimationFrame(frame);
  }

  function computeInsights(items) {
    // items expected newest-first
    let bestRank = null;
    let killHigh = 0;
    let streakType = null;
    let streakLen = 0;
    const form = [];

    for (let i = 0; i < items.length; i++) {
      const r = items[i];
      const rank = r.placement !== null && r.placement !== undefined && Number(r.placement) > 0
        ? Number(r.placement) : null;
      const isWin = !!(r.is_booyah || rank === 1 || (r.booyah_count && Number(r.booyah_count) > 0));
      const isTop3 = rank !== null && rank <= 3;

      if (rank !== null && (bestRank === null || rank < bestRank)) bestRank = rank;
      if (r.kills !== null && r.kills !== undefined) {
        killHigh = Math.max(killHigh, Number(r.kills) || 0);
      }

      if (i < 5) {
        form.push(isWin ? 'w' : (isTop3 ? 't' : 'l'));
      }

      if (i === 0) {
        streakType = isWin ? 'w' : 'l';
        streakLen = 1;
      } else if (streakType) {
        const cur = isWin ? 'w' : 'l';
        if (cur === streakType) streakLen += 1;
        else streakType = null; // stop once broken when scanning newer→older
      }
    }

    return { bestRank, killHigh, form, streakType, streakLen };
  }

  function renderInsights(items) {
    const s = computeStats(items);
    const ins = computeInsights(items);

    const formEl = document.getElementById('recentFormDots');
    if (formEl) {
      if (!ins.form.length) {
        formEl.innerHTML = '<span class="form-empty">—</span>';
      } else {
        formEl.innerHTML = ins.form.map((f) => {
          const label = f === 'w' ? 'B' : (f === 't' ? 'T' : 'L');
          return `<span class="form-dot ${f}" title="${f === 'w' ? 'Booyah' : f === 't' ? 'Top 3' : 'Out'}">${label}</span>`;
        }).join('');
      }
    }

    const streakEl = document.getElementById('insightStreak');
    const streakSub = document.getElementById('insightStreakSub');
    if (streakEl) {
      if (ins.streakLen > 0 && ins.streakType) {
        streakEl.textContent = `${ins.streakLen}${ins.streakType === 'w' ? 'W' : 'L'}`;
        streakEl.style.color = ins.streakType === 'w' ? '#10b981' : '#f43f5e';
        if (streakSub) streakSub.textContent = ins.streakType === 'w' ? 'booyah streak' : 'loss streak';
      } else {
        streakEl.textContent = '—';
        streakEl.style.color = '';
        if (streakSub) streakSub.textContent = 'no active streak';
      }
    }

    const bestEl = document.getElementById('insightBestRank');
    if (bestEl) bestEl.textContent = ins.bestRank !== null ? `#${ins.bestRank}` : '—';

    const killEl = document.getElementById('insightKillHigh');
    if (killEl) killEl.textContent = ins.killHigh > 0 ? String(ins.killHigh) : '—';

    const wrEl = document.getElementById('insightWinRate');
    if (wrEl) wrEl.textContent = s.winRate;
    const gamesSub = document.getElementById('insightGamesSub');
    if (gamesSub) gamesSub.textContent = `${s.games} game${s.games === 1 ? '' : 's'} logged`;

    // Milestones
    const defs = [
      { key: 'first', test: s.games >= 1 },
      { key: 'hot', test: s.booyahs >= 3 },
      { key: 'elim', test: s.kills >= 50 },
      { key: 'champ', test: s.booyahs >= 10 },
      { key: 'vet', test: s.games >= 25 },
      { key: 'elite', test: s.games >= 50 }
    ];
    const grid = document.getElementById('milestoneGrid');
    if (grid) {
      const cards = grid.querySelectorAll('.milestone');
      let unlocked = 0;
      cards.forEach((card, i) => {
        const ok = defs[i] && defs[i].test;
        card.classList.toggle('unlocked', !!ok);
        card.classList.toggle('locked', !ok);
        if (ok) unlocked += 1;
      });
      const cnt = document.getElementById('milestoneCount');
      if (cnt) cnt.textContent = `${unlocked} UNLOCKED`;
    }
  }

  function renderStats(items) {
    const s = computeStats(items);
    animateCount(document.getElementById('statMatches'), s.games);
    animateCount(document.getElementById('statBooyahs'), s.booyahs);
    animateCount(document.getElementById('statTop1'), s.top1);
    animateCount(document.getElementById('statKills'), s.kills);
    animateCount(document.getElementById('statPlc'), s.plc);
    animateCount(document.getElementById('statPoints'), s.points);
    const avgEl = document.getElementById('statAvgRank');
    if (avgEl) avgEl.textContent = s.avgRank;
    animateCount(document.getElementById('statWinRate'), parseInt(s.winRate, 10) || 0, { suffix: '%' });
    if (calcFilterLabelEl) {
      calcFilterLabelEl.textContent = activeFilter === 'All' ? 'ALL MATCHES' : `${activeFilter.toUpperCase()}S`;
    }
    renderInsights(items);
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
    const dashTabs = document.getElementById('dashModeTabs');
    if (dashTabs) {
      dashTabs.hidden = !isAdmin;
    }
    if (teamAdminEl) {
      teamAdminEl.hidden = !isAdmin;
      if (isAdmin) {
        const nameInput = document.getElementById('teamNameInput');
        if (nameInput && !nameInput.value) nameInput.value = teamData.team_name || '';
        if (!financeLoaded) loadFinanceDashboard();
      }
    }
  }


  function populatePlayerFilterOptions() {
    const sel = document.getElementById('historyPlayerFilter');
    if (!sel) return;
    const prev = sel.value;
    const names = new Map();
    for (const m of rosterMembers) {
      const n = String(m.in_game_name || m.real_name || '').trim();
      if (n) names.set(n.toLowerCase(), n);
    }
    for (const r of allResults) {
      if (!r.played_by) continue;
      String(r.played_by).split(',').map(s => s.trim()).filter(Boolean).forEach(n => {
        if (!names.has(n.toLowerCase())) names.set(n.toLowerCase(), n);
      });
    }
    const sorted = Array.from(names.values()).sort((a, b) => a.localeCompare(b));
    sel.innerHTML = '<option value="">👤 All Players</option>' +
      sorted.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
    if (prev && Array.from(names.values()).some(n => n.toLowerCase() === prev.toLowerCase())) {
      sel.value = prev;
    }
  }


  function computePlayerStats(results) {
    const map = new Map(); // key: lower name -> stats
    for (const r of results) {
      const names = String(r.played_by || '').split(',').map(s => s.trim()).filter(Boolean);
      if (!names.length) continue;
      const mp = Math.max(1, Number(r.match_played) || 1);
      const bCount = r.booyah_count !== null && r.booyah_count !== undefined
        ? Math.max(0, Number(r.booyah_count) || 0)
        : (r.is_booyah || Number(r.placement) === 1 ? 1 : 0);
      const rank = r.placement !== null && r.placement !== undefined && Number(r.placement) > 0
        ? Number(r.placement) : null;
      const isTop1 = rank === 1 || Boolean(r.is_booyah);
      const cat = String(r.category || '').toLowerCase();

      for (const name of names) {
        const key = name.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            name,
            matches: 0,
            games: 0,
            booyahs: 0,
            top1: 0,
            rankSum: 0,
            rankCount: 0,
            tournaments: 0,
            scrims: 0,
          });
        }
        const s = map.get(key);
        s.matches += 1;
        s.games += mp;
        s.booyahs += bCount;
        if (isTop1) s.top1 += 1;
        if (rank !== null) {
          s.rankSum += rank;
          s.rankCount += 1;
        }
        if (cat === 'tournament') s.tournaments += 1;
        else if (cat === 'scrim') s.scrims += 1;
      }
    }
    return Array.from(map.values()).map((s) => {
      const avgRank = s.rankCount > 0 ? `#${(s.rankSum / s.rankCount).toFixed(1)}` : '—';
      const winRate = s.games > 0 ? Math.round((s.booyahs / s.games) * 100) : 0;
      return { ...s, avgRank, winRate };
    }).sort((a, b) => b.matches - a.matches || a.name.localeCompare(b.name));
  }

  function findRosterForPlayer(name) {
    const key = String(name || '').toLowerCase();
    return rosterMembers.find((m) => {
      const ign = String(m.in_game_name || '').trim().toLowerCase();
      const real = String(m.real_name || '').trim().toLowerCase();
      return ign === key || real === key;
    }) || null;
  }

  function renderPlayerCards() {
    const grid = document.getElementById('playerCardsGrid');
    const countEl = document.getElementById('playerCardsCount');
    if (!grid) return;

    // Use same category filter as overall (All / Tournament / Scrim) so cards match dashboard context
    const pool = activeFilter === 'All'
      ? allResults
      : allResults.filter((r) => String(r.category || '').toLowerCase() === activeFilter.toLowerCase());

    const stats = computePlayerStats(pool);
    if (countEl) countEl.textContent = `${stats.length} ${stats.length === 1 ? 'PLAYER' : 'PLAYERS'}`;

    if (!stats.length) {
      grid.innerHTML = '<p class="muted">No player lineup data yet. Publish matches with “Played by” to see player cards.</p>';
      return;
    }

    const activeKey = selectedPlayerFilter.trim().toLowerCase();

    grid.innerHTML = stats.map((s, idx) => {
      const member = findRosterForPlayer(s.name);
      const photo = member && member.photo_url && isSafeMediaUrl(member.photo_url)
        ? `<img src="${esc(member.photo_url)}" alt="${esc(s.name)}" loading="lazy">`
        : '<span class="player-card-emoji">🎮</span>';
      const role = member?.member_role ? esc(member.member_role) : 'Player';
      const isOn = activeKey && activeKey === s.name.toLowerCase();
      const rate = Math.max(0, Math.min(100, Number(s.winRate) || 0));
      const rankBadge = idx < 3
        ? `<span class="player-rank-badge rank-${idx + 1}">#${idx + 1}</span>`
        : `<span class="player-rank-badge">#${idx + 1}</span>`;
      return `
        <button type="button" class="player-stat-card${isOn ? ' is-active' : ''}" data-filter-player="${esc(s.name)}" title="Show matches for ${esc(s.name)}" style="animation-delay:${Math.min(idx * 0.05, 0.4)}s">
          <div class="player-stat-banner">
            ${rankBadge}
            <div class="player-stat-avatar">${photo}</div>
            <div class="player-stat-id">
              <span class="player-stat-role">${role}</span>
              <strong>${esc(s.name)}</strong>
              ${member?.real_name && member.real_name !== s.name ? `<small>${esc(member.real_name)}</small>` : ''}
            </div>
          </div>
          <div class="player-rate-block">
            <div class="player-rate-top">
              <span>Booyah rate</span>
              <b class="c-rate">${rate}%</b>
            </div>
            <div class="player-rate-track" aria-hidden="true">
              <span class="player-rate-fill" style="width:${rate}%"></span>
            </div>
          </div>
          <div class="player-stat-grid">
            <div class="ps-cell"><b>${s.matches}</b><span>Matches</span></div>
            <div class="ps-cell"><b>${s.games}</b><span>Games</span></div>
            <div class="ps-cell"><b class="c-booyah">${s.booyahs}</b><span>Booyahs</span></div>
            <div class="ps-cell"><b>${s.top1}</b><span>Top 1</span></div>
            <div class="ps-cell"><b>${esc(s.avgRank)}</b><span>Avg rank</span></div>
            <div class="ps-cell ps-split"><b>${s.tournaments}<small>/${s.scrims}</small></b><span>Tny / Scrim</span></div>
          </div>
          <div class="player-stat-meta">
            ${isOn ? '<span class="player-stat-active-pill">● Filtering</span>' : '<span class="player-stat-hint">Tap to filter matches →</span>'}
          </div>
        </button>`;
    }).join('');

    grid.querySelectorAll('[data-filter-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.filterPlayer || '';
        const sel = document.getElementById('historyPlayerFilter');
        if (selectedPlayerFilter.toLowerCase() === name.toLowerCase()) {
          selectedPlayerFilter = '';
          if (sel) sel.value = '';
        } else {
          selectedPlayerFilter = name;
          if (sel) sel.value = name;
        }
        renderResults();
        renderPlayerCards();
        document.getElementById('results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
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
          openAdminDrawer('member');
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
            (window.showToast ? showToast(err.message) : alert(err.message));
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

  function toLocalYmd(isoStr) {
    if (!isoStr) return '';
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  }

  function renderResults() {
    if (!resultsEl) return;
    const q = searchQuery.trim().toLowerCase();
    const pFilter = selectedPlayerFilter.trim().toLowerCase();
    const dFilter = selectedDateFilter.trim();

    const filtered = allResults.filter((r) => {
      if (activeFilter !== 'All' && String(r.category || '').toLowerCase() !== activeFilter.toLowerCase()) {
        return false;
      }
      if (pFilter) {
        const players = String(r.played_by || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        if (!players.includes(pFilter)) return false;
      }
      if (dFilter) {
        if (toLocalYmd(r.played_at) !== dFilter) return false;
      }
      if (q) {
        const hay = [r.title, r.match_name, r.team_name, r.result, r.played_by, r.finance_notes]
          .filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const resetBtn = document.getElementById('historyResetBtn');
    if (resetBtn) {
      resetBtn.hidden = !(q || pFilter || dFilter || activeFilter !== 'All');
    }

    const countEl = document.getElementById('filteredMatchCount');
    if (countEl) {
      countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'MATCH' : 'MATCHES'}`;
    }

    renderStats(filtered);
    renderPlayerCards();

    if (!filtered.length) {
      resultsEl.innerHTML = `
        <div class="empty-results">
          <span>🎮</span>
          <h3>No matching results found</h3>
          <p>Try clearing filters or publish a new match/scrim result.</p>
        </div>
      `;
      return;
    }

    const isAdmin = currentUser?.role === 'admin';

    resultsEl.innerHTML = filtered.map((r) => {
      const isScrim = String(r.category) === 'Scrim';
      const tagClass = isScrim ? 'result-tag scrim' : 'result-tag';
      const dateStr = r.played_at ? new Date(r.played_at).toLocaleString() : '';

      let financeBadgeHtml = '';
      if (isAdmin && isScrim && (r.slot_price !== undefined || r.total_income !== undefined)) {
        const cost = Number(r.slot_price || 0) * Number(r.slots_taken || 0);
        const income = Number(r.total_income || 0);
        const net = income - cost;
        const isPos = net >= 0;
        const cls = isPos ? 'scrim-net-pill is-profit' : 'scrim-net-pill is-loss';
        const sign = isPos ? '+' : '-';
        financeBadgeHtml = `
          <div class="scrim-finance-strip">
            <span class="${cls}">${sign}${money(Math.abs(net))} ${isPos ? 'Profit' : 'Loss'}</span>
            <span class="scrim-finance-detail">Cost ${money(cost)} · Income ${money(income)}</span>
          </div>
        `;
      }

      const lineupList = String(r.played_by || '').split(',').map(p => p.trim()).filter(Boolean);
      const lineupHtml = lineupList.length
        ? `
          <div class="match-lineup-row">
            <span class="match-lineup-label">Played by:</span>
            <div class="match-lineup-tags">
              ${lineupList.map(p => `<button type="button" class="lineup-tag lineup-tag-btn" data-quick-player="${esc(p)}" title="Filter matches by ${esc(p)}">${esc(p)}</button>`).join('')}
            </div>
          </div>
        `
        : '';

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

      const adminActions = isAdmin ? `
          <div class="result-admin-actions">
            <a class="btn ghost small" href="/esports-admin?edit=${encodeURIComponent(r.id)}">✏️ Edit</a>
            <button type="button" class="btn danger small" data-del-result="${esc(r.id)}">Delete</button>
          </div>
        ` : '';

      return `
        <article class="card esports-card">
          <div class="result-card-top">
            <span class="${tagClass}">${esc(r.category || 'Match')}</span>
            <time>${esc(dateStr)}</time>
          </div>
          <h3>${esc(r.title)}</h3>
          ${renderScoreboardCard(r)}
          ${financeBadgeHtml}
          <p class="esports-result-text">${esc(r.result || '')}</p>
          ${lineupHtml}
          ${imgHtml}
          ${vidHtml}
          ${adminActions}
        </article>
      `;
    }).join('');

    resultsEl.querySelectorAll('[data-del-result]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.delResult;
        if (!id || !confirm('Delete this match result?')) return;
        btn.disabled = true;
        try {
          await window.api('/api/esports', { json: { action: 'delete', id } });
          if (window.showToast) window.showToast('Match deleted');
          await loadResults();
          if (typeof loadFinanceDashboard === 'function') loadFinanceDashboard();
        } catch (err) {
          if (window.showToast) window.showToast(err.message || 'Delete failed');
          else (window.showToast ? showToast(err.message || 'Delete failed') : alert(err.message || 'Delete failed'));
          btn.disabled = false;
        }
      });
    });

    resultsEl.querySelectorAll('[data-quick-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.quickPlayer || '';
        const sel = document.getElementById('historyPlayerFilter');
        selectedPlayerFilter = selectedPlayerFilter.toLowerCase() === name.toLowerCase() ? '' : name;
        if (sel) sel.value = selectedPlayerFilter;
        renderResults();
      });
    });
  }

  async function loadTeam() {
    try {
      const data = await window.api('/api/esports-team');
      if (data.team) teamData = data.team;
      rosterMembers = Array.isArray(data.members) ? data.members : [];
      renderTeamHero();
      populatePlayerFilterOptions();
      renderPlayerCards();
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
      populatePlayerFilterOptions();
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

  async function loadFinanceDashboard() {
    const breakdownEl = document.getElementById('esportsFinanceBreakdown');
    if (!breakdownEl) return;
    try {
      const data = await window.api('/api/esports-finance');
      financeLoaded = true;
      const totals = data.overall || {};
      const profit = Number(totals.overall_profit || 0);
      const isProfit = profit >= 0;

      const setFin = (id, val, color) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = String(val);
        if (color) el.style.color = color;
      };

      setFin('finTotalCost', money(totals.overall_total));
      setFin('finTotalIncome', money(totals.overall_income));
      setFin('finNetProfit', money(Math.abs(profit)), isProfit ? '#10b981' : '#f43f5e');
      setFin('finNetLabel', isProfit ? 'OVERALL PROFIT' : 'OVERALL LOSS');
      setFin('finTotalSlots', Number(totals.overall_slots || 0));
      setFin('finScrimsCount', Number(totals.scrims_count || 0));

      const entries = Array.isArray(data.entries) ? data.entries : [];
      if (!entries.length) {
        breakdownEl.innerHTML = '<p class="muted" style="margin:0;">No Scrim finance entries yet. Publish a Scrim result in Match Manager to track costs & income.</p>';
        return;
      }

      breakdownEl.innerHTML = `
        <details class="finance-details">
          <summary>View Scrim-by-Scrim Finance Breakdown (${entries.length})</summary>
          <div class="finance-mini-list">
            ${entries.map((x) => {
              const net = Number(x.net_profit || 0);
              const netClr = net >= 0 ? '#10b981' : '#f43f5e';
              const netTag = net >= 0 ? 'Profit' : 'Loss';
              const dateStr = x.played_at ? new Date(x.played_at).toLocaleDateString() : '';
              return `
                <div class="finance-mini-row">
                  <div>
                    <b>${esc(x.scrim_name || 'Scrim')}</b>
                    <span class="muted"> · ${esc(dateStr)} (${esc(x.slots_taken)} slot${Number(x.slots_taken) === 1 ? '' : 's'} @ ${money(x.slot_price)})</span>
                    ${x.notes ? `<div class="muted" style="font-size:0.78rem;margin-top:2px;">${esc(x.notes)}</div>` : ''}
                  </div>
                  <div class="finance-mini-nums">
                    <span>Cost <b>${money(x.total_cost)}</b></span>
                    <span>Income <b>${money(x.total_income)}</b></span>
                    <span style="color:${netClr};font-weight:700;">${netTag}: ${money(Math.abs(net))}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </details>
      `;
    } catch (err) {
      breakdownEl.innerHTML = `<p class="muted">${esc(err.message)}</p>`;
    }
  }

  function switchDashTab(tab) {
    activeDashTab = tab === 'finance' ? 'finance' : 'stats';
    const statsPane = document.getElementById('dashStatsPane');
    const financePane = document.getElementById('dashFinancePane');
    const headingEl = statsPane?.closest('section')?.querySelector('h2');
    const subEl = statsPane?.closest('section')?.querySelector('p.muted');

    if (statsPane) statsPane.hidden = activeDashTab !== 'stats';
    if (financePane) financePane.hidden = activeDashTab !== 'finance';

    if (headingEl) {
      headingEl.textContent = activeDashTab === 'finance' ? 'Scrim Finance Dashboard' : 'Lifetime Free Fire Stats';
    }
    if (subEl) {
      subEl.textContent = activeDashTab === 'finance'
        ? 'Private admin summary of Scrim slot costs, income, and net profit/loss.'
        : 'Auto-calculated from all published matches.';
    }
    if (calcFilterLabelEl) {
      calcFilterLabelEl.textContent = activeDashTab === 'finance'
        ? 'ADMIN ONLY'
        : (activeFilter === 'All' ? 'ALL MATCHES' : `${activeFilter.toUpperCase()}S`);
    }

    document.querySelectorAll('[data-dash-tab]').forEach((b) => {
      const active = b.dataset.dashTab === activeDashTab;
      b.classList.toggle('on', active);
      b.classList.toggle('ghost', !active);
    });

    if (activeDashTab === 'finance' && !financeLoaded) {
      loadFinanceDashboard();
    }
  }

  document.querySelectorAll('[data-dash-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchDashTab(btn.dataset.dashTab));
  });

  document.getElementById('toggleTeamFormBtn')?.addEventListener('click', () => openAdminDrawer('team'));
  document.getElementById('toggleMemberFormBtn')?.addEventListener('click', () => {
    resetMemberForm();
    openAdminDrawer('member');
  });
  document.querySelectorAll('[data-close-admin-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => openAdminDrawer(null));
  });


  document.getElementById('historySearch')?.addEventListener('input', (e) => {
    searchQuery = e.target.value || '';
    renderResults();
  });

  document.getElementById('historyPlayerFilter')?.addEventListener('change', (e) => {
    selectedPlayerFilter = e.target.value || '';
    renderResults();
  });

  document.getElementById('historyDateFilter')?.addEventListener('change', (e) => {
    selectedDateFilter = e.target.value || '';
    renderResults();
  });

  document.getElementById('historyResetBtn')?.addEventListener('click', () => {
    activeFilter = 'All';
    searchQuery = '';
    selectedPlayerFilter = '';
    selectedDateFilter = '';
    const sEl = document.getElementById('historySearch');
    const pEl = document.getElementById('historyPlayerFilter');
    const dEl = document.getElementById('historyDateFilter');
    if (sEl) sEl.value = '';
    if (pEl) pEl.value = '';
    if (dEl) dEl.value = '';
    document.querySelectorAll('.filter[data-filter]').forEach((b) => {
      const isAll = b.dataset.filter === 'All';
      b.classList.toggle('on', isAll);
      b.classList.toggle('ghost', !isAll);
    });
    renderResults();
  });

  // Player cards: closed by default
  document.getElementById('togglePlayerCardsBtn')?.addEventListener('click', () => {
    const drawer = document.getElementById('playerCardsDrawer');
    const btn = document.getElementById('togglePlayerCardsBtn');
    if (!drawer || !btn) return;
    const open = drawer.hasAttribute('hidden');
    if (open) {
      drawer.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      btn.classList.add('on');
      btn.textContent = '▼ Hide Player Cards';
      renderPlayerCards();
    } else {
      drawer.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      btn.classList.remove('on');
      btn.textContent = '▶ Show Player Cards';
    }
  });

  bindAdminForms();

  (window.me || Promise.resolve(null)).then((user) => {
    currentUser = user;
    renderTeamHero();
    renderRoster();
    renderResults();
  });

  loadTeam();
  loadResults();
})();
