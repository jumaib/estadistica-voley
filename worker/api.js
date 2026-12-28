// The Sites dispatcher authenticates visitors and strips untrusted identity
// headers. Rows are scoped to the verified visitor, with same-origin writes.
const MAX_BYTES=1500000;
function json(value,status=200){return Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}
async function boundedJSON(request){const reader=request.body?.getReader();if(!reader)throw Error('empty');let size=0;const parts=[];for(;;){const{done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error('large')}parts.push(value)}const body=new Uint8Array(size);let offset=0;for(const part of parts){body.set(part,offset);offset+=part.byteLength}return JSON.parse(new TextDecoder().decode(body))}
// Final reports remain immutable unless the authenticated client explicitly
// confirms the specific match ID. Compare normalized records ignoring view-only activeSet.
function stableFinishedValue(v){if(Array.isArray(v))return v.map(stableFinishedValue);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,stableFinishedValue(v[k])]));return v;}
function finishedFingerprint(m){if(!m)return '';const normalized=normalizeMatches([m])[0],{activeSet,...data}=normalized;return JSON.stringify(stableFinishedValue(data));}
async function stateAPI(request,env){
 const user=request.headers.get('oai-authenticated-user-id');if(!user)return json({error:'Inicia sesión para acceder a tus estadísticas'},401);
 if(!env.DB)return json({error:'La base de datos no está disponible'},503);
 if(!['GET','PUT'].includes(request.method))return json({error:'Método no permitido'},405);
 if(request.method==='GET'){
  const row=await env.DB.prepare('SELECT revision, payload FROM club_state WHERE owner_id = ?1').bind(user).first();
  return json(row?{revision:row.revision,data:JSON.parse(row.payload)}:{revision:0,data:{matches:[],teams:[]}});
 }
 const origin=request.headers.get('Origin');
 if(origin!==new URL(request.url).origin||request.headers.get('X-SonFerrer-Request')!=='1'||!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Solicitud no permitida'},403);
 let input;try{input=await boundedJSON(request)}catch(e){return json({error:e.message==='large'?'Demasiados datos. Descarga una copia y divide los partidos.':'Contenido no válido'},e.message==='large'?413:400)}
 if(!Number.isSafeInteger(input?.revision)||input.revision<0||!validSnapshot(input.data))return json({error:'Estadísticas no válidas'},400);
 const approved=input.finishedEdits===undefined?[]:input.finishedEdits;
 if(!Array.isArray(approved)||approved.length>1000||approved.some(id=>typeof id!=='string'||id.length>100))return json({error:'Autorización de edición no válida'},400);
 const previous=await env.DB.prepare('SELECT revision, payload FROM club_state WHERE owner_id = ?1').bind(user).first();
 if(previous&&previous.revision!==input.revision)return json({error:'Hay una versión más reciente en otro dispositivo'},409);
 if(previous){const old=JSON.parse(previous.payload);const incoming=new Map(input.data.matches.map(m=>[m.id,m]));const blocked=old.matches.filter(m=>m.status==='Finalizado'&&!approved.includes(m.id)&&finishedFingerprint(m)!==finishedFingerprint(incoming.get(m.id)));if(blocked.length)return json({error:'Hay informes finalizados protegidos. Autoriza la edición antes de modificarlos o conserva tu copia local.',lockedIds:blocked.map(m=>m.id)},423);}
 const payload=JSON.stringify(input.data);
 // A single conditional statement makes retries and concurrent devices safe.
 const row=await env.DB.prepare('INSERT INTO club_state (owner_id, revision, payload) SELECT ?1, 1, ?2 WHERE ?3 = 0 OR EXISTS (SELECT 1 FROM club_state WHERE owner_id = ?1) ON CONFLICT(owner_id) DO UPDATE SET payload = excluded.payload, revision = club_state.revision + 1 WHERE club_state.revision = ?3 RETURNING revision').bind(user,payload,input.revision).first();
 if(!row)return json({error:'Hay una versión más reciente en otro dispositivo'},409);
 return json({revision:row.revision,data:input.data});
}
// Read only the public calendar fields; never pass user data or auth headers to the trip app.
async function copaFixturesAPI(request){
 if(request.method!=='GET')return json({error:'Método no permitido'},405);
 try{
  const res=await fetch('https://son-ferrer-copa-almeria-2026.jumaib.workers.dev/api/partidos',{headers:{Accept:'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!res.ok)return json({error:'Calendario temporalmente no disponible'},503);
  const items=await res.json();
  if(!Array.isArray(items)||items.length<3||items.length>20)throw Error('invalid calendar');
  const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
  if(items.some(m=>!m||!Number.isInteger(m.dia)||m.dia<27||m.dia>30||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(m.hora)||!label(m.rival)||!label(m.pabellon)||!label(m.fase)||!/^\d{1,2}$/.test(String(m.pista))))throw Error('invalid fixture');
  return json(items.map(m=>({dia:m.dia,hora:m.hora,rival:m.rival,pabellon:m.pabellon,pista:m.pista,fase:m.fase})));
 }catch{return json({error:'Calendario temporalmente no disponible'},503)}
}
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  try{
   if(path==='/api/state')return await stateAPI(request,env);
   if(path==='/api/copa-fixtures'){if(!request.headers.get('oai-authenticated-user-id'))return json({error:'Inicia sesión'},401);return await copaFixturesAPI(request)}
   if(!['GET','HEAD'].includes(request.method))return new Response('Método no permitido',{status:405});
   const asset=ASSETS[path==='/'?'/index.html':path];if(!asset)return new Response('No encontrado',{status:404});
   return new Response(request.method==='HEAD'?null:asset.content,{headers:{'Content-Type':asset.type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://son-ferrer-copa-almeria-2026.jumaib.workers.dev; object-src 'none'; base-uri 'self'; form-action 'self'"}});
  }catch(error){console.error(JSON.stringify({event:'request_failed',path,message:error.message}));return json({error:'No se pudo guardar. Tus cambios siguen en este dispositivo; reintenta la sincronización.'},500)}
 }
};
