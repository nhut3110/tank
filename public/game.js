import {join,frame} from './core.mjs'
const $=id=>document.getElementById(id),c=$('field'),g=c.getContext('2d'),pi=Math.PI
let s,id=0,me,ws,local,seed,ox,oy,muted=false,ac,prev='',msg='',lastMap=0
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
function rect(x,y,w,h,color){g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h)}
function slab(x,y,w,h,d,top,side,light){
 rect(x,y,w,h+d,'#16232a');rect(x+1,y+1,w-2,h+d-2,side);rect(x+1,y+1,w-2,h-2,top)
 rect(x+2,y+1,w-4,2,light);rect(x+1,y+3,2,h-5,light)
}
function label(str,x,y,color='white',size=10){
 g.font='900 '+size+'px monospace';g.textAlign='center';g.lineWidth=3;g.strokeStyle='#121d24';g.strokeText(str,x,y);g.fillStyle=color;g.fillText(str,x,y)
}
const palettes=[
 ['#619444','#77aa4b','#4c823f','#345f38','#224539','#427f40','#80b845','#c6ac71','#d4bc82'],
 ['#c99a58','#e9b86c','#b38147','#834833','#5b3930','#a65131','#ed8443','#e2b972','#f1cb8f'],
 ['#bdd9eb','#e3f4f5','#95b6d2','#65899d','#29465b','#497790','#efffff','#91afc5','#aecad8']]
let p
function tree(x,y,h){
 rect(x-13,y-3,32,7,'#0a171944');rect(x-4,y-14,8,15,'#492f27')
 for(let j=0;j<3;j++){
 let r=h-j*3
 for(let i=r-1;i>=0;i-=3){
 let w=r-i
 rect(x-w,y-9-j*10-i,2*w,3,p[4]);rect(x-w+2,y-9-j*10-i,Math.max(1,w*2-5),4,p[5])
 rect(x-w+3,y-9-j*10-i,Math.max(1,w-3),3,p[6])
 }
 }
}
let terrain=document.createElement('canvas'),cache=''
function ground(){
 seed=143+s.map;p=palettes[s.map]
 rect(-ox,-oy,c.width,c.height,p[3])
 for(let y=-oy;y<13*28+oy+50;y+=16)for(let x=-ox;x<672+ox;x+=22)if(y<0||x<0||x>670||y>366)tree(x+rand()*18,y,13+~~(rand()*11))
 rect(-5,-5,682,374,'#23332e');rect(0,0,672,364,p[0])
 for(let y=0;y<364;y+=4)for(let x=0;x<672;x+=4){
 let road=Math.min(Math.abs(x-336+10*Math.sin(y/44))-23,Math.abs(y-113+6*Math.cos(x/32))-21,Math.abs(y-235+8*Math.sin(x/49))-20,Math.abs(Math.abs(x-336)-222+10*Math.sin(y/40))-17)<rand()*12
 if(road)rect(x,y,4,4,p[rand()<.24?7:8])
 else if(rand()<.26)rect(x,y,4,4,p[rand()<.5?1:2])
 }
 for(let i=0;i<450;i++){
 let x=rand()*664,y=rand()*360
 rect(x,y,6,2,'#18271932');rect(x+1,y-2,3,2,'#fff6bf70')
 if(i%4==0){rect(x,y-4,2,4,p[3]);rect(x+3,y-3,2,3,p[2]);if(i%12===0)rect(x,y-5,3,2,'#ffe491')}
 }
 for(let i=0;i<21;i++)for(let y of [-6,364])slab(i*32,y,32,6,3,'#798076','#454945','#989f8c')
 for(let i=0;i<13;i++)for(let x of [-9,672])slab(x,i*28-4,9,28,4,'#798076','#454945','#989f8c')
 for(let w of s.walls)if(w.t=='water'){
 let x=w.x*32,y=w.y*28
 rect(x,y,32,28,'#257595');rect(x,y+4,32,24,'#36a7be')
 for(let i=0;i<15;i++)rect(x+rand()*25,y+rand()*26,7,2,i%3?'#248dab':'#87e4da')
 }
 terrain.width=c.width;terrain.height=c.height;terrain.getContext('2d').drawImage(c,0,0)
}
function block(w){
 let x=w.x*32,y=w.y*28
 rect(x+3,y+6,33,24,'#1d242958')
 if(w.t=='steel'){
 slab(x,y-9,32,28,10,'#788996','#384552','#bccdd1')
 slab(x+5,y-4,22,18,2,'#586977','#3d515c','#687b85')
 for(let i of [3,26])for(let j of [-6,13])rect(x+i,y+j,3,3,'#daebec')
 for(let i=0;i<3;i++)rect(x+10+i*5,y,3,9,'#31414a')
 }else if(w.t=='brick'){
 rect(x,y-9,32,37,'#572f26')
 for(let j=0;j<4;j++)for(let i=j%2?-8:0;i<32;i+=16){
 let l=x+Math.max(i,0),u=y-9+j*9,b=i<0||i===24?7:15
 rect(l,u,b,8,j===3?'#934227':(i+j+w.x)%3?'#cc6036':'#df7842')
 rect(l,u,b,2,j===3?'#b8542d':'#ffab62');rect(l,u+7,b,1,'#853422')
 }
 if(w.h===1)for(let j=0;j<12;j++)rect(x+13+Math.sin(j)*5,y-9+3*j,5,4,'#482922')
 }
}
function tank(t){
 let x=t.x*32,y=t.y*28,colors=t.bot?['#e54d40','#862332','#ff9380']:t.id===id?['#ffbf13','#ad610e','#fff28c']:['#3dc5ef','#146da4','#aeefff']
 let [a,b,l]=colors
 g.save();g.translate(Math.round(x),Math.round(y))
 rect(-13,-7,30,20,'#15212b66')
 g.save();g.rotate(t.b+pi/2)
 for(let i of [-14,6]){
 slab(i,-14,8,27,2,'#333942','#141b22','#697079')
 for(let j=-11;j<13;j+=4)rect(i+1,j,6,2,'#858780')
 }
 slab(-10,-13,20,25,3,a,b,l)
 for(let i of [-8,5])rect(i,-11,4,4,'#fff9db')
 rect(-6,7,12,3,b);g.restore()
 g.translate(0,-5);g.rotate(t.a+pi/2)
 slab(-3,-22+(t.c>7&&!t.bot?3:0),6,20,1,'#616774','#20262e','#adb6ac')
 slab(-4,-22,8,6,1,a,b,l)
 slab(-9,-8,18,16,4,a,b,l);slab(-5,-5,10,9,1,b,b,a);rect(-3,-3,6,4,a)
 g.restore()
 if(t.id===id){
 label(t.rapid?'RAPID':'YOU',x,y-35,'#ffdf53')
 for(let i=0;i<4;i++)rect(x-4+i,y-31+i,8-2*i,1,'#ffde48')
 }else if(!t.bot||t.h<2){rect(x-11,y-23,22,4,'#20252a');rect(x-10,y-22,20*t.h/(t.bot?2:5),2,t.bot?'#ff6154':'#68eaff')}
}
function draw(){
 if(!s)return
 const scale=Math.min(c.clientWidth/712,c.clientHeight/430)
 let W=Math.ceil(c.clientWidth/scale),H=Math.ceil(c.clientHeight/scale)
 if(W!==c.width||H!==c.height){c.width=W;c.height=H}
 ox=~~((W-672)/2);oy=~~((H-364)/2)+14
 g.setTransform(1,0,0,1,ox,oy)
 let key=[s.map,W,H].join()
 if(cache!==key){cache=key;ground()}
 g.drawImage(terrain,-ox,-oy)
 for(let w of s.walls)if(w.t!='water')block(w)
 slab(321,303,30,25,6,'#253d4f','#162035','#91a8ad')
 label('★',336,323,'#ffd755',21)
 rect(320,336,32,5,'#142432');rect(321,337,5*s.base.h,3,'#69eca6')
 for(let d of s.drops){slab(d.x*32-9,d.y*28-10,18,17,2,d.med?'#44b777':'#ebad23','#525552','white');label(d.med?'+':'⚡',d.x*32,d.y*28+3)}
 me=s.players.find(t=>t.id===id)
 for(let t of [...s.players,...s.bots])if(t.h)tank(t)
 for(let b of s.shots)for(let i=3;i>=0;i--)rect(b.x*32-3-i*3*Math.cos(b.a),b.y*28-6-i*3*Math.sin(b.a),6,5,i?b.bot?'#fc3825aa':'#ffc938af':'#ffffdf')
 for(let f of s.fx){
 if(f.life===10)beep(f.big?75:155,.12)
 for(let j=0;j<13;j++){let r=(11-f.life)*(f.big?3:1.3);rect(f.x*32+Math.cos(j*7)*r-4,f.y*28+Math.sin(j*7)*r-4,f.life,f.life,['#ff7623','#fff8bf','#ffcd3c'][j%3])}
 }
 if(me?.c===10||me?.rapid&&me.c===4)beep(240,.06)
 $('hp').textContent='▰'.repeat(me?.h||0)+'▱'.repeat(5-(me?.h||0))
 $('wave').textContent='0'+s.wave+' / 05';$('kills').textContent=s.kills;$('maps').value=$('maps').options[s.map].value
 $('count').textContent=s.players.length+'/4'
 let guest=s.host!==id
 for(let k of ['maps','pause','restart','resume'])$(k).disabled=guest
 $('notice').textContent=msg||(!me?.h?'Spectating · Respawn next wave':matchMedia('(orientation:portrait)').matches?'Rotate for landscape':'')
 if(s.end||s.pause){
 $('title').textContent=s.end||'Paused';$('info').textContent=guest?'Waiting for host':'Defend the star through 5 waves'
 $('resume').style.display=s.end?'none':'inline-flex'
 if(!$('menu').open)$('menu').showModal()
 }else $('menu').close()
}
function beep(freq,d){
 if(!ac||muted)return
 let o=ac.createOscillator(),v=ac.createGain(),t=ac.currentTime
 o.type='triangle';o.frequency.value=freq;o.frequency.exponentialRampToValueAtTime(40,t+d)
 v.gain.value=.19;v.gain.exponentialRampToValueAtTime(.001,t+d)
 o.connect(v).connect(ac.destination);o.start();o.stop(t+d)
}
function audio(){ac??=new AudioContext();if(ac.state==='suspended')ac.resume()}
$('sound').onclick=()=>{$('waves').style.display=(muted=!muted)?'none':''}
function solo(map=0){
 local={clients:new Map(),local:true}
 join(local,{send:data=>{let state=JSON.parse(data);if(state.base)s=state;else id=state.id}})
 send({cmd:'reset',map})
}
function send(k){
 let data=JSON.stringify(k)
 if(local)local.clients.get(0).receive(data)
 else if(ws?.readyState===1)ws.send(data)
}
const origin=location.hostname==='tank.mndp.cloud'||location.hostname.endsWith('.vercel.app') ? 'https://tank-front.vominhnhut31102002.workers.dev' : ''
function connect(room,host=false){
 local=null;msg='Connecting…';prev=''
 ws=new WebSocket((origin||location.origin).replace(/^http/,'ws')+'/room/'+room)
 ws.onmessage=e=>{
 let state=JSON.parse(e.data)
 if(!state.base){id=state.id;if(host)send({cmd:'reset',map:lastMap});return}
 msg='';s=state;draw()
 }
 ws.onclose=e=>{
 msg=e.code===4001?'Room full · Solo mode':'Disconnected · Solo mode'
 ws=null;solo(lastMap);history.replaceState(null,'','/')
 $('share').close();setTimeout(()=>msg='',4000)
 }
}
const room=new URLSearchParams(location.search).get('room')
if(room)connect(room);else solo()
$('invite').onclick=()=>{
 if(local){
 if(s.run&&!s.end&&!confirm("Start a fresh co-op match? This replaces your solo run."))return
 let key=Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>n.toString(16).padStart(2,'0')).join('')
 history.replaceState(null,'','?room='+key);lastMap=s.map;connect(key,true)
 }
 $('link').value=location.href
 $('hint').textContent=location.hostname==='localhost'?'For phones open the game via your LAN IP first.':'Share this link with your friends.'
 $('copy').textContent='Copy link';$('share').showModal()
}
$('copy').onclick=async()=>{
 $('link').select()
 try{await navigator.clipboard.writeText(location.href)}catch{if(!document.execCommand('copy'))return}
 $('copy').textContent='Copied!'
}
$('pause').onclick=$('resume').onclick=()=>send({cmd:'pause'})
$('menu').oncancel=e=>{e.preventDefault();if(!s.end)send({cmd:'pause'})}
$('restart').onclick=()=>send({cmd:'reset'})
$('maps').onchange=e=>{send({cmd:'reset',map:e.target.selectedIndex});e.target.blur()}
let keys=new Set(),a=null,fire=false,x=0,y=0
function input(){
 let key=k=>+keys.has(k),dx=key('ArrowRight')-key('ArrowLeft'),dy=key('ArrowDown')-key('ArrowUp')
 if(dx||dy)a=Math.atan2(dy,dx)
 let data={x:x||key('KeyD')-key('KeyA'),y:y||key('KeyS')-key('KeyW'),a,f:fire||key('Space')}
 let str=JSON.stringify(data)
 if(str!==prev&&!$("share").open){send(data);prev=str}
}
onkeydown=e=>{
 audio()
 if(document.querySelector('dialog[open]')||e.target.tagName==='SELECT')return
 if(e.code==='Escape'&&!e.repeat)$('pause').click()
 if(/Arrow|Space/.test(e.code))e.preventDefault()
 keys.add(e.code);input()
}
onkeyup=e=>{keys.delete(e.code);input()}
onblur=()=>{x=y=0;keys.clear();fire=false;input()}
addEventListener('pointerdown',audio)
function point(e){
 if(!me||e.pointerType==='touch')return
 let r=c.getBoundingClientRect()
 a=Math.atan2(((e.clientY-r.top)*c.height/r.height-oy+5)/28-me.y,((e.clientX-r.left)*c.width/r.width-ox)/32-me.x)
}
c.onpointermove=point;c.onpointerdown=e=>{point(e);if(e.pointerType!='touch')fire=true;input()}
addEventListener('pointerup',e=>{if(e.pointerType!='touch'){fire=false;input()}})
for(let pad of [$('move'),$('aim')]){
 pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pad.onpointermove(e)}
 pad.onpointermove=e=>{
 if(!pad.hasPointerCapture(e.pointerId))return
 let r=pad.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,d=Math.hypot(dx,dy),q=Math.min(1,34/d)
 pad.firstChild.style.transform='translate('+dx*q+'px,'+dy*q+'px)'
 if(pad.id==='move'){x=Math.abs(dx)>Math.max(6,d*.38)?Math.sign(dx):0;y=Math.abs(dy)>Math.max(6,d*.38)?Math.sign(dy):0}
 else{a=Math.atan2(dy,dx);fire=d>8}
 input()
 }
 pad.onlostpointercapture=()=>{pad.firstChild.style.transform='';if(pad.id==='move')x=y=0;else fire=false;input()}
}
setInterval(()=>{input();if(local){frame(local);draw()}},33)
