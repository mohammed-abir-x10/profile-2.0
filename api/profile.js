import { sql } from '../lib/db.js';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';
const BLOB=/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;
export default async function handler(req,res){
 try{
  const me=await getUser(req); if(!me) return send(res,401,{error:'Please log in.'});
  if(req.method==='GET') return send(res,200,{user:me});
  if(req.method!=='POST') return send(res,405,{error:'Method not allowed'});
  if(!sameOrigin(req)) return send(res,403,{error:'Bad origin'});
  const b=body(req), name=String(b.display_name||'').trim(), avatar=String(b.avatar_url||'').trim();
  if(name.length<2||name.length>60) return send(res,422,{error:'Display name must be 2-60 characters.'});
  if(avatar&&!BLOB.test(avatar)) return send(res,422,{error:'Upload a valid profile image first.'});
  await sql`UPDATE users SET display_name=${name},avatar_url=${avatar||null} WHERE id=${me.id}`;
  return send(res,200,{ok:true});
 }catch(e){fail(res,e)}
}
