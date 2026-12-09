// Builds the responsive glass topbar on every page, injects smooth theme animations, and provides api() & toast().
(function () {
  // Inject theme-pro.css globally
  if (!document.querySelector('link[href*="theme-pro.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/assets/css/theme-pro.css';
    document.head.appendChild(link);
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

  nav.querySelector('.nav-toggle').addEventListener('click', () => {
    const open = links.classList.toggle('open');
    nav.querySelector('.nav-toggle').setAttribute('aria-expanded', String(open));
  });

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
