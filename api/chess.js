import { Chess } from 'chess.js';
import { randomBytes } from 'node:crypto';
import { sql } from '../lib/db.js';
import { getUser, send, sameOrigin, body, fail } from '../lib/auth.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const code = () => randomBytes(4).toString('hex').toUpperCase();
export default async function handler(req,res){
  try{
    const me=await getUser(req);
    if(!me) return send(res,401,{error:'Please log in to play online chess.'});
    if(req.method==='GET'){
      const roomCode=String(req.query?.code||'').toUpperCase();
      if(!/^[A-F0-9]{8}$/.test(roomCode)) return send(res,400,{error:'Enter a valid 8-character room code.'});
      const rows=await sql`SELECT r.*,w.username AS white_name,b.username AS black_name FROM chess_rooms r JOIN users w ON w.id=r.white_user_id LEFT JOIN users b ON b.id=r.black_user_id WHERE r.room_code=${roomCode} LIMIT 1`;
      const r=rows[0]; if(!r) return send(res,404,{error:'Room not found.'});
      if(r.white_user_id!==me.id && r.black_user_id!==me.id) return send(res,403,{error:'You are not a player in this room.'});
      return send(res,200,{room:{code:r.room_code,fen:r.fen,pgn:r.pgn,status:r.status,whiteName:r.white_name,blackName:r.black_name,myColor:r.white_user_id===me.id?'w':'b'}});
    }
    if(req.method!=='POST') return send(res,405,{error:'Method not allowed'});
    if(!sameOrigin(req)) return send(res,403,{error:'Bad origin'});
    const b=body(req), action=String(b.action||'');
    if(action==='create'){
      let roomCode;
      for(let i=0;i<5;i++){
        roomCode=code();
        try{
          const rows=await sql`INSERT INTO chess_rooms(room_code,white_user_id,fen,status) VALUES(${roomCode},${me.id},${START},'waiting') RETURNING room_code`;
          return send(res,200,{code:rows[0].room_code});
        }catch(e){ if(i===4) throw e; }
      }
    }
    const roomCode=String(b.code||'').toUpperCase();
    if(!/^[A-F0-9]{8}$/.test(roomCode)) return send(res,400,{error:'Invalid room code.'});
    const rows=await sql`SELECT * FROM chess_rooms WHERE room_code=${roomCode} LIMIT 1`;
    const room=rows[0]; if(!room) return send(res,404,{error:'Room not found.'});
    if(action==='join'){
      if(room.white_user_id===me.id || room.black_user_id===me.id) return send(res,200,{ok:true});
      if(room.black_user_id) return send(res,409,{error:'This room already has two players.'});
      if(room.status!=='waiting') return send(res,409,{error:'This room is no longer waiting.'});
      await sql`UPDATE chess_rooms SET black_user_id=${me.id},status='active',updated_at=now() WHERE id=${room.id} AND black_user_id IS NULL`;
      return send(res,200,{ok:true});
    }
    if(action==='move'){
      if(room.white_user_id!==me.id && room.black_user_id!==me.id) return send(res,403,{error:'You are not a player in this room.'});
      if(room.status!=='active') return send(res,409,{error:'Waiting for the second player.'});
      const game=new Chess(room.fen), color=room.white_user_id===me.id?'w':'b';
      if(game.turn()!==color) return send(res,409,{error:'It is not your turn.'});
      let move;
      try{move=game.move({from:String(b.from||''),to:String(b.to||''),promotion:String(b.promotion||'q')});}
      catch{move=null;}
      if(!move) return send(res,422,{error:'That is not a legal chess move.'});
      const status=game.isGameOver()?'finished':'active';
      const updated=await sql`UPDATE chess_rooms SET fen=${game.fen()},pgn=${game.pgn()},status=${status},updated_at=now() WHERE id=${room.id} AND fen=${room.fen} RETURNING id`;
      if(!updated.length) return send(res,409,{error:'The board changed. Refreshing the latest position.'});
      return send(res,200,{ok:true,fen:game.fen(),pgn:game.pgn(),status});
    }
    if(action==='resign'){
      if(room.white_user_id!==me.id && room.black_user_id!==me.id) return send(res,403,{error:'You are not a player in this room.'});
      await sql`UPDATE chess_rooms SET status='finished',updated_at=now() WHERE id=${room.id}`;
      return send(res,200,{ok:true});
    }
    return send(res,400,{error:'Unknown chess action.'});
  }catch(e){fail(res,e)}
}
