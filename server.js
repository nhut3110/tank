const {join,frame}=require('./public/core.mjs'),rooms=new Map(),fs=require('fs')
const server=require('http').createServer((req,res)=>{
 const file=req.url.split('?')[0].slice(1)||'index.html'
 if(!['index.html','core.mjs','game.js'].includes(file))return res.writeHead(404).end()
 res.setHeader('Content-Type',file.endsWith('html')?'text/html; charset=utf-8':'text/javascript')
 res.end(fs.readFileSync(__dirname+'/public/'+file))
})
new (require('ws').WebSocketServer)({server,maxPayload:512}).on('connection',(ws,req)=>{
 const key=req.url,r=rooms.get(key)||{clients:new Map()}
 rooms.set(key,r);join(r,ws)
 if(!ws.receive)return
 ws.on('message',ws.receive)
 ws.on('close',()=>{ws.leave();if(!r.clients.size)rooms.delete(key)})
})
setInterval(()=>{for(const r of rooms.values())frame(r)},1000/30)
server.listen(process.env.PORT||4174)
