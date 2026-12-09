import { sql } from '../lib/db.js';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

const BLOB_URL = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;
const clean = (v, max=160) => String(v ?? '').trim().slice(0,max);

export default async function handler(req,res){
  try {
    const me = await getUser(req);
    if (req.method === 'GET') {
      const settings = await sql`SELECT team_name, logo_url, updated_at FROM esports_team_settings WHERE id=1`;
      const members = me?.role === 'admin'
        ? await sql`SELECT id, real_name, in_game_name, uid, member_role, photo_url, is_active, contact_email, contact_phone, private_notes, created_at FROM esports_roster ORDER BY is_active DESC, created_at DESC`
        : await sql`SELECT id, real_name, in_game_name, uid, member_role, photo_url, is_active FROM esports_roster WHERE is_active=true ORDER BY created_at ASC`;
      return send(res,200,{team:settings[0] || {team_name:'Our Team',logo_url:null},members,isAdmin:me?.role==='admin'});
    }
    if (req.method !== 'POST') return send(res,405,{error:'Method not allowed'});
    if (!sameOrigin(req)) return send(res,403,{error:'Bad origin'});
    if (!me || me.role !== 'admin') return send(res,403,{error:'Admins only.'});
    const b=body(req), action=String(b.action||'');
    if (action === 'save-team') {
      const teamName=clean(b.team_name,100), logo=clean(b.logo_url,500);
      if (!teamName) return send(res,422,{error:'Team name is required.'});
      if (logo && !BLOB_URL.test(logo)) return send(res,422,{error:'Upload the team logo first.'});
      await sql`INSERT INTO esports_team_settings(id,team_name,logo_url,updated_at) VALUES(1,${teamName},${logo||null},now()) ON CONFLICT(id) DO UPDATE SET team_name=EXCLUDED.team_name,logo_url=EXCLUDED.logo_url,updated_at=now()`;
      return send(res,200,{ok:true});
    }
    if (action === 'save-member') {
      const id=Number(b.id)||0, real=clean(b.real_name,100), ign=clean(b.in_game_name,60), uid=clean(b.uid,50), role=clean(b.member_role,60), photo=clean(b.photo_url,500), email=clean(b.contact_email,120), phone=clean(b.contact_phone,40), notes=clean(b.private_notes,1000), active=b.is_active!==false && b.is_active!=='false';
      if (!real || !ign || !uid) return send(res,422,{error:'Real name, in-game name and UID are required.'});
      if (photo && !BLOB_URL.test(photo)) return send(res,422,{error:'Upload the member photo first.'});
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res,422,{error:'Enter a valid contact email.'});
      if (id) {
        const updated=await sql`UPDATE esports_roster SET real_name=${real},in_game_name=${ign},uid=${uid},member_role=${role||'Player'},photo_url=${photo||null},is_active=${active},contact_email=${email||null},contact_phone=${phone||null},private_notes=${notes||null},updated_at=now() WHERE id=${id} RETURNING id`;
        if (!updated.length) return send(res,404,{error:'Roster member not found.'});
      } else {
        await sql`INSERT INTO esports_roster(real_name,in_game_name,uid,member_role,photo_url,is_active,contact_email,contact_phone,private_notes) VALUES(${real},${ign},${uid},${role||'Player'},${photo||null},${active},${email||null},${phone||null},${notes||null})`;
      }
      return send(res,200,{ok:true});
    }
    if (action === 'delete-member') {
      const id=Number(b.id); if(!Number.isInteger(id)||id<1) return send(res,400,{error:'Invalid member id.'});
      await sql`DELETE FROM esports_roster WHERE id=${id}`; return send(res,200,{ok:true});
    }
    return send(res,400,{error:'Unknown action.'});
  } catch(err) { fail(res,err); }
}
