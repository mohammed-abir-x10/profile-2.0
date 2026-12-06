import { del } from '@vercel/blob';
import { sql } from '../lib/db.js';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

const BLOB_URL = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;

async function removeBlob(url) {
  if (url && BLOB_URL.test(url)) {
    try { await del(url); } catch (err) { console.error('blob delete failed', err); }
  }
}

// One function for every admin action (keeps the project under Vercel's free-plan function limit).
// Usage: /api/admin?r=stats|users|works|comments   (GET = read, POST = change)
export default async function handler(req, res) {
  try {
    const me = await getUser(req);
    if (!me || me.role !== 'admin') return send(res, 403, { error: 'Admins only.' });
    const r = req.query.r;
    const isPost = req.method === 'POST';
    if (isPost && !sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });
    if (req.method !== 'GET' && !isPost) return send(res, 405, { error: 'Method not allowed' });
    const b = isPost ? body(req) : {};

    // ---------- overview ----------
    if (r === 'stats' && !isPost) {
      const [u, w, c, g] = await Promise.all([
        sql`SELECT COUNT(*)::int AS n FROM users`,
        sql`SELECT COUNT(*)::int AS n FROM works`,
        sql`SELECT COUNT(*)::int AS n FROM comments`,
        sql`SELECT COUNT(*)::int AS n FROM gen_log`,
      ]);
      return send(res, 200, { stats: { Users: u[0].n, Works: w[0].n, Comments: c[0].n, 'Images generated': g[0].n } });
    }

    // ---------- users ----------
    if (r === 'users') {
      if (!isPost) {
        return send(res, 200, { me: me.id, users: await sql`SELECT id, username, email, role, created_at FROM users ORDER BY created_at DESC` });
      }
      const id = parseInt(b.id, 10);
      if (!Number.isInteger(id)) return send(res, 400, { error: 'Bad id' });
      if (id === me.id) return send(res, 400, { error: 'You cannot change or delete your own account here.' });
      if (b.action === 'role') {
        const role = b.role === 'admin' ? 'admin' : 'user';
        await sql`UPDATE users SET role = ${role} WHERE id = ${id}`;
        return send(res, 200, { ok: true });
      }
      if (b.action === 'delete') {
        await sql`DELETE FROM users WHERE id = ${id}`;
        return send(res, 200, { ok: true });
      }
      return send(res, 400, { error: 'Unknown action' });
    }

    // ---------- comments ----------
    if (r === 'comments') {
      if (!isPost) {
        return send(res, 200, {
          comments: await sql`
            SELECT c.id, c.body, c.created_at, u.username, w.title
            FROM comments c JOIN users u ON u.id = c.user_id JOIN works w ON w.id = c.work_id
            ORDER BY c.created_at DESC LIMIT 200`,
        });
      }
      const id = parseInt(b.id, 10);
      if (!Number.isInteger(id)) return send(res, 400, { error: 'Bad id' });
      await sql`DELETE FROM comments WHERE id = ${id}`;
      return send(res, 200, { ok: true });
    }

    // ---------- works ----------
    if (r === 'works') {
      if (!isPost) {
        return send(res, 200, { works: await sql`SELECT id, title, type, description, link, image FROM works ORDER BY created_at DESC` });
      }

      if (b.action === 'delete') {
        const id = parseInt(b.id, 10);
        if (!Number.isInteger(id)) return send(res, 400, { error: 'Bad id' });
        const old = await sql`SELECT image FROM works WHERE id = ${id}`;
        await sql`DELETE FROM works WHERE id = ${id}`;
        await removeBlob(old[0]?.image);
        return send(res, 200, { ok: true });
      }

      if (b.action === 'save') {
        const title = String(b.title || '').trim();
        const type = String(b.type || '').trim();
        const description = String(b.description || '').trim();
        const link = String(b.link || '').trim();
        const newImage = b.image ? String(b.image) : null;

        if (!title || title.length > 150) return send(res, 422, { error: 'Title is required (max 150 characters).' });
        if (!type || type.length > 40) return send(res, 422, { error: 'Type is required (max 40 characters), e.g. Coding, Esports, Design.' });
        if (!description) return send(res, 422, { error: 'Description is required.' });
        if (link && (!/^https?:\/\//i.test(link) || link.length > 255)) return send(res, 422, { error: 'Link must be a valid http(s) URL.' });
        if (newImage && !BLOB_URL.test(newImage)) return send(res, 422, { error: 'Invalid image URL.' });
        const linkVal = link || null;

        const id = parseInt(b.id, 10);
        if (Number.isInteger(id) && id > 0) {
          const old = await sql`SELECT image FROM works WHERE id = ${id}`;
          if (!old[0]) return send(res, 404, { error: 'Work not found' });
          let image = old[0].image;
          if (newImage) image = newImage;
          else if (b.removeImage) image = null;
          await sql`UPDATE works SET title = ${title}, type = ${type}, description = ${description}, link = ${linkVal}, image = ${image} WHERE id = ${id}`;
          if (image !== old[0].image) await removeBlob(old[0].image);
        } else {
          await sql`INSERT INTO works (title, type, description, link, image) VALUES (${title}, ${type}, ${description}, ${linkVal}, ${newImage})`;
        }
        return send(res, 200, { ok: true });
      }
      return send(res, 400, { error: 'Unknown action' });
    }

    return send(res, 400, { error: 'Unknown resource' });
  } catch (err) {
    fail(res, err);
  }
}
