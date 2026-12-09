import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { sql } from '../lib/db.js';
import { send, sameOrigin, body, fail } from '../lib/auth.js';
async function emailReset(email,token){
 const key=process.env.RESEND_API_KEY, from=process.env.RESEND_FROM_EMAIL;
 if(!key||!from) throw new Error('Password recovery email is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL in Vercel.');
 const url=`${process.env.PUBLIC_SITE_URL||'https://'+process.env.VERCEL_URL}/reset-password?token=${encodeURIComponent(token)}`;
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({from,to:[email],subject:'Reset your password',html:`<p>We received a request to reset your password.</p><p><a href="${url}">Reset password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>`})});
 if(!r.ok) throw new Error('Could not send recovery email.');
}
export default async function handler(req,res){
 try{
  if(req.method!=='POST') return send(res,405,{error:'Method not allowed'});
  if(!sameOrigin(req)) return send(res,403,{error:'Bad origin'});
  const b=body(req), action=String(b.action||'request'), email=String(b.email||'').trim().toLowerCase();
  if(action==='request'){
   if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res,422,{error:'Enter a valid email.'});
   const rows=await sql`SELECT id,email FROM users WHERE email=${email}`;
   if(rows[0]){
    const token=crypto.randomBytes(32).toString('hex'), hash=crypto.createHash('sha256').update(token).digest('hex');
    await sql`INSERT INTO password_resets(user_id,token_hash,expires_at) VALUES(${rows[0].id},${hash},now()+interval '30 minutes')`;
    await emailReset(rows[0].email,token);
   }
   return send(res,200,{ok:true,message:'If that email is registered, a recovery link has been sent.'});
  }
  if(action==='reset'){
   const token=String(b.token||''), password=String(b.password||'');
   if(token.length!==64||password.length<8||password.length>72) return send(res,422,{error:'Invalid token or password (8-72 characters).'});
   const hash=crypto.createHash('sha256').update(token).digest('hex');
   const rows=await sql`SELECT id,user_id FROM password_resets WHERE token_hash=${hash} AND used_at IS NULL AND expires_at>now() ORDER BY created_at DESC LIMIT 1`;
   if(!rows[0]) return send(res,400,{error:'This recovery link is invalid or expired.'});
   const passHash=await bcrypt.hash(password,10);
   await sql`UPDATE users SET password_hash=${passHash} WHERE id=${rows[0].user_id}`;
   await sql`UPDATE password_resets SET used_at=now() WHERE id=${rows[0].id}`;
   return send(res,200,{ok:true});
  }
  return send(res,400,{error:'Unknown action'});
 }catch(e){fail(res,e)}
}
