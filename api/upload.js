import { put } from '@vercel/blob';
import { getUser, send, sameOrigin, fail } from '../lib/auth.js';

const MAX = 4 * 1024 * 1024; // 4 MB

// Detect the real image type from the first bytes (ignores what the browser claims)
function sniff(buf) {
  if (buf.length > 12) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ['image/jpeg', 'jpg'];
    if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['image/png', 'png'];
    if (buf.subarray(0, 4).toString('ascii') === 'GIF8') return ['image/gif', 'gif'];
    if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return ['image/webp', 'webp'];
  }
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return ['video/mp4', 'mp4'];
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') return ['video/ogg', 'ogv'];
  return null;
}

async function readBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX) throw Object.assign(new Error('too large'), { tooLarge: true });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// Authenticated users may upload profile images; admins may also upload result videos.
export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });
    const user = await getUser(req);
    if (!user) return send(res, 401, { error: 'Please log in.' });
    if (!process.env.ASHBORNE_READ_WRITE_TOKEN) return send(res, 500, { error: 'Create a Blob store in Vercel (Storage tab) and redeploy.' });

    let buf;
    try {
      buf = await readBody(req);
    } catch (err) {
      if (err.tooLarge) return send(res, 413, { error: 'File is too large (max 4 MB).' });
      throw err;
    }
    if (buf.length > MAX) return send(res, 413, { error: 'File is too large (max 4 MB).' });
    const kind = sniff(buf);
    if (!kind || (!['image/jpeg','image/png','image/gif','image/webp','video/mp4','video/ogg'].includes(kind[0]))) return send(res, 415, { error: 'Allowed: JPG, PNG, WEBP, GIF or MP4 video.' });

    if (user.role !== 'admin' && !kind[0].startsWith('image/')) return send(res,403,{error:'Only admins can upload esports media.'});
    const blob = await put(`uploads/${user.id}/file.${kind[1]}`, buf, {
      access: 'public',
      contentType: kind[0],
      addRandomSuffix: true,
    });
    return send(res, 200, { ok: true, url: blob.url });
  } catch (err) {
    fail(res, err);
  }
}
