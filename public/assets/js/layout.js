// Builds the responsive glass topbar on every page, injects smooth theme animations, and provides api() & toast().
(function () {
  // Stylesheet order: theme-pro -> premium -> polish (the last one wins; theme-pro used to load AFTER premium and overrode it)
  function cssLink(name) {
    let l = document.querySelector('link[href*="' + name + '"]');
    if (!l) { l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/css/' + name; }
    return l;
  }
  const premLink = cssLink('premium.css'), themeLink = cssLink('theme-pro.css');
  if (!premLink.isConnected) document.head.appendChild(premLink);
  premLink.before(themeLink);
  document.head.appendChild(cssLink('polish.css'));

  // Finishing touches: favicon, description, theme colour (only when a page lacks them)
  if (!document.querySelector('link[rel~="icon"]')) {
    const ic = document.createElement('link'); ic.rel = 'icon';
    ic.href = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop stop-color='%237d6dff'/%3E%3Cstop offset='1' stop-color='%232ee3ff'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='18' fill='%2311141f'/%3E%3Ctext x='32' y='43' font-family='Arial' font-weight='800' font-size='30' text-anchor='middle' fill='url(%23g)'%3EA%3C/text%3E%3C/svg%3E";
    document.head.appendChild(ic);
  }
  if (!document.querySelector('meta[name="description"]')) {
    const m = document.createElement('meta'); m.name = 'description';
    m.content = 'Mohammed Abir: esports athlete, programmer and creator. Portfolio, games, esports results and AI tools.';
    document.head.appendChild(m);
  }
  if (!document.querySelector('meta[name="theme-color"]')) {
    const m = document.createElement('meta'); m.name = 'theme-color'; m.content = '#06070c'; document.head.appendChild(m);
  }

  // Toast helper
  window.showToast = function (msg, duration = 3000) {
    let box = document.getElementById('toastContainer');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toastContainer';
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = 'toast-msg';
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(10px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, duration);
  };

  // fetch helper: JSON in, JSON out, throws Error(message) on failure
  window.api = async function (path, options) {
    const opts = Object.assign({ headers: {} }, options || {});
    if (opts.json !== undefined) {
      opts.method = opts.method || 'POST';
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.json);
    }
    const res = await fetch(path, opts);
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) throw new Error(data.error || 'Request failed (' + res.status + ')');
    return data;
  };

  const page = document.body.dataset.page || '';
  const nav = document.createElement('nav');
  nav.id = 'topbar';
  nav.setAttribute('aria-label', 'Main navigation');
  nav.innerHTML = '<a class="brand" href="/">ABIR<span>.</span></a><button class="nav-toggle" aria-label="Toggle navigation" aria-expanded="false">☰</button><div class="nav-links"></div>';
  const links = nav.querySelector('.nav-links');

  function item(key, href, label) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    if (page === key) {
      a.className = 'active';
      a.setAttribute('aria-current', 'page');
    }
    links.appendChild(a);
    return a;
  }

  item('home', '/', 'Home');
  item('games', '/games', 'Games');
  item('esports', '/esports', 'Esports');
  item('generator', '/image-generator', 'AI Studio');
  item('dashboard', '/dashboard', 'Dashboard');
  document.body.prepend(nav);

  // skip link + back-to-top button
  const mainEl = document.querySelector('main');
  if (mainEl) {
    mainEl.id = mainEl.id || 'main';
    const skip = document.createElement('a'); skip.className = 'skip-link'; skip.href = '#' + mainEl.id; skip.textContent = 'Skip to content';
    document.body.prepend(skip);
  }
  const top = document.createElement('button');
  top.className = 'to-top'; top.type = 'button'; top.setAttribute('aria-label', 'Back to top'); top.innerHTML = '&uarr;';
  top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.body.appendChild(top);

  // a broken profile photo falls back to initials instead of leaving an empty hole
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && t.classList.contains('profile-img') && !t.dataset.fb) {
      t.dataset.fb = '1';
      t.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Crect width='200' height='200' fill='%23181c2b'/%3E%3Ctext x='100' y='124' font-family='Arial' font-weight='800' font-size='80' text-anchor='middle' fill='%23aaa0ff'%3EMA%3C/text%3E%3C/svg%3E";
    }
  }, true);

  const toggle = nav.querySelector('.nav-toggle');
  function setMenu(open) {
    links.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '✕' : '☰';
  }
  toggle.addEventListener('click', () => setMenu(!links.classList.contains('open')));
  // close the mobile menu after choosing a page, pressing Escape, or tapping outside
  links.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  document.addEventListener('pointerdown', (e) => { if (!nav.contains(e.target)) setMenu(false); });

  // glass navbar gets denser once the page scrolls
  let navTick = false;
  function navState() {
    nav.classList.toggle('is-scrolled', window.scrollY > 12);
    top.classList.toggle('show', window.scrollY > 600);
    navTick = false;
  }
  window.addEventListener('scroll', () => {
    if (!navTick) { navTick = true; requestAnimationFrame(navState); }
  }, { passive: true });
  navState();

  // cursor spotlight on cards (mouse/trackpad only, throttled to one update per frame)
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let spot = null, sx = 0, sy = 0, spotTick = false;
    document.addEventListener('pointermove', (e) => {
      const card = e.target.closest && e.target.closest('.feature-card, .work-card, .mode-card, .roster-card, .esports-card');
      if (!card) return;
      spot = card; sx = e.clientX; sy = e.clientY;
      if (spotTick) return;
      spotTick = true;
      requestAnimationFrame(() => {
        const r = spot.getBoundingClientRect();
        spot.style.setProperty('--mx', (sx - r.left) + 'px');
        spot.style.setProperty('--my', (sy - r.top) + 'px');
        spotTick = false;
      });
    }, { passive: true });
  }

  // IntersectionObserver for smooth scroll reveal
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });

  window.observeReveal = function () {
    document.querySelectorAll('.feature-card, .work-card, .mode-card, .roster-card, .esports-card').forEach((el, i) => {
      if (!el.classList.contains('reveal-item')) {
        el.classList.add('reveal-item');
        el.style.transitionDelay = Math.min(i * 45, 320) + 'ms';
        io.observe(el);
      }
    });
  };
  window.observeReveal();
  new MutationObserver(() => window.observeReveal()).observe(document.body, { childList: true, subtree: true });

  // Login state
  window.me = window.api('/api/auth?action=me').then((d) => d.user).catch(() => null);
  window.me.then((user) => {
    if (user) {
      const pLink = item('profile', '/profile', user.display_name || user.username);
      if (user.avatar_url) {
        pLink.innerHTML = `<img src="${user.avatar_url}" alt="" style="width:22px;height:22px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:6px;">${user.display_name || user.username}`;
      }
      if (user.role === 'admin') {
        item('admin', '/admin', 'Admin');
      }
      const out = item('logout', '#', 'Logout');
      out.addEventListener('click', async (e) => {
        e.preventDefault();
        try { await window.api('/api/auth?action=logout', { json: {} }); } finally { location.href = '/login'; }
      });
    } else {
      item('login', '/login', 'Login');
      item('register', '/register', 'Create account');
    }
  });
})();

// fade work images in once they have loaded (CSS keeps them hidden until then)
document.addEventListener('load', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.closest && t.closest('.work-card')) t.classList.add('loaded'); }, true);
document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.closest && t.closest('.work-card')) t.classList.add('loaded'); }, true);
