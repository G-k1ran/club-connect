import { createServer, request as proxyRequest } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../frontend/dist', import.meta.url))
const backend = new URL(process.env.CLUB_BACKEND_URL ?? 'http://127.0.0.1:8090')
const port = Number(process.env.CLUB_FRONTEND_PORT ?? 5173)
const contentTypes = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png' }

const server=createServer(async (req,res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (url.pathname.startsWith('/api/')) {
    const upstream = proxyRequest(new URL(url.pathname + url.search,backend),{method:req.method,headers:req.headers},response=>{
      res.writeHead(response.statusCode ?? 502,response.headers)
      response.pipe(res)
    })
    upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()})
    req.pipe(upstream)
    return
  }
  if (!['GET','HEAD'].includes(req.method ?? '')) {res.writeHead(405).end();return}
  let file
  try { file=resolve(root,'.'+decodeURIComponent(url.pathname)) }
  catch {res.writeHead(400).end();return}
  if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403).end();return}
  if (!(await stat(file).catch(()=>null))?.isFile()) {
    if(url.pathname.startsWith('/assets/')){res.writeHead(404).end();return}
    file=resolve(root,'index.html')
  }
  const info=await stat(file).catch(()=>null)
  if(!info){res.writeHead(503).end('Build the frontend before opening it.');return}
  res.writeHead(200,{'Content-Type':contentTypes[extname(file)]??'application/octet-stream','Content-Length':info.size,'X-Content-Type-Options':'nosniff'})
  if(req.method==='HEAD')res.end()
  else createReadStream(file).on('error',()=>res.destroy()).pipe(res)
})

server.on('upgrade',(req,client,head)=>{
  const route=new URL(req.url??'/','http://localhost')
  if(route.pathname!=='/api/v1/public/notifications/socket'){client.end();return}
  const upstream=proxyRequest(new URL(route.pathname+route.search,backend),{headers:req.headers})
  upstream.on('response',()=>client.end())
  upstream.on('error',()=>client.destroy())
  upstream.on('upgrade',(response,socket,extra)=>{
    client.write('HTTP/1.1 101 Switching Protocols\r\n'+Object.entries(response.headers).map(([key,value])=>key+': '+value).join('\r\n')+'\r\n\r\n')
    if(extra.length)client.write(extra)
    if(head.length)socket.write(head)
    client.pipe(socket)
    socket.pipe(client)
    client.on('error',()=>socket.destroy())
    socket.on('error',()=>client.destroy())
  })
  upstream.end()
})
server.listen(port,'127.0.0.1',()=>console.log('Club Connect frontend on http://localhost:'+port))