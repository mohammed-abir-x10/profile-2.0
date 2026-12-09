import { sql } from '../lib/db.js';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';
const validUrl = v => !v || (/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(v));
export default async function handler(req,res){
 try{
  const me=await getUser(req);
  if(req.method==='GET'){
   const rows=await sql`SELECT id,title,category,match_name,team_name,result,played_at,image_url,video_url,created_at FROM esports_results ORDER BY played_at DESC LIMIT 200`;
   return send(res,200,{results:rows});
  }
  if(req.method!=='POST') return send(res,405,{error:'Method not allowed'});
  if(!sameOrigin(req)) return send(res,403,{error:'Bad origin'});
  if(!me || me.role!=='admin') return send(res,403,{error:'Admins only.'});
  const b=body(req), action=String(b.action||'save');
  if(action==='delete'){
   const id=Number(b.id); if(!Number.isInteger(id)) return send(res,400,{error:'Invalid result id'});
   await sql`DELETE FROM esports_results WHERE id=${id}`; return send(res,200,{ok:true});
  }
  const title=String(b.title||'').trim(), category=String(b.category||''), match=String(b.match_name||'').trim();
  const result=String(b.result||'').trim(), played=String(b.played_at||''), team=String(b.team_name||'').trim();
  const image=String(b.image_url||''), video=String(b.video_url||'');
  if(!title||!match||!result||!played) return send(res,422,{error:'Title, match, result and match date/time are required.'});
  if(!['Tournament','Scrim'].includes(category)) return send(res,422,{error:'Choose Tournament or Scrim.'});
  if(!validUrl(image)||!validUrl(video)) return send(res,422,{error:'Media must be uploaded to this site first.'});
  const d=new Date(played); if(Number.isNaN(d.getTime())) return send(res,422,{error:'Invalid match date/time.'});
  await sql`INSERT INTO esports_results(title,category,match_name,team_name,result,played_at,image_url,video_url) VALUES(${title},${category},${match},${team||null},${result},${d.toISOString()},${image||null},${video||null})`;
  return send(res,200,{ok:true});
 }catch(e){fail(res,e)}
}
