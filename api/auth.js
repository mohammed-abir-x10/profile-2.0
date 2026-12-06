import bcrypt from 'bcryptjs';
import { sql } from '../lib/db.js';
import { createSession, clearSession, getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

// Used so that unknown usernames take as long as known ones (timing attacks)
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

export default async function handler(req, res) {
  try {
    const action = req.query.action;

    if (req.method === 'GET' && action === 'me') {
      return send(res, 200, { user: await getUser(req) });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });
    const b = body(req);

    if (action === 'logout') {
      clearSession(res);
      return send(res, 200, { ok: true });
    }

    if (action === 'register') {
      const username = String(b.username || '').trim();
      const email = String(b.email || '').trim().toLowerCase();
      const password = String(b.password || '');
      if (!/^[A-Za-z0-9_]{3,30}$/.test(username)) return send(res, 422, { error: 'Username: 3-30 letters, numbers or underscore.' });
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) return send(res, 422, { error: 'Enter a valid email.' });
      if (password.length < 8 || password.length > 72) return send(res, 422, { error: 'Password must be 8-72 characters.' });
      const hash = await bcrypt.hash(password, 10);
      try {
        const rows = await sql`INSERT INTO users (username, email, password_hash) VALUES (${username}, ${email}, ${hash}) RETURNING id`;
        await createSession(res, rows[0].id);
        return send(res, 200, { ok: true });
      } catch (err) {
        if (err.code === '23505') return send(res, 409, { error: 'That username or email is already taken.' });
        throw err;
      }
    }

    if (action === 'login') {
      const ident = String(b.login || '').trim().toLowerCase().slice(0, 120);
      const password = String(b.password || '');
      if (!ident || !password) return send(res, 422, { error: 'Enter your username/email and password.' });

      const fails = await sql`SELECT COUNT(*)::int AS n FROM login_fails WHERE ident = ${ident} AND created_at > now() - interval '15 minutes'`;
      if (fails[0].n >= 5) return send(res, 429, { error: 'Too many failed attempts. Try again in 15 minutes.' });

      const rows = await sql`SELECT id, password_hash FROM users WHERE lower(username) = ${ident} OR email = ${ident}`;
      const user = rows[0];
      const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
      if (!user || !ok) {
        await sql`INSERT INTO login_fails (ident) VALUES (${ident})`;
        return send(res, 401, { error: 'Wrong username/email or password.' });
      }
      await sql`DELETE FROM login_fails WHERE ident = ${ident}`;
      await createSession(res, user.id);
      return send(res, 200, { ok: true });
    }

    return send(res, 400, { error: 'Unknown action' });
  } catch (err) {
    fail(res, err);
  }
}
