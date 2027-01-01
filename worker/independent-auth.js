// Independent authentication for the direct Cloudflare deployment.
const SESSION_COOKIE='__Host-sonferrer-session';
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
async function digest(text){return hex(await crypto.subtle.digest('SHA-256',encoder.encode(text)))}
async function derivePassword(password,salt){const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:100000,hash:'SHA-256'},key,256))}
function equalHash(a,b){const aa=encoder.encode(a),bb=encoder.encode(b);if(aa.length!==bb.length)return false;if(crypto.subtle.timingSafeEqual)return crypto.subtle.timingSafeEqual(aa,bb);let diff=0;for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];return diff===0}
async function sessionOwner(request,env){const cookie=(request.headers.get('Cookie')||'').split(';').map(p=>p.trim()).find(p=>p.startsWith(SESSION_COOKIE+'='));if(!cookie)return null;const token=cookie.slice(SESSION_COOKIE.length+1);if(!/^[a-f0-9]{64}$/.test(token))return null;const row=await env.DB.prepare('SELECT s.user_id FROM app_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2').bind(await digest(token),Date.now()).first();return row?.user_id||null}
async function newSession(env){const token=hex(crypto.getRandomValues(new Uint8Array(32))),age=14*24*3600;await env.DB.batch([env.DB.prepare('DELETE FROM app_sessions WHERE expires_at<?1').bind(Date.now()),env.DB.prepare('INSERT INTO app_sessions (token_hash,user_id,expires_at) VALUES (?1,?2,?3)').bind(await digest(token),'owner',Date.now()+age*1000)]);return SESSION_COOKIE+'='+token+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age='+age}
function authJSON(data,status=200,cookie){const response=json(data,status);if(cookie)response.headers.set('Set-Cookie',cookie);return response}
// Private, expiring device activation invitations. The bare URL remains authenticated.
const DEVICE_ACTIVATION_HTML="<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><meta name=\"referrer\" content=\"no-referrer\"><title>Activar Estadísticas Son Ferrer</title><style>body{font-family:system-ui,sans-serif;background:#eef3f8;color:#142d49;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px;box-sizing:border-box}main{max-width:420px;width:100%;padding:24px;box-sizing:border-box;background:white;border-radius:16px;border-top:6px solid #e6ba2b;box-shadow:0 6px 20px #142d4920}button,a{font:inherit}button{background:#145694;color:white;border:0;padding:15px 20px;border-radius:9px;font-weight:700;width:100%}button:disabled{opacity:.5}a{color:#145694}</style><main><h1>🏐 Activar acceso</h1><p>Guarda el acceso de Estadísticas en este navegador. Después utiliza siempre el enlace habitual. No hace falta introducir usuario ni contraseña.</p><button id=\"activate-device\" type=\"button\" disabled>Activar acceso</button><p id=\"device-feedback\" role=\"status\">Comprobando enlace…</p><p><a href=\"/\">Volver a Estadísticas</a></p></main><script src=\"/activar.js\" defer></script></html>";
const DEVICE_ACTIVATION_JS="(()=>{'use strict';const button=document.getElementById('activate-device'),message=document.getElementById('device-feedback');const token=new URLSearchParams(location.hash.slice(1)).get('acceso')||'';history.replaceState(null,'','/activar');if(!/^[a-f0-9]{64}$/.test(token)){message.textContent='Abre de nuevo el enlace privado de activación que recibiste.';return;}button.disabled=false;message.textContent='Pulsa el botón para autorizar este dispositivo.';button.addEventListener('click',async()=>{button.disabled=true;message.textContent='Activando acceso…';try{const r=await fetch('/auth/activate',{method:'POST',headers:{'Content-Type':'application/json','X-SonFerrer-Request':'1'},credentials:'same-origin',body:JSON.stringify({token})});const data=await r.json();if(!r.ok||!data.ok){message.textContent=data.error||'No se pudo activar el acceso.';button.disabled=false;return;}message.textContent='Acceso activado. Abriendo Estadísticas…';location.replace('/');}catch{message.textContent='No hay conexión. Vuelve a intentarlo.';button.disabled=false;}});})();";
function deviceActivationPage(path){return new Response(path==='/activar.js'?DEVICE_ACTIVATION_JS:DEVICE_ACTIVATION_HTML,{headers:{'Content-Type':path==='/activar.js'?'application/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}})}
async function activateDevice(request,env){
 let input;try{input=await boundedJSON(request)}catch{return authJSON({error:'Datos no válidos'},400)}
 if(typeof input?.token!=='string'||!/^[a-f0-9]{64}$/.test(input.token))return authJSON({error:'Enlace de activación no válido.'},403);
 const now=Date.now(),rateKey=await digest('device-activate:'+(request.headers.get('CF-Connecting-IP')||'unknown')+':'+Math.floor(now/900000));
 const attempts=await env.DB.prepare('INSERT INTO auth_attempts (bucket,attempts) VALUES (?1,1) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(rateKey).first();
 if(attempts.attempts>25)return authJSON({error:'Demasiados intentos. Espera 15 minutos.'},429);
 const invite=await digest(input.token),token=hex(crypto.getRandomValues(new Uint8Array(32))),hash=await digest(token),age=180*24*3600,expires=now+age*1000;
 const results=await env.DB.batch([
  env.DB.prepare("INSERT INTO app_sessions (token_hash,user_id,expires_at) SELECT ?1,'owner',?2 WHERE EXISTS (SELECT 1 FROM app_users WHERE id='owner') AND EXISTS (SELECT 1 FROM app_device_invites WHERE token_hash=?3 AND expires_at>?4 AND remaining>0)").bind(hash,expires,invite,now),
  env.DB.prepare("INSERT INTO app_device_sessions (token_hash,invite_hash,label,created_at,expires_at) SELECT ?1,token_hash,label,?2,?3 FROM app_device_invites WHERE token_hash=?4 AND EXISTS (SELECT 1 FROM app_sessions WHERE token_hash=?1)").bind(hash,now,expires,invite),
  env.DB.prepare("UPDATE app_device_invites SET remaining=remaining-1 WHERE token_hash=?1 AND remaining>0 AND EXISTS (SELECT 1 FROM app_device_sessions WHERE token_hash=?2 AND invite_hash=?1)").bind(invite,hash)
 ]);
 if(results[0].meta.changes!==1||results[1].meta.changes!==1||results[2].meta.changes!==1)return authJSON({error:'Este enlace ha caducado o ya no tiene activaciones disponibles. Pide uno nuevo.'},403);
 return authJSON({ok:true},200,SESSION_COOKIE+'='+token+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age='+age);
}
async function authAPI(request,env,path){
 if(request.method!=='POST')return authJSON({error:'Método no permitido'},405);
 if(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('X-SonFerrer-Request')!=='1'||!request.headers.get('Content-Type')?.startsWith('application/json'))return authJSON({error:'Solicitud no permitida'},403);
 if(path==='/auth/activate')return activateDevice(request,env);
 if(path==='/auth/logout'){
  const cookie=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(SESSION_COOKIE+'='));if(cookie)await env.DB.prepare('DELETE FROM app_sessions WHERE token_hash=?1').bind(await digest(cookie.slice(SESSION_COOKIE.length+1))).run();
  return authJSON({ok:true},200,SESSION_COOKIE+'=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0');
 }
 if(!['/auth/login','/auth/setup'].includes(path))return authJSON({error:'No encontrado'},404);
 let input;try{input=await boundedJSON(request)}catch{return authJSON({error:'Datos no válidos'},400)}
 if(typeof input.email!=='string'||typeof input.password!=='string'||input.password.length>200||input.email.length>200)return authJSON({error:'Revisa el correo y la contraseña'},400);
 const rateKey=await digest((request.headers.get('CF-Connecting-IP')||'unknown')+':'+Math.floor(Date.now()/900000));
 const attempts=await env.DB.prepare('INSERT INTO auth_attempts (bucket,attempts) VALUES (?1,1) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(rateKey).first();
 if(attempts.attempts>12)return authJSON({error:'Demasiados intentos. Espera 15 minutos y vuelve a probar.'},429);
 const email=input.email.trim().toLowerCase();
 if(path==='/auth/setup'){
  if(input.password.length===0)return authJSON({error:'Escribe una contraseña'},400);
  if(email!==env.OWNER_EMAIL||typeof input.token!=='string'||!/^[a-f0-9]{64}$/.test(input.token))return authJSON({error:'El enlace de activación no es válido'},403);
  const tokenHash=await digest(input.token),valid=await env.DB.prepare('SELECT id FROM app_bootstrap WHERE id=1 AND token_hash=?1 AND expires_at>?2 AND used=0').bind(tokenHash,Date.now()).first();
  if(!valid)return authJSON({error:'El enlace ha caducado o ya se ha utilizado. Entra con tu correo y contraseña.'},403);
  const salt=hex(crypto.getRandomValues(new Uint8Array(24))),hash=await derivePassword(input.password,salt);
  const results=await env.DB.batch([
   env.DB.prepare("INSERT OR IGNORE INTO app_users (id,email,salt,password_hash) SELECT 'owner',?1,?2,?3 WHERE EXISTS (SELECT 1 FROM app_bootstrap WHERE id=1 AND token_hash=?4 AND expires_at>?5 AND used=0)").bind(email,salt,hash,tokenHash,Date.now()),
   env.DB.prepare("UPDATE app_bootstrap SET used=1 WHERE id=1 AND EXISTS (SELECT 1 FROM app_users WHERE id='owner')")
  ]);
  if(!results[0].meta.changes)return authJSON({error:'El acceso ya está configurado. Usa tu correo y contraseña.'},409);
  return authJSON({ok:true},200,await newSession(env));
 }
 const owner=await env.DB.prepare("SELECT email,salt,password_hash FROM app_users WHERE id='owner'").first();
 const hash=await derivePassword(input.password,owner?.salt||'000000000000000000000000000000000000000000000000');
 if(!owner||email!==owner.email||!equalHash(hash,owner.password_hash))return authJSON({error:'Correo o contraseña incorrectos'},401);
 return authJSON({ok:true},200,await newSession(env));
}
/* Owner-only OBS control. Public read endpoint requires read capability and never exposes the statistics DB. */
const OBS_OWNER='owner';
const OBS_ASSET_OWNER='standalone-owner';
const OBS_TABLE='obs_overlay_state';
const OBS_TOKEN=/^[a-f0-9]{64}$/;
function obsJSON(data,status=200){const r=json(data,status);r.headers.set('Referrer-Policy','no-referrer');r.headers.set('Cache-Control','private, no-store');return r;}
function obsValidData(d){
 const label=v=>typeof v==='string'&&v.length>0&&v.length<=120&&v===v.trim();
 const pair=(a,max)=>Array.isArray(a)&&a.length===2&&a.every(v=>Number.isSafeInteger(v)&&v>=0&&v<=max);
 const player=p=>p&&Object.keys(p).every(k=>k==='number'||k==='name'||k==='avatar'||k==='pose')&&(p.pose===undefined||p.pose===1||p.pose===2)&&(p.avatar===undefined||typeof p.avatar==='string'&&/^(?:inf-)?(?:[0-9]{2}|coach)$/.test(p.avatar)&&((d?.team==='infantil')===p.avatar.startsWith('inf-')))&&typeof p.number==='string'&&/^\d{0,3}$/.test(p.number)&&typeof p.name==='string'&&p.name.length<=60&&(p.number||p.name);
 const list=(a,max)=>Array.isArray(a)&&a.length<=max&&a.every(player);
 if(!d||!Object.keys(d).every(k=>['size','volume','home','away','points','sets','set','finished','event','highlight','team'].includes(k))||(d.team!==undefined&&!['cadete','infantil'].includes(d.team))||(d.size!==undefined&&(!Number.isInteger(d.size)||d.size<60||d.size>120))||(d.volume!==undefined&&(!Number.isInteger(d.volume)||d.volume<0||d.volume>100))||!label(d.home)||!label(d.away)||!pair(d.points,199)||!pair(d.sets,5)||!Number.isInteger(d.set)||d.set<1||d.set>5||typeof d.finished!=='boolean')return false;
 if(d.highlight!==undefined&&d.highlight!==null){const h=d.highlight;if(!h||!Object.keys(h).every(k=>['id','kind','at','player','variant'].includes(k))||(h.variant!==undefined&&(!['ace','kill','block'].includes(h.kind)||!({ace:['rocket','target','tornado'],kill:['hulk','meteor','gold'],block:['wall','shield','shutter']}[h.kind]).includes(h.variant)))||typeof h.id!=='string'||h.id.length!==36||!['ace','kill','block'].includes(h.kind)||!Number.isSafeInteger(h.at)||Math.abs(Date.now()-h.at)>600000||(h.player!==null&&!player(h.player)))return false;}
 if(d.event===null)return true;
 const e=d.event;if(!e||!Object.keys(e).every(k=>['id','kind','at','players','out','in'].includes(k))||typeof e.id!=='string'||e.id.length!==36||!Number.isSafeInteger(e.at)||Math.abs(Date.now()-e.at)>600000)return false;
 return ['presentation','victory'].includes(e.kind)?list(e.players,e.kind==='victory'?30:100)&&e.players.length>0&&list(e.out,0)&&list(e.in,0):['substitution','libero'].includes(e.kind)&&list(e.players,0)&&list(e.out,6)&&list(e.in,6)&&e.out.length>0&&e.out.length===e.in.length;
}
async function obsRoster(env){
 try{const row=await env.DB.prepare('SELECT payload FROM obs_avatar_roster WHERE owner_id=?1').bind(OBS_ASSET_OWNER).first();return row?JSON.parse(row.payload):[];}catch{return [];}
}
async function obsReadAvatars(request,env){
 if(request.method!=='GET')return obsJSON({error:'Método no permitido'},405);
 const token=(request.headers.get('Authorization')||'').replace(/^Bearer /,'');
 if(!OBS_TOKEN.test(token))return obsJSON({error:'Enlace OBS no válido'},401);
 const authorized=await env.DB.prepare('SELECT 1 AS allowed FROM obs_overlay_state WHERE owner_id=?1 AND token=?2').bind(OBS_OWNER,token).first();
 if(!authorized)return obsJSON({error:'Enlace OBS no válido'},401);
 const team=new URL(request.url).searchParams.get('team')||'cadete';
 if(!['cadete','infantil'].includes(team))return obsJSON({error:'Equipo no válido'},400);
 const sql=team==='infantil'?"SELECT asset_id,pose,data FROM obs_avatar_assets WHERE owner_id=?1 AND (asset_id LIKE 'inf-%' OR asset_id LIKE 'voice-inf-%' OR asset_id='voice-victory') ORDER BY asset_id,pose LIMIT 200":"SELECT asset_id,pose,data FROM obs_avatar_assets WHERE owner_id=?1 AND asset_id NOT LIKE 'inf-%' AND asset_id NOT LIKE 'voice-inf-%' ORDER BY asset_id,pose LIMIT 200";
 const {results}=await env.DB.prepare(sql).bind(OBS_ASSET_OWNER).all();
 return obsJSON({assets:results||[]});
}
async function obsGetConfig(env){
 const candidate=hex(crypto.getRandomValues(new Uint8Array(32)));
 await env.DB.prepare('INSERT OR IGNORE INTO obs_overlay_state (owner_id,token,controller,payload,updated_at) VALUES (?1,?2,\'\',NULL,0)').bind(OBS_OWNER,candidate).run();
 return await env.DB.prepare('SELECT token FROM obs_overlay_state WHERE owner_id=?1').bind(OBS_OWNER).first();
}
async function obsControl(request,env,path,user){
 if(user!=='owner')return obsJSON({error:'No autorizado'},403);
 if(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('X-SonFerrer-Request')!=='1'||!request.headers.get('Content-Type')?.startsWith('application/json'))return obsJSON({error:'Solicitud no permitida'},403);
 if(path==='/api/obs/config'&&request.method==='POST'){const row=await obsGetConfig(env);return obsJSON({token:row.token,roster:await obsRoster(env)});}
 let input;try{input=await boundedJSON(request);}catch{return obsJSON({error:'Datos no válidos'},400);}
 if(!input||typeof input!=='object')return obsJSON({error:'Datos no válidos'},400);
 if(path==='/api/obs/activate'&&request.method==='POST'){
  if(!obsValidData(input.data))return obsJSON({error:'Marcador no válido'},400);
  const row=await obsGetConfig(env),controller=crypto.randomUUID();
  await env.DB.prepare('UPDATE obs_overlay_state SET controller=?1,payload=?2,updated_at=?3 WHERE owner_id=?4').bind(controller,JSON.stringify(input.data),Date.now(),OBS_OWNER).run();
  return obsJSON({token:row.token,controller,roster:await obsRoster(env)});
 }
 if(path==='/api/obs/state'&&request.method==='PUT'){
  if(typeof input.controller!=='string'||input.controller.length!==36||!obsValidData(input.data))return obsJSON({error:'Datos no válidos'},400);
  const r=await env.DB.prepare('UPDATE obs_overlay_state SET payload=?1,updated_at=?2 WHERE owner_id=?3 AND controller=?4').bind(JSON.stringify(input.data),Date.now(),OBS_OWNER,input.controller).run();
  return r.meta.changes?obsJSON({ok:true}):obsJSON({error:'Otro dispositivo controla OBS'},409);
 }
 if(path==='/api/obs/stop'&&request.method==='POST'){
  if(typeof input.controller!=='string'||input.controller.length!==36)return obsJSON({error:'Datos no válidos'},400);
  const r=await env.DB.prepare("UPDATE obs_overlay_state SET controller='',payload=NULL,updated_at=?1 WHERE owner_id=?2 AND controller=?3").bind(Date.now(),OBS_OWNER,input.controller).run();
  return r.meta.changes?obsJSON({ok:true}):obsJSON({error:'Otro dispositivo controla OBS'},409);
 }
 return obsJSON({error:'No encontrado'},404);
}

const REMOTE_SCENE='voley son ferrer';
const remoteSceneOK=v=>typeof v==='string'&&v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()===REMOTE_SCENE;
const remoteAgentHeaders={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Vary':'Origin'};
const remoteAgentJSON=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:remoteAgentHeaders});
async function remoteAgent(request,env){
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:remoteAgentHeaders});
 if(request.method!=='POST')return remoteAgentJSON({error:'Método no permitido'},405);
 const token=(request.headers.get('Authorization')||'').replace(/^Bearer /,'');
 if(!/^[a-f0-9]{64}$/.test(token))return remoteAgentJSON({error:'No autorizado'},401);
 const hash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
 const row=await env.DB.prepare("SELECT owner_id FROM obs_remote_bridge WHERE owner_id='owner' AND token_hash=?").bind(hash).first();
 if(!row)return remoteAgentJSON({error:'No autorizado'},401);
 let data;try{data=await boundedJSON(request);}catch{return remoteAgentJSON({error:'Datos no válidos'},400);}
 if(!data||typeof data.ready!=='boolean'||typeof data.streaming!=='boolean'||typeof data.scene!=='string'||data.scene.length>100)return remoteAgentJSON({error:'Datos no válidos'},400);
 const now=Date.now(),ready=data.ready&&remoteSceneOK(data.scene),streaming=data.streaming?1:0;
 const scene=remoteSceneOK(data.scene)?data.scene:'Otra escena';
 await env.DB.prepare("UPDATE obs_remote_bridge SET seen=?, ready=?, streaming=?, scene=? WHERE owner_id='owner'").bind(now,ready?1:0,streaming,scene).run();
 if(typeof data.ack==='string'&&/^[a-f0-9-]{36}$/.test(data.ack)&&['sent','already','refused','error'].includes(data.result)){
  await env.DB.prepare("UPDATE obs_remote_bridge SET result=? WHERE owner_id='owner' AND command_id=? AND claimed=1 AND result='pending'").bind(data.result,data.ack).run();
 }
 if(!ready)return remoteAgentJSON({command:null});
 const cmd=await env.DB.prepare("UPDATE obs_remote_bridge SET claimed=1 WHERE owner_id='owner' AND claimed=0 AND action IN ('start','stop') AND queued>? AND queued<=? AND ready=1 AND ((action='start' AND streaming=0) OR (action='stop' AND streaming=1)) RETURNING command_id, action, queued").bind(now-15000,now).first();
 return remoteAgentJSON({command:cmd?{id:cmd.command_id,action:cmd.action,at:cmd.queued}:null});
}
async function remoteOwner(request,env,path,user){
 if(user!=='owner'||request.method!=='POST'||request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('X-SonFerrer-Request')!=='1'||!request.headers.get('Content-Type')?.startsWith('application/json'))return obsJSON({error:'No autorizado'},403);
 const row=await env.DB.prepare("SELECT camera_url,seen,ready,streaming,scene,command_id,action,queued,claimed,result FROM obs_remote_bridge WHERE owner_id='owner'").first();
 if(!row)return obsJSON({error:'Control no configurado'},404);
 const now=Date.now(),online=now-row.seen<15000;
 if(path==='/api/obs/remote/status')return obsJSON({camera:row.camera_url,online,ready:online&&!!row.ready,streaming:online?!!row.streaming:null,scene:row.scene,pending:!!row.command_id&&row.result==='pending'&&now-row.queued<20000,result:row.result,action:row.action});
 if(path==='/api/obs/remote/command'){
  let data;try{data=await boundedJSON(request);}catch{return obsJSON({error:'Solicitud no válida'},400);}
  if(!data||data.confirm!==true||!['start','stop'].includes(data.action))return obsJSON({error:'Confirma la orden'},400);
  const expecting=data.action==='start'?0:1,id=crypto.randomUUID();
  const r=await env.DB.prepare("UPDATE obs_remote_bridge SET command_id=?,action=?,queued=?,claimed=0,result='pending' WHERE owner_id='owner' AND seen>? AND ready=1 AND streaming=? AND (command_id IS NULL OR result!='pending' OR queued<?)").bind(id,data.action,now,now-15000,expecting,now-20000).run();
  if(!r.meta.changes)return obsJSON({error:'OBS no está listo, ya está en ese estado o hay una orden pendiente'},409);
  return obsJSON({ok:true,id});
 }
 return obsJSON({error:'No encontrado'},404);
}

async function obsRead(request,env){
 if(request.method!=='GET')return obsJSON({error:'Método no permitido'},405);
 const token=(request.headers.get('Authorization')||'').replace(/^Bearer /,'');
 if(!OBS_TOKEN.test(token))return obsJSON({error:'Enlace OBS no válido'},401);
 const row=await env.DB.prepare('SELECT payload,updated_at FROM obs_overlay_state WHERE owner_id=?1 AND token=?2').bind(OBS_OWNER,token).first();
 if(!row)return obsJSON({error:'Enlace OBS no válido'},401);
 return obsJSON({data:row.payload?JSON.parse(row.payload):null,updatedAt:row.updated_at});
}

export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  try{
   if(path==='/activar'||path==='/activar.js'){if(!['GET','HEAD'].includes(request.method))return authJSON({error:'Método no permitido'},405);return deviceActivationPage(path);}
   if(path.startsWith('/auth/'))return await authAPI(request,env,path);
   if(path==='/obs/remote-agent')return await remoteAgent(request,env);
   if(path==='/obs/state')return await obsRead(request,env);
   if(path==='/obs/avatars')return await obsReadAvatars(request,env);
   if(path==='/obs'){if(!['GET','HEAD'].includes(request.method))return obsJSON({error:'Método no permitido'},405);const response=await appWorker.fetch(new Request(new URL('/obs-overlay.html',request.url),request),env);const policy=response.headers.get('Content-Security-Policy');if(policy&&!policy.includes('media-src'))response.headers.set('Content-Security-Policy',policy+"; media-src 'self' blob:");return response;}
   if(path==='/'||path==='/index.html'||path.startsWith('/api/')){
    const user=await sessionOwner(request,env);
    if(!user){if(path.startsWith('/api/'))return json({error:'Tu sesión ha caducado. Inicia sesión con tu correo y contraseña.'},401);return new Response(LOGIN_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'",'Referrer-Policy':'no-referrer'}})}
    if(path==='/api/obs/preview'){if(request.method!=='GET'||user!=='owner')return obsJSON({error:'No autorizado'},403);const row=await env.DB.prepare('SELECT token FROM obs_overlay_state WHERE owner_id=?1').bind(OBS_OWNER).first();if(!row)return new Response('Todavía no hay marcador OBS configurado. Abre un partido en estadísticas y pulsa «Usar partido abierto» o «Copiar enlace OBS».',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});return new Response(null,{status:303,headers:{Location:'/obs?monitor=1#token='+row.token,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});}
    if(path.startsWith('/api/obs/remote/'))return await remoteOwner(request,env,path,user);
    if(path.startsWith('/api/obs/'))return await obsControl(request,env,path,user);
    if(path==='/api/emision-youtube')return json({error:'La emisión directa está desactivada. Usa OBS.'},410);
    const headers=new Headers(request.headers);headers.set('oai-authenticated-user-id','standalone-owner');headers.delete('oai-authenticated-user-email');
    const response=await appWorker.fetch(new Request(request,{headers}),env);
    if(path==='/'||path==='/index.html'){const policy=response.headers.get('Content-Security-Policy');if(policy&&!policy.includes('frame-src'))response.headers.set('Content-Security-Policy',policy+"; frame-src 'self' https://www.youtube-nocookie.com");}
    return response;
   }
   return await appWorker.fetch(request,env);
  }catch(error){console.error(JSON.stringify({event:'auth_request_failed',path,message:error.message}));return json({error:'No se pudo completar la solicitud. Vuelve a intentarlo.'},500)}
 }
};

