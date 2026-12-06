import { sql } from '../lib/db.js';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });
    const user = await getUser(req);
    if (!user) return send(res, 401, { error: 'Please login to comment.' });

    const b = body(req);
    const workId = parseInt(b.work_id, 10);
    const text = String(b.body || '').trim();
    if (!Number.isInteger(workId)) return send(res, 400, { error: 'Bad work id' });
    if (text.length < 1 || text.length > 1000) return send(res, 422, { error: 'Comment must be 1-1000 characters.' });

    const exists = await sql`SELECT 1 FROM works WHERE id = ${workId}`;
    if (!exists[0]) return send(res, 404, { error: 'Work not found' });

    const recent = await sql`SELECT COUNT(*)::int AS n FROM comments WHERE user_id = ${user.id} AND created_at > now() - interval '10 seconds'`;
    if (recent[0].n > 0) return send(res, 429, { error: 'Slow down, wait a few seconds.' });

    const rows = await sql`INSERT INTO comments (work_id, user_id, body) VALUES (${workId}, ${user.id}, ${text}) RETURNING created_at`;
    return send(res, 200, { ok: true, comment: { username: user.username, body: text, created_at: rows[0].created_at } });
  } catch (err) {
    fail(res, err);
  }
}
