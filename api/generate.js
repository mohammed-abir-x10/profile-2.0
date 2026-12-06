import { sql } from '../lib/db.js';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

const HF_URL = 'https://router.huggingface.co/hf-inference/models/';
const MODELS = [
  'black-forest-labs/FLUX.1-dev',
  'black-forest-labs/FLUX.1-schnell',
  'stabilityai/stable-diffusion-xl-base-1.0',
  'openfree/president-pjh',
  'strangerzonehf/Flux-Midjourney-Mix2-LoRA',
];

// Server-side proxy: the Hugging Face key lives in Vercel env vars, never in the browser.
export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });
    const user = await getUser(req);
    if (!user) return send(res, 401, { error: 'Please login first.' });
    if (!process.env.HF_API_KEY) return send(res, 500, { error: 'HF_API_KEY is not set in Vercel env vars.' });

    const b = body(req);
    const model = String(b.model || '');
    const prompt = String(b.prompt || '').trim();
    const clamp = (v) => Math.max(256, Math.min(1024, parseInt(v, 10) || 512));
    const width = clamp(b.width);
    const height = clamp(b.height);
    if (!MODELS.includes(model)) return send(res, 422, { error: 'Model not allowed.' });
    if (!prompt || prompt.length > 1000) return send(res, 422, { error: 'Prompt must be 1-1000 characters.' });

    const used = await sql`SELECT COUNT(*)::int AS n FROM gen_log WHERE user_id = ${user.id} AND created_at > now() - interval '1 hour'`;
    if (used[0].n >= 40) return send(res, 429, { error: 'Hourly image limit reached. Try again later.' });
    await sql`INSERT INTO gen_log (user_id) VALUES (${user.id})`;

    const r = await fetch(HF_URL + model, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.HF_API_KEY}`,
        'Content-Type': 'application/json',
        'x-use-cache': 'false',
      },
      body: JSON.stringify({ inputs: prompt, parameters: { width, height } }),
      signal: AbortSignal.timeout(55000),
    });

    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) {
      let msg = 'Image service error.';
      try {
        const j = await r.json();
        msg = typeof j.error === 'string' ? j.error : j.error?.message || msg;
      } catch { /* not JSON */ }
      return send(res, r.ok ? 502 : r.status, { error: msg });
    }

    const buf = Buffer.from(await r.arrayBuffer());
    res.status(200);
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'no-store');
    res.end(buf);
  } catch (err) {
    if (err.name === 'TimeoutError') return send(res, 504, { error: 'The image service took too long. Try again.' });
    fail(res, err);
  }
}
