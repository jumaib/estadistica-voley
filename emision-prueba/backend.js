const hdr={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex,nofollow','Permissions-Policy':'camera=(self), microphone=(self)'};
const csp="default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; connect-src 'self' https://youtube.googleapis.com https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; media-src 'self' blob:; worker-src 'self' blob:; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
function json(o,status=200){return Response.json(o,{status,headers:hdr})}
function bytes(base64){return Uint8Array.from(atob(base64),c=>c.charCodeAt(0))}
async function auth(req){const match=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('authorization')||'');if(!match)return false;const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(match[1])),hash=Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');let diff=0;for(let i=0;i<64;i++)diff|=hash.charCodeAt(i)^ACCESS_HASH.charCodeAt(i);return diff===0}
function point(x){return Number.isInteger(+x)&&+x>=0&&+x<=199?+x:0}
function extract(m){
 let sets;try{sets=JSON.parse(m.sets)}catch{return null}
 if(!Array.isArray(sets)||!sets.length)return null;
 const n=+m.bestOf===3?3:5,targetN=+m.deciding===25&&n===3?25:15;let wins=[0,0];
 for(let i=0;i<n;i++){const s=sets[i];if(!Array.isArray(s)||s.length<2||s.some(x=>x===''||x==null))continue;const a=point(s[0]),b=point(s[1]),hi=Math.max(a,b),lo=Math.min(a,b),target=i===n-1?targetN:25;if(hi>=target&&hi-lo>=2&&(hi===target||hi-lo===2))wins[a>b?0:1]++;if(wins.some(x=>x>=(n+1)/2))break;}
 const i=Math.max(0,Math.min(n-1,Number.isInteger(+m.activeSet)?+m.activeSet:0)),s=sets[i]||[0,0];
 return {id:String(m.id).slice(0,100),date:String(m.date).slice(0,10),rival:String(m.rival||'Rival').slice(0,100),category:String(m.category||'').slice(0,40),status:String(m.status||'').slice(0,20),home:point(s[0]),away:point(s[1]),setsHome:wins[0],setsAway:wins[1],set:i+1};
}
async function score(env){
 const d=new Date(),date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}),start=date.format(new Date(+d-2*86400000)),end=date.format(new Date(+d+4*86400000));
 const result=await env.DB.prepare("SELECT json_extract(m.value,'$.id') id,json_extract(m.value,'$.date') date,json_extract(m.value,'$.rival') rival,json_extract(m.value,'$.category') category,json_extract(m.value,'$.status') status,json_extract(m.value,'$.sets') sets,json_extract(m.value,'$.bestOf') bestOf,json_extract(m.value,'$.decidingSetPoints') deciding,json_extract(m.value,'$.activeSet') activeSet FROM club_state c, json_each(c.payload,'$.matches') m WHERE owner_id='standalone-owner' AND json_extract(m.value,'$.date') BETWEEN ?1 AND ?2 AND length(json_extract(m.value,'$.rival'))>0 ORDER BY date DESC LIMIT 50").bind(start,end).all();
 return json({matches:(result.results||[]).map(extract).filter(Boolean)});
}
async function boundedBody(req,limit){const len=Number(req.headers.get('Content-Length')||0);if(len>limit)throw Error('large');const reader=req.body?.getReader();if(!reader)throw Error('empty');let n=0,parts=[];for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit){await reader.cancel();throw Error('large')}parts.push(value)}if(!n)throw Error('empty');let out=new Uint8Array(n),off=0;for(const p of parts){out.set(p,off);off+=p.byteLength}return out}
async function ingest(req,url){
 if(req.method!=='POST'||req.headers.get('Origin')!==url.origin)return json({error:'Método no permitido'},403);
 const name=url.pathname.slice('/api/ingest/'.length),key=req.headers.get('X-YouTube-Key')||'',isTs=/^m[a-f0-9]{32}-[0-9]{1,6}\.ts$/.test(name),isPlaylist=/^m[a-f0-9]{32}\.m3u8$/.test(name);
 if(!/^[a-zA-Z0-9_-]{8,160}$/.test(key)||!(isTs||isPlaylist))return json({error:'Credenciales o nombre no válidos'},400);
 let body;try{body=await boundedBody(req,isTs?3000000:18000)}catch{return json({error:'Archivo inválido'},413)}
 if(isTs&&body[0]!==0x47)return json({error:'Segmento no válido'},400);
 if(isPlaylist){const text=new TextDecoder().decode(body);if(!text.startsWith('#EXTM3U')||text.split(/\r?\n/).some(line=>line&&!line.startsWith('#')&&!/^m[a-f0-9]{32}-[0-9]{1,6}\.ts$/.test(line)))return json({error:'Lista no válida'},400);}
 try{const response=await fetch('https://a.upload.youtube.com/http_upload_hls?cid='+encodeURIComponent(key)+'&copy=0&file='+name,{method:'POST',headers:{'Content-Type':isTs?'video/mp2t':'application/vnd.apple.mpegurl','User-Agent':'CV Son Ferrer / Emision web / 0.1'},body,redirect:'error',signal:AbortSignal.timeout(9000)});await response.body?.cancel();return json({accepted:response.ok},response.ok?200:response.status>=400&&response.status<=599?response.status:502)}catch{return json({error:'No se pudo contactar con YouTube'},502)}
}
export default {async fetch(req,env){const url=new URL(req.url);try{
 if(url.pathname.startsWith('/api/')){if(!await auth(req))return json({error:'Acceso privado necesario'},401);if(url.pathname==='/api/score'&&req.method==='GET')return await score(env);if(url.pathname.startsWith('/api/ingest/'))return await ingest(req,url);return json({error:'No encontrado'},404)}
 if(req.method!=='GET'&&req.method!=='HEAD')return json({error:'Método no permitido'},405);
 if(url.pathname==='/'){return new Response(PAGE,{headers:{...hdr,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':csp,'Cross-Origin-Opener-Policy':'same-origin-allow-popups','Referrer-Policy':'strict-origin-when-cross-origin'}})}
 if(url.pathname==='/emision.js'){return new Response(bytes(CLIENT_GZIP),{encodeBody:'manual',headers:{...hdr,'Content-Type':'text/javascript; charset=utf-8','Content-Encoding':'gzip'}})}
 if(url.pathname==='/licencias')return new Response(LICENSES,{headers:{...hdr,'Content-Type':'text/plain; charset=utf-8'}});
 return new Response('No encontrado',{status:404,headers:hdr})
 }catch{return json({error:'Servicio temporalmente no disponible'},503)}}};
