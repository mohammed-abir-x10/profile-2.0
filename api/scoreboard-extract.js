import { del } from '@vercel/blob';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

const BLOB_URL = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;

export default async function handler(req, res) {
  let imageUrl = '';
  let deleteAfter = true;
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });
    const me = await getUser(req);
    if (!me || me.role !== 'admin') return send(res, 403, { error: 'Admins only.' });
    const b = body(req);
    imageUrl = String(b.image_url || '').trim();
    const teamName = String(b.team_name || '').trim();
    deleteAfter = b.delete_source !== false;
    if (!imageUrl || !BLOB_URL.test(imageUrl)) return send(res, 400, { error: 'Upload a valid scoreboard image first.' });
    if (!teamName) return send(res, 422, { error: 'Enter your team name before scanning.' });
    const hfToken = process.env.HF_TOKEN || process.env.HF_API_KEY;
    if (!hfToken) return send(res, 503, { error: 'OCR is not configured. Add HF_TOKEN (or HF_API_KEY) in Vercel Environment Variables.' });

    const imgResp = await fetch(imageUrl, { signal: AbortSignal.timeout(15000) });
    if (!imgResp.ok) throw new Error('Could not read the uploaded scoreboard image.');
    const imgMime = imgResp.headers.get('content-type') || 'image/png';
    if (!imgMime.startsWith('image/')) throw new Error('The uploaded file is not an image.');
    const imgBuf = Buffer.from(await imgResp.arrayBuffer());
    if (!imgBuf.length || imgBuf.length > 4 * 1024 * 1024) throw new Error('Image is empty or exceeds 4 MB.');

    const visionPrompt = `Read this Free Fire standings screenshot. Find ONLY the row for team exactly matching or closest to: ${JSON.stringify(teamName)}. The RANK must be copied from the visible standings position; never calculate it. Extract MP, Booyah count, PLC, ELIMS, and PTS. Return ONLY JSON: {"team_name":string,"rank":number|null,"mp":number|null,"booyah":number|null,"plc":number|null,"elims":number|null,"total_points":number|null,"is_booyah":boolean}. If a field is not visible use null. Never invent values.`;
    const model = process.env.HF_MODEL || 'inclusionAI/Ling-3.0-flash-VL:deepinfra';
    const r = await fetch('https://router.huggingface.co/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${hfToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: [
          { type: 'text', text: visionPrompt },
          // The uploaded Blob is public and temporary; passing its HTTPS URL avoids
          // base64 payload and image MIME compatibility issues with provider routes.
          { type: 'image_url', image_url: { url: imageUrl } }
        ] }],
        max_tokens: 300
      }),
      signal: AbortSignal.timeout(45000)
    });
    if (!r.ok) {
      const providerText = (await r.text()).slice(0, 700).replace(/[\r\n]+/g, ' ');
      console.error('Hugging Face OCR error:', r.status, providerText);
      throw new Error(`OCR provider error ${r.status}: ${providerText || 'No details returned'}`);
    }
    const data = await r.json();
    const raw = data?.choices?.[0]?.message?.content || '';
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('Could not read the scoreboard. Please check the image or enter stats manually.');
    const parsed = JSON.parse(match[0]);
    const num = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Math.floor(Number(v));
    const rank = num(parsed.rank);
    if (!rank || !String(parsed.team_name || '').trim()) throw new Error('Your team row or its displayed rank could not be identified. Please review the screenshot and enter values manually.');
    const extracted = {
      team_name: String(parsed.team_name).trim().slice(0,150), rank,
      mp: num(parsed.mp), booyah: num(parsed.booyah), plc: num(parsed.plc),
      elims: num(parsed.elims), total_points: num(parsed.total_points),
      is_booyah: parsed.is_booyah === true || rank === 1,
      note: 'AI extraction complete. Verify every value before saving.'
    };
    let deletedImage = false;
    if (deleteAfter) {
      const token = process.env.ASHBORNE_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
      if (!token) throw new Error('Blob delete token is missing; source image could not be safely deleted.');
      await del(imageUrl, { token });
      deletedImage = true;
    }
    return send(res, 200, { ok: true, deletedImage, extracted });
  } catch (err) {
    // Best-effort cleanup even when OCR fails, so temporary screenshots are not retained.
    if (deleteAfter && imageUrl && BLOB_URL.test(imageUrl)) {
      const token = process.env.ASHBORNE_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
      if (token) { try { await del(imageUrl, { token }); } catch (cleanupErr) { console.error('Temporary scoreboard cleanup failed:', cleanupErr); } }
    }
    if (err?.message?.includes('could not be safely deleted')) return send(res, 500, { error: err.message });
    if (err?.message?.includes('Could not') || err?.message?.includes('OCR') || err?.message?.includes('team row') || err?.message?.includes('scoreboard')) return send(res, 502, { error: err.message });
    fail(res, err);
  }
}
