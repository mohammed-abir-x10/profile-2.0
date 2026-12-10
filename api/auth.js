import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { sql } from '../lib/db.js';
import { createSession, clearSession, getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

async function emailReset(email, token) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!key || !from) {
    throw new Error('Password recovery email is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL in Vercel.');
  }
  const baseUrl = process.env.PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
  const url = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'Reset your password',
      html: `<p>We received a request to reset your password.</p><p><a href="${url}">Reset password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>`,
    }),
  });
  if (!r.ok) throw new Error('Could not send recovery email.');
}

export default async function handler(req, res) {
  try {
    const queryAction = req.query.action;

    if (req.method === 'GET' && queryAction === 'me') {
      return send(res, 200, { user: await getUser(req) });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });
    const b = body(req);
    const action = queryAction || b.action;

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

    if (action === 'request' || action === 'forgot') {
      const email = String(b.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res, 422, { error: 'Enter a valid email.' });
      const rows = await sql`SELECT id, email FROM users WHERE email = ${email}`;
      if (rows[0]) {
        const token = crypto.randomBytes(32).toString('hex');
        const hash = crypto.createHash('sha256').update(token).digest('hex');
        await sql`INSERT INTO password_resets(user_id, token_hash, expires_at) VALUES(${rows[0].id}, ${hash}, now() + interval '30 minutes')`;
        await emailReset(rows[0].email, token);
      }
      return send(res, 200, { ok: true, message: 'If that email is registered, a recovery link has been sent.' });
    }

    if (action === 'reset') {
      const token = String(b.token || '');
      const password = String(b.password || '');
      if (token.length !== 64 || password.length < 8 || password.length > 72) {
        return send(res, 422, { error: 'Invalid token or password (8-72 characters).' });
      }
      const hash = crypto.createHash('sha256').update(token).digest('hex');
      const rows = await sql`SELECT id, user_id FROM password_resets WHERE token_hash = ${hash} AND used_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1`;
      if (!rows[0]) return send(res, 400, { error: 'This recovery link is invalid or expired.' });
      const passHash = await bcrypt.hash(password, 10);
      await sql`UPDATE users SET password_hash = ${passHash} WHERE id = ${rows[0].user_id}`;
      await sql`UPDATE password_resets SET used_at = now() WHERE id = ${rows[0].id}`;
      return send(res, 200, { ok: true });
    }

    return send(res, 400, { error: 'Unknown action' });
  } catch (err) {
    fail(res, err);
  }
}
