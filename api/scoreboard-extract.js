import { del } from '@vercel/blob';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

const BLOB_URL = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;

function centerY(annotation) {
  const vertices = annotation?.boundingPoly?.vertices || [];
  if (!vertices.length) return 0;
  const ys = vertices.map(v => Number(v.y || 0));
  return (Math.min(...ys) + Math.max(...ys)) / 2;
}

function bounds(annotation) {
  const vertices = annotation?.boundingPoly?.vertices || [];
  const xs = vertices.map(v => Number(v.x || 0));
  const ys = vertices.map(v => Number(v.y || 0));
  return {
    left: xs.length ? Math.min(...xs) : 0,
    right: xs.length ? Math.max(...xs) : 0,
    top: ys.length ? Math.min(...ys) : 0,
    bottom: ys.length ? Math.max(...ys) : 0
  };
}

function normalize(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function groupIntoRows(annotations) {
  const words = (annotations || []).slice(1).map(a => ({
    text: String(a.description || '').trim(),
    box: bounds(a),
    y: centerY(a)
  })).filter(w => w.text);
  if (!words.length) return [];
  const heights = words.map(w => Math.max(1, w.box.bottom - w.box.top)).sort((a, b) => a - b);
  const tolerance = Math.max(8, heights[Math.floor(heights.length / 2)] * 0.7);
  const rows = [];
  for (const word of words.sort((a, b) => a.y - b.y || a.box.left - b.box.left)) {
    let row = rows.find(r => Math.abs(r.y - word.y) <= tolerance);
    if (!row) { row = { y: word.y, words: [] }; rows.push(row); }
    row.words.push(word);
    row.y = row.words.reduce((sum, item) => sum + item.y, 0) / row.words.length;
  }
  return rows.map(row => row.words.sort((a, b) => a.box.left - b.box.left));
}

function findTeamRow(annotations, teamName) {
  const wanted = normalize(teamName);
  if (!wanted) return null;
  const rows = groupIntoRows(annotations);
  let best = null;
  for (const words of rows) {
    const tokens = words.map(w => normalize(w.text));
    const joined = tokens.join('');
    let start = -1, end = -1;
    if (joined.includes(wanted)) {
      for (let i = 0; i < tokens.length; i++) {
        let part = '';
        for (let j = i; j < tokens.length; j++) {
          part += tokens[j];
          if (part === wanted) { start = i; end = j; break; }
          if (part.length >= wanted.length) break;
        }
        if (start !== -1) break;
      }
    }
    if (start === -1) {
      const wantedParts = wanted.match(/[a-z0-9]+/g) || [];
      const hits = tokens.filter(t => t && wantedParts.some(p => p === t || p.includes(t) || t.includes(p))).length;
      const score = wantedParts.length ? hits / wantedParts.length : 0;
      if (score >= 0.75 && (!best || score > best.score)) best = { words, score, start: 0, end: words.length - 1, approximate: true };
      continue;
    }
    best = { words, score: 1, start, end };
    break;
  }
  if (!best) return null;
  const before = best.words.slice(0, best.start).map(w => w.text);
  const after = best.words.slice(best.end + 1).map(w => w.text);
  const numbersBefore = before.join(' ').match(/\d+/g) || [];
  const numbersAfter = after.join(' ').match(/\d+/g) || [];
  const values = numbersAfter.map(Number).filter(Number.isFinite);
  if (!numbersBefore.length || values.length < 5) return { incomplete: true, rowText: best.words.map(w => w.text).join(' ') };
  const rank = Number(numbersBefore[numbersBefore.length - 1]);
  return {
    team_name: best.words.slice(best.start, best.end + 1).map(w => w.text).join(' ').trim(),
    rank,
    mp: values[0], booyah: values[1], plc: values[2], elims: values[3], total_points: values[4],
    is_booyah: rank === 1
  };
}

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
    const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY;
    if (!apiKey) return send(res, 503, { error: 'OCR is not configured. Add GOOGLE_CLOUD_VISION_API_KEY in Vercel Environment Variables.' });

    const imgResp = await fetch(imageUrl, { signal: AbortSignal.timeout(15000) });
    if (!imgResp.ok) throw new Error('Could not read the uploaded scoreboard image.');
    const imgMime = imgResp.headers.get('content-type') || 'image/png';
    if (!imgMime.startsWith('image/')) throw new Error('The uploaded file is not an image.');
    const imgBuf = Buffer.from(await imgResp.arrayBuffer());
    if (!imgBuf.length || imgBuf.length > 4 * 1024 * 1024) throw new Error('Image is empty or exceeds 4 MB.');

    const visionResponse = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ image: { content: imgBuf.toString('base64') }, features: [{ type: 'TEXT_DETECTION' }] }] }),
      signal: AbortSignal.timeout(45000)
    });
    if (!visionResponse.ok) {
      const detail = (await visionResponse.text()).slice(0, 500).replace(/[\r\n]+/g, ' ');
      console.error('Google Cloud Vision OCR error:', visionResponse.status, detail);
      throw new Error(`Google OCR error ${visionResponse.status}: ${detail || 'No details returned'}`);
    }
    const visionData = await visionResponse.json();
    const annotation = visionData?.responses?.[0];
    if (annotation?.error) throw new Error(`Google OCR error: ${annotation.error.message || 'Text detection failed.'}`);
    const annotations = annotation?.textAnnotations || [];
    if (!annotations.length) throw new Error('No text was detected. Try a clearer scoreboard screenshot.');

    const parsed = findTeamRow(annotations, teamName);
    if (!parsed) throw new Error('Could not find your team name in the scoreboard. Check the team name and screenshot, or enter stats manually.');
    if (parsed.incomplete) throw new Error(`Found your team row but could not confidently read all five stats: ${parsed.rowText}. Please enter the values manually.`);
    const num = v => v === null || v === undefined || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Math.floor(Number(v));
    const rank = num(parsed.rank);
    if (!rank || !String(parsed.team_name || '').trim()) throw new Error('Your team row or displayed rank could not be identified. Please enter values manually.');
    const extracted = {
      team_name: String(parsed.team_name).trim().slice(0, 150), rank,
      mp: num(parsed.mp), booyah: num(parsed.booyah), plc: num(parsed.plc),
      elims: num(parsed.elims), total_points: num(parsed.total_points),
      is_booyah: parsed.is_booyah === true || rank === 1,
      note: 'Google OCR extraction complete. Verify every value before saving.'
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
    if (deleteAfter && imageUrl && BLOB_URL.test(imageUrl)) {
      const token = process.env.ASHBORNE_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
      if (token) { try { await del(imageUrl, { token }); } catch (cleanupErr) { console.error('Temporary scoreboard cleanup failed:', cleanupErr); } }
    }
    if (err?.message?.includes('could not be safely deleted')) return send(res, 500, { error: err.message });
    if (err?.message?.includes('Google OCR') || err?.message?.includes('Could not') || err?.message?.includes('scoreboard') || err?.message?.includes('team row') || err?.message?.includes('Found your team row')) return send(res, 502, { error: err.message });
    fail(res, err);
  }
}
