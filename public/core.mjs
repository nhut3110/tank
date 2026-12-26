const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function tank(id,x,y,bot=false){
 return {id,x,y,bot,a:bot?Math.PI/2:-Math.PI/2,b:bot?Math.PI/2:-Math.PI/2,h:bot?2:5,c:0}
}
function reset(r,map){
 const walls=[],base={x:10.5,y:11.5,h:6}
 function row(x,y,n,t='brick',vertical=false){
 for(let i=0;i<n;i++)walls.push({x:x+(vertical?0:i),y:y+(vertical?i:0),t,h:t=='brick'?2:99})
 }
 for(let s of [0,1]){
 const X=(x,n=1)=>s?21-x-n:x
 row(X(2,3),2,3);row(X(6),2,2,'steel',true)
 row(X(1,3),5,3,'water');row(X(1,2),6,2,'water')
 row(X(5,3),6,3);row(X(5),5,1)
 row(X(2),8,2,'brick',true);row(X(4,2),10,2,'steel')
 row(X(9),11,1);row(X(9),12,1)
 }
 row(9,10,3)
 if(map==1){row(8,4,5);row(10,5,2,'steel',true);row(6,8,2);row(13,8,2)}
 else if(map==2){row(7,4,3,'water');row(11,4,3,'water');row(9,7,3)}
 else {row(9,2,3);row(9,5,1,'steel');row(11,5,1,'steel');row(9,6,3)}
 r.s={map,walls,base,players:[...r.clients.keys()].map(i=>spawn(i)),bots:[],shots:[],fx:[],drops:[],wave:1,kills:0,run:false,pause:false,end:''}
 wave(r.s)
}
function spawn(i){return tank(i,[7.5,13.5,6.5,14.5][i],10.5)}
function wave(s){
 s.bots=[1.5,7.5,13.5,19.5].map((x,i)=>tank(10+i,x,i%3?1.2:3.5,true))
 s.left=s.wave*2
}
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
function wall(s,x,y,d=0){return s.walls.find(w=>x+d>w.x&&x-d<w.x+1&&y+d>w.y&&y-d<w.y+1)}
function move(s,t,a,speed){
 let x=t.x+Math.cos(a)*speed,y=t.y+Math.sin(a)*speed
 const free=(x,y)=>x>.39&&x<20.61&&y>.39&&y<12.61&&!wall(s,x,y,.38)&&dist({x,y},s.base)>.89&&![...s.players,...s.bots].some(o=>o!==t&&o.h&&dist({x,y},o)<.79)
 let old={...t}
 if(free(x,t.y))t.x=x
 if(free(t.x,y))t.y=y
 t.b=a
 return dist(t,old)>.001
}
function fire(s,t){
 if(t.c>0)return
 t.c=t.bot?55+Math.random()*40:t.rapid>0?4:10
 s.shots.push({x:t.x,y:t.y,a:t.a,bot:t.bot})
}
function tick(r){
 const s=r.s
 if(!s.run||s.pause||s.end)return
 s.fx=s.fx.filter(f=>--f.life>0)
 for(let t of s.players){
 if(!t.h)continue
 let k=r.clients.get(t.id).input
 t.c--;if(t.rapid)t.rapid--
 if(k.x||k.y)move(s,t,Math.atan2(k.y,k.x),.112)
 if(k.a!=null)t.a=k.a
 if(k.f)fire(s,t)
 s.drops=s.drops.filter(d=>{
 if(dist(t,d)>.72)return true
 if(d.med)t.h=Math.min(5,t.h+2);else t.rapid=240
 return false})
 }
 for(let t of s.bots){
 t.c--
 const target=[s.base,...s.players.filter(p=>p.h)].sort((a,b)=>dist(t,a)-dist(t,b))[0]
 const a=Math.atan2(target.y-t.y,target.x-t.x)
 if(!t.timer||--t.timer<=0){t.timer=38;t.dir=a+(Math.random()-.5)*1.1}
 if(!move(s,t,t.dir,.032+s.wave*.004)){t.dir=a+(Math.random()>.5?1:-1)*1.45;t.timer=24}
 if(t.c>12||!t.a)t.a=a
 fire(s,t)
 }
 s.shots=s.shots.filter(b=>{
 for(let j=0;j<4;j++){
 let v=b.bot?.038:.083
 b.x+=Math.cos(b.a)*v;b.y+=Math.sin(b.a)*v
 if(b.x<0||b.x>21||b.y<0||b.y>13)return false
 let w=wall(s,b.x,b.y),hit=(b.bot?[...s.players,s.base]:s.bots).find(t=>t.h&&dist(t,b)<.46)
 if(w&&w.t!='water'){
 if(w.t=='brick'&&!--w.h)s.walls.splice(s.walls.indexOf(w),1)
 }else if(hit){
 if(!--hit.h&&hit.bot){
 s.kills++;if(s.kills%3==0)s.drops.push({x:hit.x,y:hit.y,med:s.kills%6===0})
 }
 }else continue
 s.fx.push({...b,life:10,big:hit?.h===0})
 return false
 }
 return true
 })
 s.bots=s.bots.filter(t=>t.h)
 if(!s.base.h||!s.players.some(p=>p.h))s.end='Mission failed'
 else if(!s.bots.length){
 if(s.left){let n=Math.min(4,s.left);s.left-=n;s.bots=[.5,8.5,12.5,20.5].slice(0,n).map((x,i)=>tank(i+10,x,.6,true))}
 else if(s.wave===5)s.end='Victory!'
 else{s.wave++;wave(s);for(let p of s.players)Object.assign(p,spawn(p.id))}
 }
}
export function join(r,ws){
 let id=[0,1,2,3].find(i=>!r.clients.has(i))
 if(id==null)return ws.close(4001)
 r.last=null;r.clients.set(id,ws);ws.input={}
 if(!r.s)reset(r,0);else r.s.players.push(spawn(id))
 ws.send(JSON.stringify({id}))
 ws.receive=data=>{
 try{
 let k=JSON.parse(data),s=r.s
 if(k.cmd){
 if(id!==r.clients.keys().next().value)return
 if(k.cmd=='pause')s.pause=!s.pause
 if(k.cmd=='reset')reset(r,[0,1,2].includes(k.map)?k.map:s.map)
 }else{
 ws.input={x:Math.sign(+k.x)||0,y:Math.sign(+k.y)||0,a:Number.isFinite(k.a)?k.a:null,f:!!k.f}
 if(!s.run&&Number.isFinite(k.a))s.players.find(t=>t.id===id).a=k.a
 if(k.x||k.y||k.f)s.run=true
 }
 }catch{}
 }
 ws.leave=()=>{r.clients.delete(id);r.s.players=r.s.players.filter(p=>p.id!==id)}
}
export function frame(r){
 tick(r);r.s.host=r.clients.keys().next().value
 let data=JSON.stringify(r.s)
 if(r.last===data&&!r.local)return
 r.last=data
 for(let ws of r.clients.values())if(!(ws.bufferedAmount>65536))ws.send(data)
}
