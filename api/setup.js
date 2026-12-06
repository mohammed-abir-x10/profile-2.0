import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { sql } from '../lib/db.js';
import { send, sameOrigin, body, fail } from '../lib/auth.js';

// Creates the FIRST admin. Needs SETUP_TOKEN from the Vercel env vars, and refuses once an admin exists.
export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });

    const expected = process.env.SETUP_TOKEN || '';
    if (expected.length < 16) return send(res, 500, { error: 'Set SETUP_TOKEN (16+ chars) in Vercel env vars first.' });

    const admins = await sql`SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin'`;
    if (admins[0].n > 0) return send(res, 403, { error: 'An admin already exists.' });

    const b = body(req);
    const a = Buffer.from(String(b.token || ''));
    const e = Buffer.from(expected);
    if (a.length !== e.length || !crypto.timingSafeEqual(a, e)) return send(res, 403, { error: 'Wrong setup token.' });

    const username = String(b.username || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!/^[A-Za-z0-9_]{3,30}$/.test(username)) return send(res, 422, { error: 'Username: 3-30 letters, numbers or underscore.' });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res, 422, { error: 'Enter a valid email.' });
    if (password.length < 10 || password.length > 72) return send(res, 422, { error: 'Admin password must be 10-72 characters.' });

    const hash = await bcrypt.hash(password, 10);
    await sql`INSERT INTO users (username, email, password_hash, role) VALUES (${username}, ${email}, ${hash}, 'admin')`;
    return send(res, 200, { ok: true });
  } catch (err) {
    fail(res, err);
  }
}
