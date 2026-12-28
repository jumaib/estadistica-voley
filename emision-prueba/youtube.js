// Browser-only official Google OAuth access. The OAuth client ID is public;
// the access token, stream key and event binding are never stored in localStorage.
export function setupYouTube({onPrepared,onClear,onStop,isSending,localReady}){
 const $=id=>document.getElementById(id);
 const scopeRead='https://www.googleapis.com/auth/youtube.readonly',scopeWrite='https://www.googleapis.com/auth/youtube.force-ssl';
 const target='@voleysonfe';
 const markerDescription='Emisión con marcador del CV Son Ferrer · Creada desde Estadísticas Son Ferrer.';
 const clientPattern=/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/;
 const apiRoot='https://youtube.googleapis.com/youtube/v3/';
 let clientId='',gisReady=false,gisLoading=false,token='',expiry=0,scopes='',channelId='',events=[],prepared=null,pendingNew=null,busy=false,polling=false,pendingFinish=false,publishConfirmUntil=0,finishConfirmUntil=0,publishFailure='';
 const status=s=>$('ytStatus').textContent=s;
 const detail=s=>$('ytEventDetails').textContent=s;
 const failure=s=>{publishFailure=s;$('ytPublishError').textContent=s;$('ytPublishError').hidden=!s;};
 const selected=()=>events.find(b=>b.id===$('ytEvent').value)||null;
 function validToken(){return token&&Date.now()<expiry-30000;}
 function isUpcoming(b){return b&&['created','ready'].includes(b.status?.lifeCycleStatus)&&!b.snippet?.actualStartTime;}
 function compatibleUpcoming(b){return isUpcoming(b)&&b.snippet?.description===markerDescription&&b.contentDetails?.monitorStream?.enableMonitorStream!==true&&b.contentDetails?.enableAutoStart!==true;}
 function canRecover(b){return b&&(['live','testing','liveStarting','testStarting'].includes(b.status?.lifeCycleStatus)||(['created','ready'].includes(b.status?.lifeCycleStatus)&&!!b.snippet?.actualStartTime));}
 function rememberEvent(id){try{sessionStorage.setItem('sonferrer-current-event',id||'')}catch{}}
 function recalledEvent(){try{return sessionStorage.getItem('sonferrer-current-event')||''}catch{return ''}}
 function watchURL(b){return b&&/^[A-Za-z0-9_-]{11}$/.test(b.id)?'https://www.youtube.com/watch?v='+b.id:''}

 function busyUI(v){busy=v;controls();}
 function controls(){
  const b=selected(),connected=validToken()&&channelId;
  $('ytConnect').disabled=!gisReady||busy||isSending()||!!connected;
  $('ytConnect').textContent=pendingFinish?'Reconectar y finalizar':prepared&&!connected?'Reconectar control de YouTube':connected?'✓ Canal conectado':'Conectar canal de YouTube';
  const mins=Math.max(0,Math.ceil((expiry-Date.now()-30000)/60000));
  $('ytAuthStatus').textContent=pendingFinish?'El envío local está detenido. Reconecta para finalizar solamente el directo seleccionado.':connected?(mins<=5?'El permiso caduca en '+mins+' min. El vídeo seguirá.':''):prepared&&isSending()?'El permiso de control ha caducado. El vídeo continúa. No recargues ni salgas de esta página. Al terminar, pulsa Finalizar y reconecta.':prepared?'Reconecta el control sin volver a crear el directo.':'';

  $('ytNewPanel').hidden=!connected||!!prepared;$('ytLinks').hidden=!prepared;$('ytControlRow').hidden=!!isSending()||!prepared||!prepared.live;$('ytPublish').hidden=true;$('ytReload').disabled=!connected||busy||isSending()||!!prepared||!!pendingNew;
  $('ytCleanup').disabled=!connected||busy||isSending();
  $('ytEvent').disabled=!connected||busy||isSending()||!!prepared||!!pendingNew;$('ytExistingPanel').hidden=!connected||!!prepared||!events.some(b=>compatibleUpcoming(b)||canRecover(b));$('ytUseCompatible').hidden=!compatibleUpcoming(b);$('ytUseCompatible').disabled=!connected||busy||isSending()||!!prepared||!!pendingNew||!compatibleUpcoming(b);
  $('ytWatch').disabled=!watchURL(b)||isSending();
  $('ytCopy').disabled=!watchURL(b);
  $('ytRecover').hidden=!canRecover(b)||!!prepared;
  $('ytRecover').disabled=!connected||busy||isSending()||!!prepared||!canRecover(b);$('ytRecoverTop').hidden=$('ytRecover').hidden;$('ytRecoverTop').disabled=$('ytRecover').disabled;

  $('ytRetry').hidden=!pendingNew||!!prepared;$('ytRetry').disabled=!connected||busy||isSending()||!pendingNew||!!prepared;
  const later=!!$('ytSchedule').checked;$('ytDateBox').hidden=!later;$('ytNewDate').required=later;$('ytCreate').textContent=later?'Programar directo':'Preparar directo';$('ytCreate').disabled=!connected||busy||isSending()||!!prepared||!!pendingNew||!$('ytNewTitle').value.trim()||!['yes','no'].includes($('ytNewKids').value)||(later&&!$('ytNewDate').value);
  $('ytRestore').hidden=!prepared||prepared.everSent||prepared.live;$('ytRestore').disabled=!connected||busy||isSending()||!prepared||prepared.everSent||prepared.live;$('ytRestore').textContent='Volver a crear o programar';
  $('ytPublish').disabled=!connected||busy||!prepared||!isSending()||prepared.live||!prepared.active||prepared.transitioning;
  $('ytPublish').textContent=publishConfirmUntil>Date.now()?'Confirmar publicación':'PUBLICAR EN YOUTUBE';
  $('ytFinish').textContent=finishConfirmUntil>Date.now()?'Confirmar finalización':'Finalizar en YouTube';
  $('ytFinish').disabled=busy||!prepared||(!prepared.live&&!(prepared.everSent&&!connected))||pendingFinish;
  $('ytSave').disabled=busy||isSending();
 }
 function apiError(e){return String(e?.message||e||'Error de conexión').slice(0,200)}
 async function api(resource,params={},options={}){
  if(!validToken())throw Error('Sesión de YouTube caducada. Vuelve a conectar el canal.');
  const url=new URL(apiRoot+resource);for(const [k,v] of Object.entries(params))if(v!==undefined&&v!==null)url.searchParams.set(k,String(v));
  const result=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,...(options.body?{'Content-Type':'application/json'}:{})},cache:'no-store',signal:AbortSignal.timeout(12000)});
  const data=await result.json().catch(()=>({}));if(!result.ok){if(result.status===401){token='';expiry=0;}const reason=data.error?.errors?.[0]?.reason||data.error?.status||'';throw Error('YouTube '+result.status+(reason?' · '+reason:'')+(result.status===403?' · revisa la autorización de la cuenta del club.':''));}return data;
 }
 async function checkedChannel(){
  const [ours,expected]=await Promise.all([api('channels',{part:'id,snippet',mine:true,maxResults:50}),api('channels',{part:'id,snippet',forHandle:target})]);
  const expectedId=expected.items?.[0]?.id;if(!expectedId)throw Error('No se pudo identificar el canal oficial @voleysonfe.');
  const channel=ours.items?.find(c=>c.id===expectedId);
  if(!channel)throw Error('Has conectado otra cuenta de YouTube. Elige el canal @voleysonfe al autorizar.');
  channelId=channel.id;return channel;
 }
 async function listByStatus(type){
  let items=[],next;do{const page=await api('liveBroadcasts',{part:'id,snippet,status,contentDetails',broadcastStatus:type,broadcastType:'all',maxResults:50,...(next?{pageToken:next}:{})});items.push(...(page.items||[]));next=page.nextPageToken;}while(next&&items.length<500);
  return items.filter(b=>b.snippet?.channelId===channelId);
 }
 function showDetail(){
  const b=selected();if(!b){detail('Elige el directo de YouTube que quieres usar.');controls();return}
  rememberEvent(b.id);
  const dt=new Date(b.snippet?.scheduledStartTime||b.snippet?.actualStartTime||'');
  const date=Number.isFinite(+dt)?dt.toLocaleString('es-ES',{timeZone:'Europe/Madrid'}):'Sin hora';
  const privacy={private:'Privado',unlisted:'Oculto',public:'Público'}[b.status?.privacyStatus]||'Visibilidad no confirmada';
  const state=isUpcoming(b)?'Preparado':b.status?.lifeCycleStatus==='live'?'EN DIRECTO':b.status?.lifeCycleStatus==='testing'?'PRUEBA ACTIVA':('Estado: '+(b.status?.lifeCycleStatus||'desconocido'));
  detail(date+' · '+privacy+' · '+state+(b.contentDetails?.enableAutoStart?' · Inicio automático activado':''));
  controls();
 }
 async function loadEvents(){
  const [upcoming,activeEvents]=await Promise.all([listByStatus('upcoming'),listByStatus('active')]);const old=$('ytEvent').value||recalledEvent();
  // Only display upcoming broadcasts explicitly created by this application. Never bind a mobile event.
  const recoverable=(await Promise.all(activeEvents.filter(canRecover).map(async b=>{try{const input=await getStream(b.contentDetails?.boundStreamId);return input?.cdn?.ingestionType==='hls'&&input?.contentDetails?.isReusable===false&&String(input?.snippet?.title||'').startsWith('Son Ferrer · Emisión web · ')?b:null;}catch{return null}}))).filter(Boolean);
  events=[...new Map([...upcoming.filter(compatibleUpcoming),...recoverable].map(b=>[b.id,b])).values()].sort((a,b)=>String(a.snippet?.scheduledStartTime||'').localeCompare(String(b.snippet?.scheduledStartTime||'')));
  $('ytEvent').replaceChildren(new Option(events.length?'Selecciona un directo compatible':'No hay directos compatibles',''),...events.map(b=>new Option((compatibleUpcoming(b)?'PROGRAMADO AQUÍ · ':'ACTIVO · ')+(b.snippet?.title||b.id),b.id)));
  if(events.some(b=>b.id===old))$('ytEvent').value=old;else if(recoverable.length===1)$('ytEvent').value=recoverable[0].id;
  if(canRecover(selected()))$('ytExistingPanel').open=true;
  status('Canal @voleysonfe conectado.');showDetail();
 }
 async function connectAccount(){
  await checkedChannel();await loadEvents();$('ytNewPanel').open=true;
 }
 function loadGIS(){
  if(gisReady||gisLoading)return;gisLoading=true;status('Cargando autorización de Google…');
  const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
  script.onload=()=>{gisLoading=false;gisReady=!!window.google?.accounts?.oauth2;status(gisReady?'Pulsa Conectar canal de YouTube.':'No se pudo cargar Google. Prueba Safari actualizado.');controls()};
  script.onerror=()=>{gisLoading=false;status('Google no está disponible desde este navegador.');controls()};document.head.append(script);
 }
 function requestGrant(scope,after,renew=false){
  if(!gisReady||!clientPattern.test(clientId)){status('Configura primero el ID de cliente OAuth.');return;}
  if(isSending()){status('No cambies de cuenta durante una emisión.');return}
  busyUI(true);
  try{
   const client=window.google.accounts.oauth2.initTokenClient({client_id:clientId,scope,include_granted_scopes:true,
    callback:async response=>{if(response.error){status('Autorización no completada · '+String(response.error).slice(0,70));busyUI(false);return}
      token=response.access_token;expiry=Date.now()+Number(response.expires_in||3600)*1000;scopes=response.scope||scope;
      try{await after()}catch(e){channelId='';status(apiError(e));}finally{busyUI(false)}
    },error_callback:error=>{status('No se pudo abrir la autorización de Google · '+String(error?.type||'error'));busyUI(false)}});
   client.requestAccessToken({prompt:renew?'':scope===scopeRead?'select_account':'consent'});
  }catch(e){status(apiError(e));busyUI(false)}
 }
 async function getBroadcast(id){const data=await api('liveBroadcasts',{part:'id,snippet,status,contentDetails',id});const b=data.items?.find(x=>x.id===id&&x.snippet?.channelId===channelId);if(!b)throw Error('El directo no pertenece al canal autorizado.');return b}
 async function getStream(id){if(!id)return null;const res=await api('liveStreams',{part:'id,cdn,status,contentDetails,snippet',id});return res.items?.find(x=>x.id===id&&x.snippet?.channelId===channelId)||null}
 function hlsKey(stream){
  if(stream?.cdn?.ingestionType!=='hls')return '';
  const info=stream.cdn.ingestionInfo||{};
  try{const u=new URL(info.ingestionAddress);if(u.protocol==='https:'&&u.hostname==='a.upload.youtube.com'&&u.pathname==='/http_upload_hls'){const key=u.searchParams.get('cid')||info.streamName||'';return /^[\w-]{8,160}$/.test(key)?key:'';}}catch{}
  return '';
 }
 async function prepare(id){
  // Fresh account and event checks before every write.
  await checkedChannel();const b=await getBroadcast(id);if(!compatibleUpcoming(b))throw Error('Solo se puede preparar un directo nuevo o programado desde esta aplicación.');
  const oldId=b.contentDetails?.boundStreamId||null,old=await getStream(oldId);if(oldId&&!old)throw Error('No se pudo verificar la entrada del directo: no se modificará.');
  if(old?.status?.streamStatus==='active')throw Error('Ese directo tiene una emisión activa. No se cambiará.');
  let stream=old,changed=false;
  // A reusable ingest may be bound to unrelated events; use a dedicated non-reusable HLS resource.
  if(!hlsKey(old)||old?.contentDetails?.isReusable!==false){
   const made=await api('liveStreams',{part:'id,snippet,cdn,contentDetails,status'},{method:'POST',body:JSON.stringify({snippet:{title:'Son Ferrer · Emisión web · '+String(b.snippet.title||'').slice(0,70)},cdn:{ingestionType:'hls',resolution:'variable',frameRate:'variable'},contentDetails:{isReusable:false}})});
   if(!made.id||!hlsKey(made))throw Error('YouTube no ha generado una entrada HLS válida. No se ha cambiado el directo.');
   // Re-check that no one else started the event or changed the bound stream while preparing.
   const fresh=await getBroadcast(id);if(!compatibleUpcoming(fresh)||(fresh.contentDetails?.boundStreamId||null)!==oldId)throw Error('El directo ha cambiado. No se tocará su configuración.');
   await api('liveBroadcasts/bind',{id,streamId:made.id,part:'id,contentDetails,status'},{method:'POST'});
   const bound=await getBroadcast(id);if(bound.contentDetails?.boundStreamId!==made.id)throw Error('No se pudo verificar el vínculo HLS. Revisa Studio.');
   stream=made;changed=true;
  }
  const key=hlsKey(stream);if(!key)throw Error('No se ha podido obtener la clave HLS.');
  prepared={id,streamId:stream.id,oldId,changed,title:b.snippet.title,privacy:b.status.privacyStatus,autoStart:!!b.contentDetails?.enableAutoStart,monitor:!!b.contentDetails?.monitorStream?.enableMonitorStream,active:false,live:false,everSent:false};
  rememberEvent(id);
  onPrepared({key,title:prepared.title,privacy:prepared.privacy,autoStart:prepared.autoStart});
  status('Directo preparado: '+prepared.title+'. Comprueba la cámara y confirma antes de enviar.');
  $('ytHelp').textContent=prepared.autoStart?'Atención: este directo tiene inicio automático. Al confirmar el envío puede empezar a emitirse sin otro paso.':'Envía primero la señal y, cuando YouTube confirme que la recibe, podrás publicar el directo.';
  controls();
 }
 function isTodayTest(b){
  const created=Date.parse(b.snippet?.publishedAt||b.snippet?.scheduledStartTime||'');
  return b.snippet?.channelId===channelId&&String(b.snippet?.title||'').trim().toLowerCase()==='prueba marcador'&&b.status?.privacyStatus==='private'&&created>=Date.parse('2026-12-27T14:45:00Z')&&created<Date.parse('2026-12-27T23:00:00Z');
 }
 async function cleanupTodayTests(){
  await checkedChannel();
  const by=await Promise.all([listByStatus('upcoming'),listByStatus('active'),listByStatus('completed')]);
  const tests=[...new Map(by.flat().filter(isTodayTest).map(b=>[b.id,b])).values()];
  const note=text=>$('ytCleanupStatus').textContent=text;
  if(!tests.length){note('No quedan pruebas privadas de marcador de hoy. No se ha borrado ningún partido.');return;}
  const labels=tests.map(b=>b.snippet.title+' · '+new Date(b.snippet.scheduledStartTime||b.snippet.publishedAt).toLocaleString('es-ES',{timeZone:'Europe/Madrid'})+' · '+b.status.lifeCycleStatus).join('\n');
  if(!window.confirm('Se eliminarán únicamente estas '+tests.length+' pruebas privadas de hoy:\n'+labels+'\nEl borrado es definitivo. Ningún partido programado se modificará. ¿Borrar?')){note('Borrado cancelado.');return;}
  let done=0,errors=[];
  for(const candidate of tests){
   try{
    let b=await getBroadcast(candidate.id);
    if(!isTodayTest(b))throw Error('El título, la fecha o la privacidad han cambiado.');
    const streamId=b.contentDetails?.boundStreamId;const stream=await getStream(streamId);
    if(streamId&&!stream)throw Error('No se pudo verificar su conexión.');
    if(stream?.status?.streamStatus==='active')throw Error('Aún está recibiendo señal; detén primero esa prueba.');
    if(b.status?.lifeCycleStatus==='live'){
     await api('liveBroadcasts/transition',{id:b.id,broadcastStatus:'complete',part:'id,status'},{method:'POST'});
     for(let i=0;i<8;i++){await delay(1000);b=await getBroadcast(b.id);if(b.status?.lifeCycleStatus==='complete')break;}
     if(b.status?.lifeCycleStatus!=='complete')throw Error('No se ha podido confirmar su finalización.');
    }
    await api('liveBroadcasts',{id:b.id},{method:'DELETE'});
    const videos=await api('videos',{part:'id,snippet,status',id:b.id});
    const v=videos.items?.find(x=>x.id===b.id);
    if(v){
     if(!isTodayTest(v))throw Error('El vídeo restante no coincide con la prueba privada; no se ha borrado.');
     await api('videos',{id:b.id},{method:'DELETE'});
    }
    const check=await api('videos',{part:'id',id:b.id});
    if(check.items?.some(x=>x.id===b.id))throw Error('El vídeo todavía aparece en YouTube.');
    if(prepared?.id===b.id)clearPrepared();
    done++;
   }catch(e){errors.push(apiError(e));}
  }
  await loadEvents();
  note(done+' pruebas privadas eliminadas. '+(errors.length?errors.length+' pendientes: '+errors.join(' · '):'No se ha modificado ningún partido.'));
 }
 async function recover(id){
  // Read only: resume an already active event solely on the dedicated HLS stream
  // created by this application. Never bind a new stream or touch an active input.
  await checkedChannel();const b=await getBroadcast(id);
  if(!canRecover(b))throw Error('El directo no está activo. Actualiza la lista.');
  const stream=await getStream(b.contentDetails?.boundStreamId);
  if(!stream||stream.contentDetails?.isReusable!==false||!String(stream.snippet?.title||'').startsWith('Son Ferrer · Emisión web · ')||!hlsKey(stream))throw Error('Este directo no usa la conexión exclusiva de esta aplicación. No se modificará.');
  if(!['inactive','ready','created','active'].includes(stream.status?.streamStatus))throw Error('La conexión de ese directo no está disponible. No se modificará.');
  const fresh=await getBroadcast(id);if(!canRecover(fresh)||fresh.contentDetails?.boundStreamId!==stream.id)throw Error('El directo ha cambiado. No se recuperará automáticamente.');
  prepared={id,streamId:stream.id,oldId:stream.id,changed:false,resuming:true,title:b.snippet.title,privacy:b.status.privacyStatus,autoStart:false,monitor:!!b.contentDetails?.monitorStream?.enableMonitorStream,active:false,live:b.status.lifeCycleStatus==='live',everSent:true};
  rememberEvent(id);
  onPrepared({key:hlsKey(stream),title:prepared.title,privacy:prepared.privacy,autoStart:false});
  status('Directo recuperado: '+prepared.title+'. Envía la señal para continuar el mismo vídeo. Si YouTube aún detecta la señal anterior, esperaremos a que se libere.');
  $('ytHelp').textContent='Se ha conservado el mismo directo y su conexión. Cuando YouTube reciba vídeo, continúa la emisión. Si ya está en directo, no tendrás que volver a publicar.';
  controls();
 }
 async function retryNew(){
  if(!pendingNew)throw Error('No hay directo nuevo pendiente.');
  const p=pendingNew;await checkedChannel();const b=await getBroadcast(p.id);
  if(!compatibleUpcoming(b)||b.status?.privacyStatus!==p.privacy||b.snippet?.title!==p.title||(p.startTime&&Date.parse(b.snippet?.scheduledStartTime)!==Date.parse(p.startTime)))throw Error('El directo nuevo ha cambiado o no se ha podido confirmar. Revisa YouTube.');
  if(!events.some(x=>x.id===b.id)){events.push(b);$('ytEvent').append(new Option('DIRECTO NUEVO · '+b.snippet.title,b.id))}
  $('ytEvent').value=b.id;showDetail();
  await prepare(b.id);pendingNew=null;$('ytNewPanel').open=false;controls();
 }
 async function createNow(title,privacy,kids,startTime){
  await checkedChannel();
  const created=await api('liveBroadcasts',{part:'id,snippet,status,contentDetails'},{method:'POST',body:JSON.stringify({
    snippet:{title,description:markerDescription,scheduledStartTime:startTime||new Date(Date.now()+60000).toISOString(),categoryId:'17'},
    status:{privacyStatus:privacy,selfDeclaredMadeForKids:kids},
    contentDetails:{enableAutoStart:false,enableAutoStop:false,monitorStream:{enableMonitorStream:false},recordFromStart:true,enableDvr:true}
  })});
  if(!created.id)throw Error('No se pudo confirmar la creación. Comprueba el canal antes de intentarlo otra vez.');
  pendingNew={id:created.id,title,privacy,startTime};controls();
  try{await retryNew()}catch(e){status('Directo creado. Pulsa Reintentar preparación. '+apiError(e));}
 }
 async function refreshPrepared(){
  if(!prepared||polling||!validToken())return;polling=true;
  try{const [b,s]=await Promise.all([getBroadcast(prepared.id),getStream(prepared.streamId)]);
   if(!prepared)return;
   if(b.contentDetails?.boundStreamId!==prepared.streamId){status('El directo cambió de conexión en YouTube; no envíes vídeo.');await onStop();clearPrepared();return}
   prepared.live=b.status?.lifeCycleStatus==='live';
   prepared.transitioning=['liveStarting','testStarting'].includes(b.status?.lifeCycleStatus);
   prepared.active=s?.status?.streamStatus==='active';
   if(isSending())prepared.everSent=true;
   if(prepared.live){failure('');status(prepared.active?'EN DIRECTO · '+prepared.title+' · YouTube recibe vídeo.':'Directo abierto en YouTube · '+prepared.title+' · sin señal de vídeo.');}
   else if(b.status?.lifeCycleStatus==='complete'){status('Directo finalizado en YouTube.');await onStop();clearPrepared();return}
   else if(prepared.transitioning&&!publishFailure)status('YouTube está iniciando el directo · '+prepared.title+' · mantén esta pantalla abierta.' );
   else if(publishFailure&&publishConfirmUntil<=Date.now())status(publishFailure);
    else if(prepared.active&&publishConfirmUntil<=Date.now()&&!busy)status('YouTube está recibiendo el vídeo de '+prepared.title+'. '+(prepared.autoStart?'Esperando inicio automático.':'Puedes publicar desde aquí.'));
   controls();
  }catch(e){status(apiError(e));controls()}finally{polling=false}
 }
 function clearPrepared(){rememberEvent('');prepared=null;pendingNew=null;$('ytNewPanel').open=true;$('ytNewDate').value='';$('ytNow').checked=true;$('ytSchedule').checked=false;pendingFinish=false;publishConfirmUntil=0;finishConfirmUntil=0;failure('');onClear();controls()}
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 async function publish(){
  if(!prepared||!prepared.active||!isSending())throw Error('YouTube todavía no recibe la señal.');
  const id=prepared.id;let b=await getBroadcast(id),s=await getStream(prepared.streamId);
  if(b.contentDetails?.boundStreamId!==prepared.streamId||s?.status?.streamStatus!=='active')throw Error('No se ha confirmado la señal del directo seleccionado.');
  if(b.status?.lifeCycleStatus==='live')return;
  if(b.contentDetails?.monitorStream?.enableMonitorStream&&b.status?.lifeCycleStatus==='ready'){
   await api('liveBroadcasts/transition',{id,broadcastStatus:'testing',part:'id,status'},{method:'POST'});
   for(let i=0;i<15;i++){await delay(2000);b=await getBroadcast(id);if(b.status?.lifeCycleStatus==='testing')break;}
  }
  if(!['ready','testing'].includes(b.status?.lifeCycleStatus))throw Error('YouTube aún no está listo. Comprueba la vista previa y vuelve a pulsar publicar.');
  await api('liveBroadcasts/transition',{id,broadcastStatus:'live',part:'id,status'},{method:'POST'});
  for(let i=0;i<15;i++){await delay(1500);b=await getBroadcast(id);if(b.status?.lifeCycleStatus==='live'){prepared.live=true;status('EN DIRECTO · '+prepared.title);return}}
  failure('YouTube aún no confirma el directo. Comprueba el estado y vuelve a intentar publicar.');status(publishFailure);
 }
 async function restore(){
  if(!prepared||prepared.everSent||prepared.live||isSending())throw Error('No se puede liberar la selección de una emisión iniciada.');
  // The prepared event is never deleted or detached: a later session can load it again.
  const p=prepared;const b=await getBroadcast(p.id);if(!compatibleUpcoming(b)||b.contentDetails?.boundStreamId!==p.streamId)throw Error('El directo ha cambiado. No se modificará.');
  clearPrepared();await loadEvents();status('Directo conservado. Puedes crear o programar otro.');
 }
 async function finish(){
  if(!prepared||!prepared.live)throw Error('No hay directo seleccionado en emisión.');
  const p=prepared,b=await getBroadcast(p.id);if(b.status?.lifeCycleStatus!=='live'||b.contentDetails?.boundStreamId!==p.streamId)throw Error('No se ha confirmado el directo activo.');
  await onStop();const after=await getBroadcast(p.id);
  if(after.status?.lifeCycleStatus==='live')await api('liveBroadcasts/transition',{id:p.id,broadcastStatus:'complete',part:'id,status'},{method:'POST'});
  const final=await getBroadcast(p.id);if(final.status?.lifeCycleStatus!=='complete'){status('Finalización solicitada. YouTube aún no la confirma.');return;}
  status('Directo finalizado. El vídeo se conserva en el canal.');clearPrepared();await loadEvents();
 }
 try{clientId=localStorage.getItem('sonferrer-youtube-client')||'169733220885-2ooih6l7mtr1gd8jn72qm42qo3qd7qo9.apps.googleusercontent.com'}catch{clientId='169733220885-2ooih6l7mtr1gd8jn72qm42qo3qd7qo9.apps.googleusercontent.com'}
 if(clientPattern.test(clientId)){$('ytClient').value=clientId;loadGIS();}else{$('advancedPanel').open=true;$('ytSetup').open=true;status('Falta el ID de cliente OAuth, que se configura una vez.');}
 $('ytSave').onclick=()=>{const v=$('ytClient').value.trim();if(!clientPattern.test(v)){status('El ID debe terminar en .apps.googleusercontent.com');return}if(prepared){status('Restaura primero el directo preparado.');return}clientId=v;token='';channelId='';try{localStorage.setItem('sonferrer-youtube-client',clientId)}catch{}$('ytSetup').open=false;loadGIS();if(gisReady)status('Configuración guardada. Pulsa Conectar canal de YouTube.');controls()};
 async function reconnectPrepared(){
  await checkedChannel();
  const p=prepared;if(!p){await loadEvents();return;}
  const b=await getBroadcast(p.id);
  if(b.contentDetails?.boundStreamId!==p.streamId)throw Error('El directo ha cambiado; no se modificará.');
  if(b.status?.lifeCycleStatus==='complete'){clearPrepared();await loadEvents();status('El directo ya estaba finalizado.');return;}
  p.live=b.status?.lifeCycleStatus==='live';
  if(pendingFinish){
   if(!p.live){pendingFinish=false;status('No está en directo. El vídeo local está detenido. No se modificará.');controls();return;}
   await finish();return;
  }
  await refreshPrepared();
  status(p.live?'EN DIRECTO · '+p.title:'Control recuperado · '+p.title);
 }
 $('ytConnect').onclick=()=>prepared?requestGrant(scopeWrite,reconnectPrepared,true):requestGrant(scopeRead,connectAccount);

 $('ytReload').onclick=async()=>{busyUI(true);try{await loadEvents()}catch(e){status(apiError(e))}finally{busyUI(false)}};
 $('ytCleanup').onclick=()=>{
  if(isSending()||busy)return;
  if(!scopes.includes(scopeWrite)&&!scopes.split(' ').includes('https://www.googleapis.com/auth/youtube'))requestGrant(scopeWrite,cleanupTodayTests);
  else{busyUI(true);cleanupTodayTests().catch(e=>$('ytCleanupStatus').textContent=apiError(e)).finally(()=>busyUI(false))}
 };

 $('ytEvent').onchange=showDetail;
 $('ytWatch').onclick=()=>{const url=watchURL(selected());if(url&&!isSending())window.open(url,'_blank','noopener,noreferrer')};
 $('ytCopy').onclick=async()=>{const url=watchURL(selected());if(!url)return;try{await navigator.clipboard.writeText(url);$('ytWatchHelp').textContent='Enlace copiado. Ábrelo en el iPad o en otro móvil.';}catch{$('ytWatchHelp').textContent=url+' · Copia esta dirección en otro dispositivo.';}};
 $('ytRecover').onclick=()=>{const b=selected();if(!canRecover(b)||prepared||busy||isSending())return;if(!window.confirm('¿Recuperar únicamente «'+b.snippet.title+'»? No se creará otro directo ni se cambiará su conexión. Si alguien está enviando vídeo, se bloqueará.'))return;
  // Recover needs write authorization only to allow explicit publish/finish later.
  if(!scopes.includes(scopeWrite)&&!scopes.split(' ').includes('https://www.googleapis.com/auth/youtube'))requestGrant(scopeWrite,()=>recover(b.id));
  else{busyUI(true);recover(b.id).catch(e=>status(apiError(e))).finally(()=>busyUI(false))}
 };

 $('ytRecoverTop').onclick=()=>$('ytRecover').click();
 $('ytNewTitle').oninput=controls;
 $('ytNewKids').onchange=controls;$('ytNow').onchange=controls;$('ytSchedule').onchange=controls;$('ytNewDate').oninput=controls;$('ytNewDate').onchange=controls;
 $('ytCreate').onclick=()=>{
  const title=$('ytNewTitle').value.trim(),privacy=$('ytNewPrivacy').value,kids=$('ytNewKids').value;
  if(!title||title.length>100||!['private','unlisted','public'].includes(privacy)||!['yes','no'].includes(kids)||prepared||pendingNew||busy||isSending())return;
  const later=!!$('ytSchedule').checked,rawDate=later?$('ytNewDate').value:'';if(later&&!rawDate){status('Elige la fecha y la hora.');return;}const d=rawDate?new Date(rawDate):null;if(d&&(!Number.isFinite(+d)||+d<Date.now()+60000)){status('Elige una fecha futura (al menos un minuto).');return;}const startTime=d?d.toISOString():null;
  const label={private:'PRIVADO',unlisted:'OCULTO',public:'PÚBLICO'}[privacy];
  if(!window.confirm('¿Crear un nuevo directo en @voleysonfe llamado «'+title+'» ('+label+')'+(d?' para el '+d.toLocaleString('es-ES'):' ahora')+'? '+(privacy==='public'?'La página del evento puede aparecer en el canal. ':'')+'No se enviará vídeo ni se iniciará ahora.'))return;
  const run=()=>createNow(title,privacy,kids==='yes',startTime);
  if(!scopes.includes(scopeWrite)&&!scopes.split(' ').includes('https://www.googleapis.com/auth/youtube'))requestGrant(scopeWrite,run);
  else{busyUI(true);run().catch(e=>status(apiError(e)+' · Comprueba el canal antes de reintentar.')).finally(()=>busyUI(false))}
 };

 $('ytUseCompatible').onclick=()=>{const b=selected();if(!compatibleUpcoming(b)||prepared||pendingNew||busy||isSending())return;if(!window.confirm('¿Preparar el directo «'+b.snippet.title+'» creado desde esta aplicación? No se enviará vídeo todavía.'))return;if(!scopes.includes(scopeWrite)&&!scopes.split(' ').includes('https://www.googleapis.com/auth/youtube'))requestGrant(scopeWrite,()=>prepare(b.id));else{busyUI(true);prepare(b.id).catch(e=>status(apiError(e))).finally(()=>busyUI(false))}};
 $('ytRetry').onclick=()=>{if(!pendingNew||prepared||busy||isSending())return;if(!scopes.includes(scopeWrite)&&!scopes.split(' ').includes('https://www.googleapis.com/auth/youtube'))requestGrant(scopeWrite,retryNew);else{busyUI(true);retryNew().catch(e=>status('No se ha podido preparar el mismo directo. '+apiError(e))).finally(()=>busyUI(false))}};
 $('ytRestore').onclick=async()=>{if(!window.confirm('¿Volver a crear o programar? Se conserva el directo preparado y no se cambia su conexión.'))return;busyUI(true);try{await restore()}catch(e){status(apiError(e))}finally{busyUI(false)}};
 $('ytPublish').onclick=async()=>{
  if(!prepared||!prepared.active||!isSending()||prepared.live||prepared.transitioning||busy)return;
  if(publishConfirmUntil<=Date.now()){failure('');publishConfirmUntil=Date.now()+15000;status('Pulsa Confirmar publicación para iniciar «'+prepared.title+'» ('+prepared.privacy+').');controls();return}
  publishConfirmUntil=0;busyUI(true);try{await publish()}catch(e){failure('No se ha publicado · '+apiError(e)+' · Revisa la señal y reintenta.');status(publishFailure)}finally{busyUI(false)}
 };

 $('ytFinish').onclick=async()=>{
  if(!prepared||busy)return;
  if(finishConfirmUntil<=Date.now()){finishConfirmUntil=Date.now()+15000;status('Pulsa Confirmar finalización para cerrar «'+prepared.title+'».');controls();return;}
  finishConfirmUntil=0;
  busyUI(true);
  try{
   if(!validToken()||!channelId){pendingFinish=true;await onStop();status('Envío detenido. Pulsa «Reconectar y finalizar» para cerrar el mismo directo en YouTube.');return;}
   await finish();
  }catch(e){
   if(!validToken()||!channelId){pendingFinish=true;await onStop();status('Permiso caducado. Envío detenido; pulsa «Reconectar y finalizar».');}
   else status(apiError(e));
  }finally{busyUI(false)}
 };

 setInterval(()=>{controls();refreshPrepared()},8000);controls();
 return {controls,async verifyPreparedForSend({resume=false,signal}={}){
  if(!prepared)throw Error('Selecciona primero el directo de YouTube.');
  const p=prepared;const restarting=!!(resume||p.resuming||p.everSent);const deadline=Date.now()+(restarting?45000:0);
  do{
   if(signal?.aborted||prepared!==p)throw Error('Reanudación cancelada.');
   if(!validToken())throw Error('Sesión de YouTube caducada. Reconecta el canal y pulsa Reanudar.');
   const [b,t]=await Promise.all([getBroadcast(p.id),getStream(p.streamId)]);
   if(signal?.aborted||prepared!==p)throw Error('Reanudación cancelada.');
   if(!(isUpcoming(b)||(restarting&&canRecover(b)))||b.contentDetails?.boundStreamId!==p.streamId||!t||t.contentDetails?.isReusable!==false||!String(t.snippet?.title||'').startsWith('Son Ferrer · Emisión web · ')||!hlsKey(t))throw Error('El directo cambió, terminó o no usa la entrada exclusiva. No se enviará vídeo.');
   if(['inactive','ready','created'].includes(t.status?.streamStatus)){p.live=b.status?.lifeCycleStatus==='live';p.resuming=restarting;p.active=false;return hlsKey(t);}
   if(!restarting||t.status?.streamStatus!=='active'||Date.now()>=deadline)throw Error('YouTube aún recibe señal. No se interrumpirá otra emisión; espera y pulsa Reanudar.');
   status('Esperando que YouTube libere la señal anterior del mismo directo…');await delay(2500);
  }while(Date.now()<=deadline);
  throw Error('YouTube aún recibe señal. Espera y pulsa Reanudar.');
 },markSending(){if(prepared)prepared.everSent=true;controls()},isPrepared(){return !!prepared},canResume(){return !!prepared&&!pendingFinish&&validToken()&&!!channelId},eventId(){return prepared?.id||''},onStop(){controls();refreshPrepared()}};
}






