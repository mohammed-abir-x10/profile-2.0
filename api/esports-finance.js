import { sql } from '../lib/db.js';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

export default async function handler(req, res) {
  try {
    const me = await getUser(req);
    if (!me || me.role !== 'admin') return send(res, 403, { error: 'Admins only.' });
    if (req.method === 'GET') {
      const entries = await sql`SELECT id, scrim_name, played_at, slot_price, slots_taken, total_cost, total_income, (total_income-total_cost) AS net_profit, notes, created_at, updated_at FROM esports_scrim_finance ORDER BY played_at DESC, id DESC`;
      const totals = await sql`SELECT COALESCE(SUM(total_cost),0)::numeric(14,2) AS overall_total, COALESCE(SUM(total_income),0)::numeric(14,2) AS overall_income, COALESCE(SUM(total_income-total_cost),0)::numeric(14,2) AS overall_profit, COALESCE(SUM(slots_taken),0)::int AS overall_slots, COUNT(*)::int AS scrims_count FROM esports_scrim_finance`;
      return send(res, 200, { entries, overall: totals[0] || { overall_total: '0', overall_slots: 0 } });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });
    const b = body(req), action = String(b.action || 'save');
    const id = Number(b.id) || 0;
    if (action === 'delete') {
      if (!Number.isInteger(id) || id < 1) return send(res, 400, { error: 'Invalid finance entry.' });
      await sql`DELETE FROM esports_scrim_finance WHERE id=${id}`;
      return send(res, 200, { ok: true });
    }
    const name = String(b.scrim_name || '').trim().slice(0,150);
    const date = String(b.played_at || '');
    const price = Number(b.slot_price), slots = Number(b.slots_taken), income = Number(b.total_income ?? 0);
    const notes = String(b.notes || '').trim().slice(0,500);
    if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(price) || price < 0 || !Number.isInteger(slots) || slots < 0 || !Number.isFinite(income) || income < 0) {
      return send(res, 422, { error: 'Enter scrim name, valid date, slot price and slots taken.' });
    }
    if (id > 0) {
      const updated = await sql`UPDATE esports_scrim_finance SET scrim_name=${name}, played_at=${date}, slot_price=${price}, slots_taken=${slots}, total_income=${income}, notes=${notes || null}, updated_at=now() WHERE id=${id} RETURNING id`;
      if (!updated.length) return send(res, 404, { error: 'Finance entry not found.' });
      return send(res, 200, { ok: true, id });
    }
    const inserted = await sql`INSERT INTO esports_scrim_finance(scrim_name, played_at, slot_price, slots_taken, total_income, notes) VALUES(${name},${date},${price},${slots},${income},${notes || null}) RETURNING id`;
    return send(res, 200, { ok: true, id: inserted[0].id });
  } catch (err) { fail(res, err); }
}
