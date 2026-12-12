import { sql } from '../lib/db.js';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

const validUrl = v => !v || (/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(v));

export default async function handler(req, res) {
  try {
    const me = await getUser(req);
    const isAdmin = me?.role === 'admin';

    if (req.method === 'GET') {
      const rows = isAdmin
        ? await sql`SELECT id, title, category, match_name, team_name, result, slot_price, placement, match_played, booyah_count, plc_points, kills, total_points, is_booyah, played_at, image_url, video_url, created_at FROM esports_results ORDER BY played_at DESC LIMIT 200`
        : await sql`SELECT id, title, category, match_name, team_name, result, placement, match_played, booyah_count, plc_points, kills, total_points, is_booyah, played_at, image_url, video_url, created_at FROM esports_results ORDER BY played_at DESC LIMIT 200`;
      return send(res, 200, { results: rows, isAdmin });
    }

    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });
    if (!isAdmin) return send(res, 403, { error: 'Admins only.' });

    const b = body(req);
    const action = String(b.action || 'save');

    if (action === 'delete') {
      const id = Number(b.id);
      if (!Number.isInteger(id) || id < 1) return send(res, 400, { error: 'Invalid result id' });
      await sql`DELETE FROM esports_results WHERE id = ${id}`;
      return send(res, 200, { ok: true });
    }

    const id = Number(b.id) || 0;
    const title = String(b.title || '').trim().slice(0, 150);
    const category = String(b.category || '');
    const match = String(b.match_name || '').trim().slice(0, 150);
    const result = String(b.result || '').trim().slice(0, 500);
    const played = String(b.played_at || '');
    const team = String(b.team_name || '').trim().slice(0, 150);
    const slotPrice = String(b.slot_price || '').trim().slice(0, 60);
    const placement = b.placement === '' || b.placement === null || b.placement === undefined ? null : Math.max(1, parseInt(b.placement, 10) || 0) || null;
    const matchPlayed = Math.min(20, Math.max(1, parseInt(b.match_played, 10) || 1));
    const booyahCount = Math.min(matchPlayed, Math.max(0, parseInt(b.booyah_count, 10) || 0));
    const plcPoints = b.plc_points === '' || b.plc_points === null || b.plc_points === undefined ? null : Math.max(0, parseInt(b.plc_points, 10) || 0);
    const kills = b.kills === '' || b.kills === null || b.kills === undefined ? null : Math.max(0, parseInt(b.kills, 10) || 0);
    const totalPoints = b.total_points === '' || b.total_points === null || b.total_points === undefined ? null : Math.max(0, parseInt(b.total_points, 10) || 0);
    const isBooyah = b.is_booyah === true || b.is_booyah === 'true' || placement === 1;
    const image = String(b.image_url || '').trim();
    const video = String(b.video_url || '').trim();

    if (!title || !match || !result || !played) {
      return send(res, 422, { error: 'Title, match, result and match date/time are required.' });
    }
    if (!['Tournament', 'Scrim'].includes(category)) {
      return send(res, 422, { error: 'Choose Tournament or Scrim.' });
    }
    if (!validUrl(image) || !validUrl(video)) {
      return send(res, 422, { error: 'Media must be uploaded to this site first.' });
    }
    const d = new Date(played);
    if (Number.isNaN(d.getTime())) {
      return send(res, 422, { error: 'Invalid match date/time.' });
    }

    if (id > 0) {
      const existing = await sql`SELECT id FROM esports_results WHERE id = ${id}`;
      if (!existing.length) return send(res, 404, { error: 'Result not found.' });
      await sql`
        UPDATE esports_results
        SET title = ${title},
            category = ${category},
            match_name = ${match},
            team_name = ${team || null},
            result = ${result},
            slot_price = ${slotPrice || null},
            placement = ${placement},
            match_played = ${matchPlayed},
            booyah_count = ${booyahCount},
            plc_points = ${plcPoints},
            kills = ${kills},
            total_points = ${totalPoints},
            is_booyah = ${isBooyah},
            played_at = ${d.toISOString()},
            image_url = ${image || null},
            video_url = ${video || null}
        WHERE id = ${id}
      `;
      return send(res, 200, { ok: true, id });
    }

    await sql`
      INSERT INTO esports_results(
        title, category, match_name, team_name, result,
        slot_price, placement, match_played, booyah_count, plc_points, kills, total_points, is_booyah,
        played_at, image_url, video_url
      )
      VALUES(
        ${title}, ${category}, ${match}, ${team || null}, ${result},
        ${slotPrice || null}, ${placement}, ${matchPlayed}, ${booyahCount}, ${plcPoints}, ${kills}, ${totalPoints}, ${isBooyah},
        ${d.toISOString()}, ${image || null}, ${video || null}
      )
    `;
    return send(res, 200, { ok: true });
  } catch (e) {
    fail(res, e);
  }
}
