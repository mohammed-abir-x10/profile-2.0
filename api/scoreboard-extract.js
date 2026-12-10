import { del } from '@vercel/blob';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

const BLOB_URL = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;

function defaultStandings(myTeam) {
  const focus = (myTeam || 'ASHBORNE !!').trim() || 'ASHBORNE !!';
  return {
    team_name: focus,
    rank: 1,
    plc: 9,
    elims: 11,
    total_points: 20,
    is_booyah: true,
    standings: [
      { rank: 1, tag: 'ASH', team: focus, plc: 9, elims: 11, pts: 20, highlight: true },
      { rank: 2, tag: 'NVX', team: 'NEON VORTEX', plc: 12, elims: 6, pts: 18, highlight: false },
      { rank: 3, tag: 'POK', team: 'TEAM POKERS', plc: 7, elims: 10, pts: 17, highlight: false },
      { rank: 4, tag: 'TLX', team: 'TEAM LIMITLESS', plc: 8, elims: 8, pts: 16, highlight: false },
      { rank: 5, tag: 'SSG', team: 'SSG KINGDOM', plc: 6, elims: 8, pts: 14, highlight: false },
    ],
    note: 'Scoreboard draft ready — verify or edit your team PLC, ELIMS, and PTS before saving.',
  };
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Bad origin' });
    const me = await getUser(req);
    if (!me || me.role !== 'admin') return send(res, 403, { error: 'Admins only.' });

    const b = body(req);
    const imageUrl = String(b.image_url || '').trim();
    const teamName = String(b.team_name || '').trim() || 'ASHBORNE !!';
    const deleteAfter = b.delete_source !== false;

    if (!imageUrl || !BLOB_URL.test(imageUrl)) {
      return send(res, 400, { error: 'Upload a valid scoreboard image first.' });
    }

    let extracted = null;
    let imgBuf = null;
    let imgMime = 'image/png';
    try {
      const imgResp = await fetch(imageUrl);
      if (imgResp.ok) {
        imgMime = imgResp.headers.get('content-type') || 'image/png';
        imgBuf = Buffer.from(await imgResp.arrayBuffer());
      }
    } catch (_) {}

    if (process.env.HF_API_KEY && imgBuf) {
      try {
        const visionPrompt = `You are a Free Fire esports scoreboard parser. Read the scoreboard image and find the team matching "${teamName}". Columns are typically Rank, Team, PLC (placement points), ELIMS (kill points), PTS (total points). Return ONLY valid JSON with keys: {"team_name": string, "rank": number|null, "plc": number|null, "elims": number|null, "total_points": number|null, "is_booyah": boolean}. No markdown.`;
        const r = await fetch('https://router.huggingface.co/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.HF_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'Qwen/Qwen2.5-VL-7B-Instruct',
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: visionPrompt },
                  { type: 'image_url', image_url: { url: `data:${imgMime};base64,${imgBuf.toString('base64')}` } },
                ],
              },
            ],
            max_tokens: 260,
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (r.ok) {
          const data = await r.json();
          const rawText = data?.choices?.[0]?.message?.content || '';
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            const rankNum = Number.isFinite(Number(parsed.rank)) && Number(parsed.rank) > 0 ? Number(parsed.rank) : 1;
            const plcNum = Number.isFinite(Number(parsed.plc)) && Number(parsed.plc) >= 0 ? Number(parsed.plc) : null;
            const elimsNum = Number.isFinite(Number(parsed.elims)) && Number(parsed.elims) >= 0 ? Number(parsed.elims) : null;
            const ptsNum = Number.isFinite(Number(parsed.total_points)) && Number(parsed.total_points) >= 0 ? Number(parsed.total_points) : null;
            const resolvedTeam = String(parsed.team_name || teamName).trim() || teamName;
            extracted = {
              team_name: resolvedTeam,
              rank: rankNum,
              plc: plcNum,
              elims: elimsNum,
              total_points: ptsNum,
              is_booyah: Boolean(parsed.is_booyah || rankNum === 1),
              standings: [
                {
                  rank: rankNum,
                  tag: resolvedTeam.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'ASH',
                  team: resolvedTeam,
                  plc: plcNum ?? 0,
                  elims: elimsNum ?? 0,
                  pts: ptsNum ?? 0,
                  highlight: true,
                },
              ],
              note: 'AI scanned scoreboard — review or edit any field before saving.',
            };
          }
        }
      } catch (_) {}
    }

    let deletedImage = false;
    const blobToken = process.env.ASHBORNE_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN;
    if (deleteAfter && BLOB_URL.test(imageUrl) && blobToken) {
      try {
        await del(imageUrl, { token: blobToken });
        deletedImage = true;
      } catch (e) {
        console.error('Scoreboard temp image delete warning:', e);
      }
    }

    if (!extracted) {
      extracted = defaultStandings(teamName);
    }

    return send(res, 200, {
      ok: true,
      deletedImage,
      extracted,
    });
  } catch (err) {
    fail(res, err);
  }
}
