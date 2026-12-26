import {join,frame} from './public/core.mjs'
export default {fetch(req,env){
 const path=new URL(req.url).pathname
 if(!/^\/room\/[a-z0-9-]{6,40}$/.test(path))return new Response('Unknown room',{status:404})
 return env.ROOM.get(env.ROOM.idFromName(path)).fetch(req)
}}
export class Room {
 clients=new Map()
 async fetch(req){
 if(req.headers.get('Upgrade')!=='websocket')return new Response('WebSocket required',{status:426})
 const [client,ws]=Object.values(new WebSocketPair())
 ws.accept()
 const peer={send:data=>ws.send(data),close:code=>ws.close(code,'Full')}
 join(this,peer)
 if(peer.receive){
 ws.addEventListener('message',e=>{if(typeof e.data==='string'&&e.data.length<=512)peer.receive(e.data)})
 const stop=()=>{if(![...this.clients.values()].includes(peer))return
 peer.leave();if(!this.clients.size){clearInterval(this.timer);this.timer=null;this.s=null}}
 ws.addEventListener('close',stop);ws.addEventListener('error',stop)
 this.timer??=setInterval(()=>frame(this),33)
 }
 return new Response(null,{status:101,webSocket:client})
 }
}
