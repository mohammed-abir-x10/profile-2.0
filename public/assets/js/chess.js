import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm';

const $=id=>document.getElementById(id);
const modePicker=$('modePicker'),panel=$('gamePanel'),boardEl=$('chessBoard');
let game=new Chess(),mode='',flipped=false,selected=null,legalTargets=[],history=[],roomCode='',myColor='w',poller=null,aiBusy=false;
const glyph={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
const value={p:100,n:320,b:330,r:500,q:900,k:20000};
const pieceName=p=>p?`${p.color==='w'?'White':'Black'} ${p.type.toUpperCase()}`:'';
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function setStatus(text){$('gameStatus').textContent=text}
function clearPoll(){if(poller){clearInterval(poller);poller=null}}
function start(modeName){
 clearPoll();mode=modeName;game=new Chess();history=[];selected=null;legalTargets=[];roomCode='';flipped=false;aiBusy=false;
 modePicker.hidden=true;panel.hidden=false;$('onlineTools').hidden=mode!=='online';$('aiSettings').hidden=mode!=='ai';
 $('modeLabel').textContent=mode==='ai'?'PLAYER VS AI':mode==='local'?'LOCAL MULTIPLAYER':'ONLINE MULTIPLAYER';
 $('gameTitle').textContent=mode==='ai'?'You vs Computer':mode==='local'?'Same Device':'Play with a Friend';
 $('topPlayer').textContent=mode==='ai'?'Computer':'Black';$('bottomPlayer').textContent=mode==='online'?'You (White)':'White';
 $('topMeta').textContent=mode==='ai'?'AI opponent':mode==='online'?'Waiting for friend':'Player 2';
 $('bottomMeta').textContent=mode==='online'?'Room host':'Player 1';
 $('roomInfo').textContent=mode==='online'?'Create a room and share its code, or join a friend’s room.':'';
 $('undoMove').disabled=mode==='online';$('promotionBox').hidden=true;
 render();setStatus(mode==='online'?'Create or join a room to start online play.':'White to move.');
}
function render(){
 const files='abcdefgh',ranks='87654321',last=game.history({verbose:true}).at(-1);
 const squares=[];for(let r=0;r<8;r++)for(let c=0;c<8;c++)squares.push(files[c]+ranks[r]);
 if(flipped)squares.reverse();
 boardEl.innerHTML='';
 const targets=new Set(legalTargets.map(m=>m.to));
 squares.forEach(sq=>{
  const f=files.indexOf(sq[0]),r=8-Number(sq[1]),p=game.get(sq),btn=document.createElement('button');
  btn.type='button';btn.className='chess-square '+((r+f)%2?'dark':'light');
  if(selected===sq)btn.classList.add('selected');
  if(targets.has(sq))btn.classList.add(p?'capture':'legal');
  if(last&&(last.from===sq||last.to===sq))btn.classList.add('last');
  btn.setAttribute('aria-label',sq+(p?' '+pieceName(p):' empty'));
  btn.innerHTML=(p?glyph[p.color+p.type]:'')+((f===0||r===7)?`<span class="coord">${f===0?8-r:files[f]}</span>`:'');
  btn.addEventListener('click',()=>clickSquare(sq));boardEl.append(btn);
 });
 $('topTurn').textContent=game.turn()==='b'?'Black to move':'Black';
 $('bottomTurn').textContent=game.turn()==='w'?'White to move':'White';
 $('moveHistory').innerHTML=game.history().length?game.history().map((m,i)=>i%2===0?`<li><b>${Math.floor(i/2)+1}.</b> ${escape(m)}${game.history()[i+1]?' · '+escape(game.history()[i+1]):''}</li>`:'').filter(Boolean).join(''):'<li class="muted">Moves will appear here.</li>';
 updateCaptured();
 if(game.isCheckmate())setStatus(`Checkmate — ${game.turn()==='w'?'Black':'White'} wins.`);
 else if(game.isDraw())setStatus('Game drawn.');
 else setStatus(`${game.turn()==='w'?'White':'Black'} to move${game.isCheck()?' · Check':''}`);
}
function updateCaptured(){
 const start='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
 const initial={w:{p:8,n:2,b:2,r:2,q:1},b:{p:8,n:2,b:2,r:2,q:1}},now={w:{p:0,n:0,b:0,r:0,q:0},b:{p:0,n:0,b:0,r:0,q:0}};
 game.board().flat().filter(Boolean).forEach(p=>{if(now[p.color][p.type]!==undefined)now[p.color][p.type]++});
 const icons={p:'♟',n:'♞',b:'♝',r:'♜',q:'♛'};
 const fmt=color=>Object.keys(initial[color]).map(k=>icons[k].repeat(Math.max(0,initial[color][k]-now[color][k]))).join('')||'—';
 $('whiteCaptured').textContent=fmt('w');$('blackCaptured').textContent=fmt('b');
}
function clickSquare(sq){
 if(game.isGameOver()||aiBusy)return;
 if(mode==='online'&&game.turn()!==myColor)return;
 const p=game.get(sq);
 if(selected&&legalTargets.some(m=>m.to===sq)){
  const moves=legalTargets.filter(m=>m.to===sq);
  if(moves.some(m=>m.promotion)){ $('promotionBox').hidden=false;$('promotionBox').dataset.from=selected;$('promotionBox').dataset.to=sq;return; }
  makeMove(selected,sq);return;
 }
 if(p&&p.color===game.turn()){selected=sq;legalTargets=game.moves({square:sq,verbose:true});}
 else {selected=null;legalTargets=[];}
 render();
}
function makeMove(from,to,promotion='q'){
 try{const m=game.move({from,to,promotion});if(!m)return;history.push(game.fen());selected=null;legalTargets=[];$('promotionBox').hidden=true;render();
  if(mode==='online')sendOnlineMove(m);
  else if(mode==='ai'&&!game.isGameOver()&&game.turn()==='b')setTimeout(aiMove,250);
 }catch(e){setStatus('That move is not legal.');}
}
document.querySelectorAll('[data-promotion]').forEach(b=>b.addEventListener('click',()=>makeMove($('promotionBox').dataset.from,$('promotionBox').dataset.to,b.dataset.promotion)));
function evalBoard(g){
 let score=0;g.board().forEach((row,r)=>row.forEach((p,c)=>{if(!p)return;let center=3.5-Math.abs(3.5-c)+3.5-Math.abs(3.5-r);let v=value[p.type]+(p.type==='p'?(p.color==='w'?(6-r)*7:(r-1)*7):p.type==='n'||p.type==='b'?center*5:0);score+=(p.color==='b'?v:-v)}));
 return score;
}
function minimax(g,depth,alpha,beta,maximizing){
 if(depth===0||g.isGameOver())return evalBoard(g);
 const moves=g.moves({verbose:true});
 if(maximizing){let best=-Infinity;for(const m of moves){g.move(m);best=Math.max(best,minimax(g,depth-1,alpha,beta,false));g.undo();alpha=Math.max(alpha,best);if(beta<=alpha)break}return best}
 let best=Infinity;for(const m of moves){g.move(m);best=Math.min(best,minimax(g,depth-1,alpha,beta,true));g.undo();beta=Math.min(beta,best);if(beta<=alpha)break}return best;
}
function aiMove(){
 if(game.isGameOver()||game.turn()!=='b')return;aiBusy=true;setStatus('Computer is thinking…');
 const depth=Number($('aiLevel').value),moves=game.moves({verbose:true});let best=-Infinity,choices=[];
 for(const m of moves){game.move(m);const score=minimax(game,depth-1,-Infinity,Infinity,false);game.undo();if(score>best){best=score;choices=[m]}else if(score===best)choices.push(m)}
 const chosen=choices[Math.floor(Math.random()*choices.length)];if(chosen)makeMove(chosen.from,chosen.to,chosen.promotion||'q');aiBusy=false;
}
function newGame(){if(mode==='online'){setStatus('Online room games cannot be reset locally. Create a new room.');return}game=new Chess();history=[];selected=null;legalTargets=[];$('promotionBox').hidden=true;render()}
$('newGame').addEventListener('click',newGame);
$('undoMove').addEventListener('click',()=>{if(mode==='online')return;game.undo();if(mode==='ai'&&game.turn()==='b')game.undo();selected=null;legalTargets=[];render()});
$('flipBoard').addEventListener('click',()=>{flipped=!flipped;render()});
$('changeMode').addEventListener('click',()=>{clearPoll();panel.hidden=true;modePicker.hidden=false});
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>start(b.dataset.mode)));
async function createRoom(){
 try{await window.me;if(!window.meUser){}const d=await window.api('/api/chess',{json:{action:'create'}});roomCode=d.code;myColor='w';$('roomInfo').textContent='Room code: '+roomCode+' — share this code with your friend.';await refreshRoom();startPolling();}
 catch(e){$('roomInfo').textContent=e.message}
}
async function joinRoom(){
 try{const code=$('roomCode').value.trim().toUpperCase();const d=await window.api('/api/chess',{json:{action:'join',code}});roomCode=code;myColor='b';$('roomInfo').textContent='Joined room '+code+'.';await refreshRoom();startPolling()}
 catch(e){$('roomInfo').textContent=e.message}
}
async function refreshRoom(){
 const d=await window.api('/api/chess?code='+encodeURIComponent(roomCode));const r=d.room;myColor=r.myColor;
 if(game.fen()!==r.fen){game.load(r.fen);selected=null;legalTargets=[];render()}
 $('topPlayer').textContent=r.blackName||'Waiting for friend';$('bottomPlayer').textContent=r.whiteName||'White';
 $('topMeta').textContent='Black';$('bottomMeta').textContent='White';
 $('roomInfo').textContent=`Room ${r.code} · ${r.status==='waiting'?'Waiting for second player':r.status==='finished'?'Game finished':'Connected'}`;
 $('gameStatus').textContent=r.status==='waiting'?'Waiting for a friend to join…':`${game.turn()==='w'?'White':'Black'} to move`;
 $('bottomTurn').textContent=myColor==='w'?'You are White':'Opponent is White';$('topTurn').textContent=myColor==='b'?'You are Black':'Opponent is Black';
}
function startPolling(){clearPoll();poller=setInterval(()=>refreshRoom().catch(e=>setStatus(e.message)),2200)}
async function sendOnlineMove(m){
 try{await window.api('/api/chess',{json:{action:'move',code:roomCode,from:m.from,to:m.to,promotion:m.promotion||'q'}});await refreshRoom()}
 catch(e){setStatus(e.message);await refreshRoom().catch(()=>{})}
}
$('createRoom').addEventListener('click',createRoom);$('joinRoom').addEventListener('click',joinRoom);
window.addEventListener('beforeunload',clearPoll);
