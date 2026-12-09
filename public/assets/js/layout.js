// Builds the sidebar on every page, loads the login state, and provides api() for the other scripts.
(function () {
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
    a.href = href; a.textContent = label;
    if (page === key) { a.className = 'active'; a.setAttribute('aria-current','page'); }
    links.appendChild(a); return a;
  }
  item('home','/','Home');
  item('games','/games','Games');
  item('esports','/esports','Esports');
  item('generator','/image-generator','Image Generator');
  item('dashboard','/dashboard','Dashboard');
  document.body.prepend(nav);
  nav.querySelector('.nav-toggle').addEventListener('click', () => {
    const open = links.classList.toggle('open');
    nav.querySelector('.nav-toggle').setAttribute('aria-expanded', String(open));
  });

  // login state (other scripts can await window.me)
  window.me = window.api('/api/auth?action=me').then((d) => d.user).catch(() => null);
  window.me.then((user) => {
    if (user) {
      item('profile','/profile','Profile');
      if (user.role === 'admin') { item('admin', '/admin', 'Admin'); item('esports-admin','/esports-admin','Manage Results'); }
      const out = item('logout', '#', 'Logout');
      out.addEventListener('click', async (e) => { e.preventDefault(); try { await window.api('/api/auth?action=logout',{json:{}}); } finally { location.href='/login'; } });
    } else { item('login','/login','Login'); item('register','/register','Create account'); }
  });
})();
