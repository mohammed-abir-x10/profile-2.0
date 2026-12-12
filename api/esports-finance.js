import { sql } from '../lib/db.js';
import { getUser, send, fail } from '../lib/auth.js';

// Finance is derived only from Scrim results. Legacy esports_scrim_finance rows are ignored.
export default async function handler(req, res) {
  try {
    const me = await getUser(req);
    if (!me || me.role !== 'admin') return send(res, 403, { error: 'Admins only.' });
    if (req.method !== 'GET') return send(res, 405, { error: 'Finance entries are managed through Match Results.' });

    const entries = await sql`
      SELECT id, title AS scrim_name, played_at,
             COALESCE(NULLIF(slot_price::text, '')::numeric, 0)::numeric(14,2) AS slot_price,
             COALESCE(slots_taken, 0)::int AS slots_taken,
             (COALESCE(NULLIF(slot_price::text, '')::numeric, 0) * COALESCE(slots_taken, 0))::numeric(14,2) AS total_cost,
             COALESCE(total_income, 0)::numeric(14,2) AS total_income,
             (COALESCE(total_income, 0)::numeric -
              (COALESCE(NULLIF(slot_price::text, '')::numeric, 0) * COALESCE(slots_taken, 0)))::numeric(14,2) AS net_profit,
             finance_notes AS notes
      FROM esports_results
      WHERE category = 'Scrim'
      ORDER BY played_at DESC, id DESC
    `;
    const totals = await sql`
      SELECT
        COALESCE(SUM(COALESCE(NULLIF(slot_price::text, '')::numeric, 0) * COALESCE(slots_taken, 0)), 0)::numeric(14,2) AS overall_total,
        COALESCE(SUM(COALESCE(total_income, 0)::numeric), 0)::numeric(14,2) AS overall_income,
        COALESCE(SUM(COALESCE(total_income, 0)::numeric -
          (COALESCE(NULLIF(slot_price::text, '')::numeric, 0) * COALESCE(slots_taken, 0))), 0)::numeric(14,2) AS overall_profit,
        COALESCE(SUM(COALESCE(slots_taken, 0)), 0)::int AS overall_slots,
        COUNT(*)::int AS scrims_count
      FROM esports_results
      WHERE category = 'Scrim'
    `;
    return send(res, 200, {
      entries,
      overall: totals[0] || { overall_total: '0', overall_income: '0', overall_profit: '0', overall_slots: 0, scrims_count: 0 }
    });
  } catch (err) {
    fail(res, err);
  }
}
