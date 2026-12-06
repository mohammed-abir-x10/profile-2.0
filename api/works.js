import { sql } from '../lib/db.js';
import { send, fail } from '../lib/auth.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });

    // single work + its comments
    if (req.query.id) {
      const id = parseInt(req.query.id, 10);
      if (!Number.isInteger(id)) return send(res, 400, { error: 'Bad id' });
      const rows = await sql`SELECT id, title, type, description, link, image FROM works WHERE id = ${id}`;
      if (!rows[0]) return send(res, 404, { error: 'Work not found' });
      const comments = await sql`
        SELECT c.body, c.created_at, u.username
        FROM comments c JOIN users u ON u.id = c.user_id
        WHERE c.work_id = ${id} ORDER BY c.created_at DESC`;
      return send(res, 200, { work: rows[0], comments });
    }

    // list (optionally filtered by type)
    const type = String(req.query.type || '').trim();
    const rows = type
      ? await sql`SELECT id, title, type, description, image FROM works WHERE type = ${type} ORDER BY created_at DESC`
      : await sql`SELECT id, title, type, description, image FROM works ORDER BY created_at DESC`;
    const types = await sql`SELECT DISTINCT type FROM works ORDER BY type`;
    const works = rows.map((w) => ({
      ...w,
      description: w.description.length > 110 ? w.description.slice(0, 110) + '…' : w.description,
    }));
    return send(res, 200, { works, types: types.map((t) => t.type) });
  } catch (err) {
    fail(res, err);
  }
}
