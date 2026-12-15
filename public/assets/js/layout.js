// Builds the responsive glass topbar on every page, injects smooth theme animations, and provides api() & toast().
(function () {
  // Inject theme-pro.css globally
  if (!document.querySelector('link[href*="theme-pro.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/assets/css/theme-pro.css';
    document.head.appendChild(link);
  }

  // Make sure the premium layer is present on every page (static <link> normally covers it)
  if (!document.querySelector('link[href*="/css/premium.css"]')) {
    const prem = document.createElement('link');
    prem.rel = 'stylesheet';
    prem.href = '/assets/css/premium.css';
    document.head.appendChild(prem);
  }

  // Ashborne favicon (browser tab icon)
  if (!document.querySelector('link[rel="icon"]')) {
    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.type = 'image/svg+xml';
    icon.href = '/favicon.svg';
    document.head.appendChild(icon);
    const apple = document.createElement('link');
    apple.rel = 'apple-touch-icon';
    apple.href = '/favicon.svg';
    document.head.appendChild(apple);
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
      const card = e.target.closest && e.target.closest('.feature-card, .work-card, .mode-card, .roster-card, .esports-card, .player-stat-card, .ff-stat-card');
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
