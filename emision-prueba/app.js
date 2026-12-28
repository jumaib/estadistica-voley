import {Output,PathedTarget,HlsOutputFormat,MpegTsOutputFormat,BufferTarget,NullTarget,MediaStreamVideoTrackSource,MediaStreamAudioTrackSource,canEncodeVideo,canEncodeAudio} from 'mediabunny';
import {setupYouTube} from './youtube.js';
import {registerAacEncoder} from '@mediabunny/aac-encoder';
const $=id=>document.getElementById(id);
const token=new URLSearchParams(location.hash.slice(1)).get('acceso')||sessionStorage.getItem('previewAccess')||'';
if(token){sessionStorage.setItem('previewAccess',token);history.replaceState(null,'',location.pathname)}
const canvas=$('canvas'),ctx=canvas.getContext('2d',{alpha:false}),video=$('video');
let youtube=null,preparedKey='',retryTimer=null,retryCount=0,interrupted=false,autoResume=false,openingCamera=false;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const profiles=Object.freeze({
 hd:Object.freeze({id:'hd',label:'720p',width:1280,height:720,fps:25,bitrate:2200000,retryBitrate:1600000}),
 emergency:Object.freeze({id:'emergency',label:'480p',width:854,height:480,fps:25,bitrate:1500000,retryBitrate:1100000})
});
let profile=profiles.hd;
function setProfile(id){profile=profiles[id]||profiles.hd;canvas.width=profile.width;canvas.height=profile.height;ctx.setTransform(profile.width/1280,0,0,profile.height/720,0,0);$('quality').value=profile.id;$('qualityMode').textContent=profile.label+' / '+profile.fps+' fps'+(profile.id==='hd'?' · HD':' · Emergencia');}
setProfile('hd');
function usableCamera(){return !!stream&&stream.getVideoTracks().some(t=>t.readyState==='live')&&stream.getAudioTracks().some(t=>t.readyState==='live');}
function cancelRetry(){clearTimeout(retryTimer);retryTimer=null;autoResume=false;}
function resumeNotice(message){interrupted=true;$('resumeBox').hidden=false;$('resumeStatus').textContent=message;$('sendPanel').open=true;refreshButtons();}
function resetResume(){cancelRetry();interrupted=false;retryCount=0;$('resumeBox').hidden=true;}

let manualMatch=false,preparedAutoStart=false,suggestedTitle='Prueba marcador';
let matches=[],demo={category:'',rival:'EQUIPO RIVAL',home:18,away:14,setsHome:1,setsAway:0,set:2,status:'En juego'},score=demo,stream=null,frame=0,active=null,lastSync=0,hasTest=false;
const status=s=>$('status').textContent=s;
const officialClubNames={'cadete azul':'LORACAR CV SON FERRER','cadete a':'LORACAR CV SON FERRER','infantil azul':'LORACAR CV SON FERRER','infantil a':'LORACAR CV SON FERRER'};
const ownName=m=>{const category=String(m?.category||'').trim(),key=category.toLocaleLowerCase('es-ES').replace(/\s+/g,' ');return officialClubNames[key]||(category?(/son\s*ferrer/i.test(category)?category.toLocaleUpperCase('es-ES'):'CV SON FERRER · '+category.toLocaleUpperCase('es-ES')):'CV SON FERRER');};
const titleFor=m=>((m?.category?String(m.category).toLocaleUpperCase('es-ES')+': ':'')+displayName(m,'home')+' vs '+displayName(m,'away').toLocaleUpperCase('es-ES')).slice(0,100);
const rivalName=m=>String(m?.rival||'Equipo rival').trim()||'Equipo rival';
const matchKey=m=>m===demo?'demo':m?.id;
let labels=Object.create(null);try{const saved=JSON.parse(sessionStorage.getItem('scoreboard-team-labels-v1')||'{}');if(saved&&typeof saved==='object')labels=Object.assign(Object.create(null),saved)}catch{}
const defaultName=(m,side)=>side==='home'?ownName(m):rivalName(m);
const displayName=(m,side)=>String(labels[matchKey(m)]?.[side]||'').trim()||defaultName(m,side);
function syncNameFields(){for(const side of ['home','away']){const field=$(side+'Label');field.disabled=!score;if(document.activeElement!==field)field.value=score?displayName(score,side):''}}
function editLabel(side){if(!score)return;manualMatch=true;const key=matchKey(score),field=$(side+'Label');labels[key]={...labels[key],[side]:field.value.trim()};try{sessionStorage.setItem('scoreboard-team-labels-v1',JSON.stringify(labels))}catch{}setStats();}
for(const side of ['home','away']){$(side+'Label').addEventListener('input',()=>editLabel(side));$(side+'Label').addEventListener('blur',syncNameFields)}
const matchLabel=m=>m.date+' · '+m.category+' · '+ownName(m)+' vs '+rivalName(m);
const currentDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function chooseMatch(items,old,manual,encoding,today){const keep=items.some(m=>m.id===old)?old:'demo';if(manual||encoding)return keep;const candidates=items.filter(m=>m.date===today&&['En juego','En preparación'].includes(m.status));if(candidates.length===1)return candidates[0].id;return keep;}
const setStats=()=>{const id=$('match').value;score=id==='demo'?demo:matches.find(m=>m.id===id)||null;$('demoButtons').hidden=score!==demo;for(const el of $('demoButtons').children)el.hidden=score!==demo;$('autoMatch').hidden=!manualMatch;syncNameFields();const field=$('ytNewTitle');if(field.value===suggestedTitle){suggestedTitle=score&&score!==demo?titleFor(score):'Prueba marcador';field.value=suggestedTitle;}refreshButtons();};
$('match').onchange=()=>{manualMatch=true;setStats();};$('autoMatch').onclick=()=>{if(active)return;manualMatch=false;$('match').value=chooseMatch(matches,'demo',false,false,currentDate());setStats();};$('home').onclick=()=>{demo.home++;setStats()};$('away').onclick=()=>{demo.away++;setStats()};
async function sync(){
 if(!token){$('sync').textContent='Sin enlace privado: solo demostración.';return}
 try{
 const res=await fetch('/api/score',{headers:{authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(6000)});
 if(!res.ok)throw Error('No se pudo leer el marcador');
 const data=await res.json();if(!Array.isArray(data.matches))throw Error('Datos inválidos');if((active||interrupted)&&score&&score!==demo&&!data.matches.some(m=>m.id===score.id))throw Error('Partido no disponible');matches=data.matches;const opts=$('match'),old=opts.value,existing=JSON.stringify(Array.from(opts.options).map(x=>[x.value,x.text])),next=JSON.stringify([['demo','Demostración (marcador de ejemplo)'],...matches.map(m=>[m.id,matchLabel(m)])]);
 if(existing!==next)opts.replaceChildren(new Option('Demostración (marcador de ejemplo)','demo'),...matches.map(m=>new Option(matchLabel(m),m.id)));
 // Never switch an active encoder or a manually selected match.
 let linked='';try{const id=youtube?.eventId();if(id)linked=sessionStorage.getItem('sonferrer-event-match-'+id)||'';}catch{}opts.value=linked&&matches.some(m=>m.id===linked)&&!active&&(!manualMatch||interrupted)?linked:chooseMatch(matches,old,manualMatch,!!active||interrupted,currentDate());
 lastSync=Date.now();setStats();$('sync').textContent='Marcador conectado · '+(score&&score!==demo?ownName(score)+' vs '+rivalName(score):'Abre o elige un partido en Estadísticas')+' · '+new Date().toLocaleTimeString('es-ES');
 }catch{$('sync').textContent='Marcador sin conexión. Se conserva el último resultado; reintentando…';}
}
let polling=false;async function poll(){if(!polling){polling=true;await sync();polling=false;}setTimeout(poll,2300)}poll();
function textFit(text,x,y,max,size,color,weight=700){ctx.font=weight+' '+size+'px system-ui';while(ctx.measureText(text).width>max&&size>15)ctx.font=weight+' '+(--size)+'px system-ui';ctx.fillStyle=color;ctx.fillText(text,x,y);}
function teamText(name,x,y,max,size){let text=String(name).toLocaleUpperCase('es-ES'),n=size;ctx.font='700 '+n+'px system-ui';while(ctx.measureText(text).width>max&&n>13)ctx.font='700 '+(--n)+'px system-ui';if(ctx.measureText(text).width>max){const letters=Array.from(text);while(letters.length&&ctx.measureText(letters.join('')+'…').width>max)letters.pop();text=letters.join('')+'…';}ctx.fillStyle='#fff';ctx.fillText(text,x,y);}
let lastDraw=0;function draw(ts=performance.now()){
 if(ts-lastDraw<32){frame=requestAnimationFrame(draw);return}lastDraw=ts;
 const w=1280,h=720;ctx.fillStyle='#061322';ctx.fillRect(0,0,w,h);
 if(stream&&video.readyState>=2&&video.videoWidth){const sw=video.videoWidth,sh=video.videoHeight,scale=Math.max(w/sw,h/sh);ctx.drawImage(video,(w-sw*scale)/2,(h-sh*scale)/2,sw*scale,sh*scale)}
 else{ctx.fillStyle='#273e51';ctx.fillRect(0,h*.48,w,h*.52);ctx.strokeStyle='#e7e9f1';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(w*.1,h*.69);ctx.lineTo(w*.9,h*.69);ctx.moveTo(w*.31,h*.48);ctx.lineTo(w*.19,h);ctx.moveTo(w*.69,h*.48);ctx.lineTo(w*.81,h);ctx.stroke();textFit('VISTA PREVIA · ACTIVA LA CÁMARA',270,340,750,28,'#a8b8cd',600)}
 if(score){const s=score,x=28,y=26,bw=390,rh=46;ctx.fillStyle='rgba(9,24,51,.93)';ctx.fillRect(x,y,bw,2*rh+36);ctx.fillStyle='#ffdc37';ctx.fillRect(x,y,7,2*rh+36);ctx.fillStyle='#153572';ctx.fillRect(x+7,y,bw-7,rh);ctx.fillStyle='#25364d';ctx.fillRect(x+7,y+rh,bw-7,rh);ctx.fillStyle='#ffdc37';ctx.fillRect(x+bw-82,y,50,rh);ctx.fillStyle='#e9eef8';ctx.fillRect(x+bw-82,y+rh,50,rh);
 teamText(displayName(s,'home'),x+18,y+31,bw-108,25);teamText(displayName(s,'away'),x+18,y+rh+31,bw-108,24);
 ctx.textAlign='center';textFit(String(s.home),x+bw-57,y+32,45,29,'#142341',900);textFit(String(s.away),x+bw-57,y+rh+32,45,29,'#142341',900);textFit(String(s.setsHome),x+bw-16,y+29,28,21,'#fff');textFit(String(s.setsAway),x+bw-16,y+rh+29,28,21,'#fff');ctx.textAlign='left';textFit('SET '+s.set+'   ·   PUNTOS / SETS'+(s.status==='Finalizado'?' · FINAL':''),x+17,y+2*rh+24,bw-26,15,'#d7e2f5',650);
 if(s!==demo&&Date.now()-lastSync>15000)textFit('MARCADOR SIN CONEXIÓN',x,y+2*rh+60,480,19,'#ffb03a')}
 frame=requestAnimationFrame(draw);
}draw();
function updateDock(){
 const live=!!active?.live;
 document.body.classList.toggle('emitting',live);
 $('liveDock').hidden=!live;
 if(!live)return;
 $('dockError').textContent=$('ytPublishError').textContent;
 $('dockError').hidden=!$('dockError').textContent;
 $('dockStatus').textContent=$('ytStatus').textContent;
 $('dockSend').textContent=$('sendStatus').textContent;
 for(const [to,from] of [['dockPublish','ytPublish'],['dockFinish','ytFinish'],['dockStop','end']]){$(to).disabled=$(from).disabled;$(to).textContent=to==='dockStop'?'Detener señal':$(from).textContent;}$('dockPublish').hidden=!$('ytFinish').disabled;$('dockFinish').hidden=$('ytFinish').disabled;
}
$('dockPublish').onclick=()=>$('ytPublish').click();
$('dockFinish').onclick=()=>$('ytFinish').click();
$('dockStop').onclick=()=>$('end').click();
setInterval(updateDock,350);
function refreshButtons(){$('quality').disabled=!!active||openingCamera;const ready=!!stream&&!active;$('test').disabled=!ready;$('test').hidden=!ready||hasTest;$('go').disabled=!ready||!hasTest||((!preparedKey||preparedAutoStart)&&!$('confirm').checked)||!($('key').value.trim()||preparedKey)||!token||(preparedKey&&!score);$('end').disabled=!active||!active.live;$('camera').disabled=!!stream||!!active;$('camera').hidden=!!stream;$('stop').disabled=!stream||!!active;$('stop').hidden=!stream;$('match').disabled=!!active&&active.live||interrupted;$('autoMatch').disabled=!!active||interrupted;$('resumeSame').disabled=!!active||openingCamera||!preparedKey||!youtube?.canResume();$('cancelResume').hidden=!autoResume;youtube?.controls();updateDock();}
$('confirm').onchange=refreshButtons;$('key').oninput=refreshButtons;
function changeQuality(id){
 if(active||openingCamera){$('quality').value=profile.id;return;}
 if(!profiles[id]||id===profile.id)return;
 cancelRetry();if(stream){const input=stream;stream=null;input.getTracks().forEach(t=>t.stop());video.srcObject=null;}hasTest=false;
 setProfile(id);$('encoding').textContent='';
 if(interrupted&&preparedKey)resumeNotice('Calidad '+profile.label+' seleccionada. Pulsa Reanudar el mismo directo.');
 else status('Calidad '+profile.label+' seleccionada. Activa la cámara para comprobarla.');
 refreshButtons();
}
$('quality').onchange=()=>changeQuality($('quality').value);
async function acquireCamera(){if(openingCamera)return false;if(usableCamera())return true;openingCamera=true;try{if(!navigator.mediaDevices?.getUserMedia)throw Error('El navegador no permite acceso a la cámara. Abre en Safari.');if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:profile.width},height:{ideal:profile.height},aspectRatio:{ideal:16/9},frameRate:{ideal:profile.fps,max:profile.fps}},audio:{echoCancellation:false,noiseSuppression:false,channelCount:1}});video.srcObject=stream;await video.play();hasTest=false;status('Cámara activada. Vista previa local, todavía no estás emitiendo.');const input=stream;input.getTracks().forEach(t=>t.onended=()=>{if(stream!==input)return;stream=null;hasTest=false;if(active)stopEncode('La cámara o el micrófono se han interrumpido.',{retry:false});refreshButtons();});return true;}catch(e){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;status('No se pudo activar: '+e.message);return false;}finally{openingCamera=false;refreshButtons();}}
$('camera').onclick=async()=>{if(await acquireCamera()&&!active){status('Cámara activada. Comprobando vídeo y audio durante 10 segundos…');await startEncode(false);}};
$('stop').onclick=()=>{cancelRetry();if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;hasTest=false;status('Cámara apagada. No se está emitiendo.');refreshButtons()};
async function checkEncoder(bitrate=profile.bitrate){
 if(!canvas.captureStream)throw Error('Este navegador no admite capturar la imagen con marcador. Prueba Safari actualizado.');
 const base={width:profile.width,height:profile.height,frameRate:profile.fps,bitrate,latencyMode:'realtime'};
 const choices=[{hardwareAcceleration:'prefer-hardware',bitrateMode:'constant'},{bitrateMode:'constant'},{hardwareAcceleration:'prefer-hardware'},{}];
 let videoOptions=null;for(const choice of choices){try{if(await canEncodeVideo('avc',{...base,...choice})){videoOptions=choice;break;}}catch{}}
 let audio=await canEncodeAudio('aac',{numberOfChannels:1,sampleRate:48000,bitrate:96000});if(!audio){registerAacEncoder();audio=await canEncodeAudio('aac',{numberOfChannels:1,sampleRate:48000,bitrate:96000});}
 if(!videoOptions||!audio)throw Error('Codificación no compatible: '+(!videoOptions?'H.264 ':'')+(!audio?'AAC ':'')+'. Prueba Safari y comprueba la versión de iOS.');
 return videoOptions;
}
async function pushFile(name,buffer,state){
 const type=name.endsWith('.ts')?'video/mp2t':'application/vnd.apple.mpegurl';let last='';for(let i=0;i<5;i++){
  if(state.cancel.signal.aborted)throw Error('Envío cancelado.');
  try{const attempt=new AbortController(),abort=()=>attempt.abort();state.cancel.signal.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,8000);let r;
   try{r=await fetch('/api/ingest/'+name,{method:'POST',headers:{authorization:'Bearer '+token,'X-YouTube-Key':state.key,'Content-Type':type},body:buffer,signal:attempt.signal});}finally{clearTimeout(timer);state.cancel.signal.removeEventListener('abort',abort)}
   if(r.ok)return;last='YouTube: HTTP '+r.status;if(r.status<500&&![408,429].includes(r.status))break;
  }catch{last='Conexión interrumpida';}
  if(state.cancel.signal.aborted)throw Error('Envío cancelado.');
  $('sendStatus').textContent='Red inestable · recuperando segmentos sin cerrar el directo…';await sleep(Math.min(3500,400*2**i));
 }throw Error(last||'Error de subida');
}
// The encoder never waits on the network. The queue retains a short gap while keeping memory bounded.
function enqueueUpload(state,name,buffer){
 if(state.fault||state.cancel.signal.aborted)return;
 state.queue.push({name,buffer});if(state.queue.filter(x=>x.name.endsWith('.ts')).length>5||state.queue.length>12){
  queueMicrotask(()=>{if(active===state)stopEncode('Conexión demasiado lenta. Se reanudará el mismo directo.',{retry:true})});return;
 }
 if(!state.draining)state.draining=drainUploads(state);
}
async function drainUploads(state){
 try{while(state.queue.length&&!state.fault&&!state.cancel.signal.aborted){const entry=state.queue[0];await pushFile(entry.name,entry.buffer,state);if(state.cancel.signal.aborted||active!==state)return;state.queue.shift();if(entry.name.endsWith('.ts')){state.uploadedSegments++;state.lastAck=Date.now();}else state.uploadedPlaylists++;youtube?.markSending();if(state.uploadedSegments>=3){retryCount=0;interrupted=false;$('resumeBox').hidden=true;}$('sendStatus').textContent=signalSummary(state);}}
 catch(e){if(active===state&&!state.stopping)queueMicrotask(()=>{if(active===state)stopEncode(e.message||'Conexión interrumpida',{retry:true})})}
 finally{state.draining=null;}
}
async function holdScreen(state){if(state.stopping||document.hidden||active!==state||state.wakePending||state.wake&&!state.wake.released||!navigator.wakeLock)return;state.wakePending=true;try{const wake=await navigator.wakeLock.request('screen');if(active!==state||state.stopping){await wake?.release();return}state.wake=wake;}catch{}finally{state.wakePending=false}}
function measureFrames(state,now=Date.now()){
 if(!state.measureAt){state.measureAt=now;state.lastFrameCount=state.encodedFrames;return;}
 const seconds=(now-state.measureAt)/1000;if(seconds<2)return;
 state.measuredFps=Math.round((state.encodedFrames-state.lastFrameCount)/seconds);
 state.lowFpsWindows=state.measuredFps<18?state.lowFpsWindows+1:0;state.measureAt=now;state.lastFrameCount=state.encodedFrames;
}
function signalSummary(state,now=Date.now()){
 const wait=now-state.lastAck,queued=state.queue.filter(x=>x.name.endsWith('.ts')).length;
 const fps=state.measuredFps===null?'':(' · '+state.measuredFps+' fps');
 if(wait>8000||queued>=3)return 'SUBIDA LENTA · recuperando señal'+fps+' · cola '+queued;
 if(state.lowFpsWindows>=2)return 'VÍDEO LENTO EN EL IPHONE'+fps+' · YouTube recibe datos';
 if(!state.uploadedSegments)return 'Conectando vídeo a YouTube…';
 return 'Señal recibida · '+state.profileLabel+fps+' · '+state.uploadedSegments+' segmentos';
}
function startWatchdog(state){state.watch=setInterval(()=>{if(active!==state||state.stopping)return;holdScreen(state);if(state.live){const now=Date.now(),age=now-state.lastAck;measureFrames(state,now);if(age>35000){stopEncode('No se reciben segmentos de vídeo desde hace 35 segundos.',{retry:true});}else $('sendStatus').textContent=signalSummary(state,now);}},3000)}
function hlsHistory(eventId,prefix){const key=eventId?'sonferrer-hls-position-'+eventId:'';let prior=null;try{if(key)prior=JSON.parse(sessionStorage.getItem(key)||'null')}catch{};if(!prior||!/^[a-zA-Z0-9_-]+\.m3u8$/.test(prior.playlist)||!Number.isSafeInteger(prior.next)||prior.next<0)prior=null;return {key,playlist:prior?.playlist||prefix+'.m3u8',offset:prior?.next||0,generation:prior?Math.max(0,Number(prior.generation)||0)+1:0,next:prior?.next||0};}
function adjustManifest(manifest,history){
 const match=manifest.match(/#EXT-X-MEDIA-SEQUENCE:(\d+)/),count=(manifest.match(/^#EXTINF:/gm)||[]).length;
 if(!match||!count)return manifest;
 const first=Number(match[1])+history.offset;
 manifest=manifest.replace(match[0],'#EXT-X-MEDIA-SEQUENCE:'+first);
 if(history.generation){const before=first===history.offset?history.generation-1:history.generation;manifest=manifest.replace(/(#EXT-X-MEDIA-SEQUENCE:\d+\r?\n)/,'$1#EXT-X-DISCONTINUITY-SEQUENCE:'+before+'\n');if(first===history.offset)manifest=manifest.replace(/#EXTINF:/,'#EXT-X-DISCONTINUITY\n#EXTINF:');}
 history.next=Math.max(history.next,first+count);
 try{if(history.key)sessionStorage.setItem(history.key,JSON.stringify({playlist:history.playlist,next:history.next,generation:history.generation}))}catch{}
 return manifest;
}
function scheduleRetry(){if(!autoResume||document.hidden||!usableCamera()||!youtube?.canResume()||retryCount>=5){autoResume=false;if(interrupted)$('resumeStatus').textContent=!youtube?.canResume()?'Reconecta el canal de YouTube y pulsa Reanudar el mismo directo.':!usableCamera()?'Cámara interrumpida. Pulsa Reanudar para activarla y continuar.':'Pulsa Reanudar el mismo directo cuando la conexión esté estable.';refreshButtons();return;}retryTimer=setTimeout(()=>{retryTimer=null;if(!autoResume||active||document.hidden)return;if(!navigator.onLine){scheduleRetry();return}retryCount++;resumeNotice('Reconexión automática '+retryCount+' · conservando el mismo directo…');startEncode(true,true);},Math.min(15000,2300*2**retryCount));refreshButtons();}
async function manualResume(){if(active||!preparedKey)return;cancelRetry();if(!youtube?.canResume()){resumeNotice('Reconecta primero el canal de YouTube y vuelve a pulsar Reanudar.');return}if(!await acquireCamera()){resumeNotice('Activa la cámara y pulsa Reanudar.');return}retryCount=0;if(!preparedAutoStart)$('confirm').checked=true;autoResume=true;startEncode(true,true);}
$('resumeSame').onclick=manualResume;$('cancelResume').onclick=()=>{cancelRetry();resumeNotice('Reintento automático cancelado. Pulsa Reanudar cuando estés listo.');};
async function startEncode(live,resume=false){
 if(active||!usableCamera()||document.hidden)return;
 if(live&&((!resume&&!hasTest)||!$('confirm').checked||!token))return;if(live&&preparedKey&&!score){status('Selecciona el partido antes de enviar el vídeo.');return;}
 const key=live?(preparedKey||$('key').value.trim()):'',prefix='m'+crypto.randomUUID().replaceAll('-',''),files=new Map();
 if(live&&!/^[a-zA-Z0-9_-]{8,160}$/.test(key)){status('Revisa la clave HLS.');return}
 if(live)$('key').value='';
 const state={live,resume,profileLabel:profile.label,bitrate:resume?profile.retryBitrate:profile.bitrate,encodedFrames:0,lastFrameCount:0,measureAt:0,measuredFps:null,lowFpsWindows:0,stopping:false,segments:0,bytes:0,uploadedSegments:0,uploadedPlaylists:0,key,files,started:Date.now(),lastAck:Date.now(),fault:false,cancel:new AbortController(),queue:[],draining:null,history:hlsHistory(live&&preparedKey?youtube?.eventId():null,prefix)};
 if(live){manualMatch=true;try{const id=youtube?.eventId();if(id){sessionStorage.setItem('sonferrer-event-quality-'+id,profile.id);if(score&&score!==demo)sessionStorage.setItem('sonferrer-event-match-'+id,score.id);}}catch{}cancelRetry();autoResume=!!preparedKey;}
 active=state;refreshButtons();$('encoding').textContent='Comprobando codificadores…';
 try{
 if(live&&preparedKey){const verifiedKey=await youtube.verifyPreparedForSend({resume,signal:state.cancel.signal});if(state.stopping||active!==state)return;state.key=preparedKey=verifiedKey;}const videoOptions=await checkEncoder(state.bitrate);if(state.stopping||active!==state)return;if(!stream.getAudioTracks().length)throw Error('No hay micrófono disponible.');
 state.capture=canvas.captureStream(profile.fps);const captureTrack=state.capture.getVideoTracks()[0];try{captureTrack.contentHint='motion';}catch{}
 state.output=new Output({format:new HlsOutputFormat({segmentFormat:new MpegTsOutputFormat(),targetDuration:2,live:true,maxLiveSegmentCount:4,getPlaylistPath:()=>state.history.playlist,getSegmentPath:info=>prefix+'-'+info.n+'.ts'}),target:new PathedTarget('',({path,isRoot})=>isRoot?new NullTarget():new BufferTarget({onFinalize:async buffer=>{
     if(state.fault||state.cancel.signal.aborted)return;const name=String(path).split('/').pop();if(!name||(!name.startsWith(prefix)&&name!==state.history.playlist))return;
     if(name.endsWith('.m3u8')){let manifest=new TextDecoder().decode(buffer);if([...manifest.matchAll(/#EXTINF:([0-9.]+)/g)].some(v=>Number(v[1])>5)){if(live&&active===state)queueMicrotask(()=>stopEncode('El iPhone se ha ralentizado; se reinicia la señal del mismo directo.',{retry:true}));else throw Error('Segmento de vídeo demasiado largo.');return;}manifest=manifest.replace(/#EXT-X-TARGETDURATION:[0-9]+/,'#EXT-X-TARGETDURATION:5');if(live)manifest=adjustManifest(manifest,state.history);buffer=new TextEncoder().encode(manifest).buffer;}
     if(name.endsWith('.ts')){state.segments++;state.bytes+=buffer.byteLength;if(!live&&files.size<8)files.set(name,buffer);}
     if(live){enqueueUpload(state,name,buffer);}
     else if(name.endsWith('.m3u8'))files.set(name,buffer);
 }}))});
 state.v=new MediaStreamVideoTrackSource(captureTrack,{codec:'avc',bitrate:state.bitrate,keyFrameInterval:2,latencyMode:'realtime',...videoOptions,onEncodedPacket(){state.encodedFrames++;}},{frameRate:profile.fps});
 state.a=new MediaStreamAudioTrackSource(stream.getAudioTracks()[0],{codec:'aac',bitrate:96000,transform:{numberOfChannels:1,sampleRate:48000}});
 state.output.addVideoTrack(state.v,{frameRate:profile.fps});state.output.addAudioTrack(state.a);
 state.v.errorPromise.catch(e=>{if(active===state)stopEncode(e.message,{retry:true})});state.a.errorPromise.catch(e=>{if(active===state)stopEncode(e.message,{retry:true})});
 if(state.stopping||active!==state)return;await state.output.start();if(state.stopping||active!==state){try{await state.output.cancel()}catch{}return;}
 $('encoding').textContent=live?'Codificación activa. Mantén el iPhone desbloqueado.':'Codificando 10 segundos de prueba local…';
 state.measureAt=Date.now();state.lastFrameCount=state.encodedFrames;
 if(live){state.lastAck=Date.now();$('sendStatus').textContent=resume?'Reanudando el mismo directo…':'Enviando en '+state.profileLabel+'; espera la confirmación de YouTube.';startWatchdog(state);}
 else state.timer=setTimeout(()=>stopEncode(),10000);
 await holdScreen(state);
 }catch(e){if(active===state)await stopEncode(e.message||'No se pudo iniciar',{retry:!String(e.message).match(/cambió|terminó|caducada|no usa|cancelada/i)&&(resume||!String(e.message).match(/otra emisión|recibe señal/i))});}
}
async function stopEncode(error,{retry=true}={}){
 const s=active;if(!s||s.stopping)return;s.stopping=true;s.measureEnd=Date.now();clearTimeout(s.timer);clearInterval(s.watch);const interruptedLive=!!(error&&s.live&&preparedKey);if(error||s.live){s.fault=true;s.cancel.abort();}if(!error)cancelRetry();
 try{if(s.output?.state==='started'){if(error||s.live)await Promise.race([s.output.cancel(),sleep(5000)]);else{ s.v?.close();s.a?.close();await Promise.race([s.output.finalize(),sleep(5000)]);if(s.draining)await Promise.race([s.draining,sleep(5000)]);}}}catch(e){error=error||e.message;s.fault=true;}
 s.cancel.abort();s.queue.length=0;s.capture?.getTracks().forEach(t=>t.stop());try{await s.wake?.release()}catch{}s.key='';
 if(error){$('encoding').textContent='Señal interrumpida: '+String(error).slice(0,150);$('sendStatus').textContent=s.live?'Señal detenida: '+String(error).slice(0,120):'Sin envío a YouTube.';hasTest=s.live&&usableCamera();}
 else if(!s.live){hasTest=s.segments>=2&&s.encodedFrames>0;const elapsed=Math.max(1,((s.measureEnd||Date.now())-s.measureAt)/1000),fps=Math.round((s.encodedFrames-s.lastFrameCount)/elapsed);$('encoding').textContent=hasTest?(fps>=18?'Cámara y audio listos · '+s.profileLabel+' · '+fps+' fps medidos.':'Cámara lista, pero el iPhone solo generó '+fps+' fps. Comprueba la vista previa antes de emitir.'):'No se ha podido comprobar el vídeo. Repite la comprobación.';status(hasTest?'Cámara lista. Aún no estás emitiendo.':'Repite la comprobación de cámara.');window.__testFiles=s.files;}
 else{$('sendStatus').textContent='Envío detenido. El directo sigue abierto hasta que lo finalices.';}
 active=null;if(interruptedLive){autoResume=retry&&autoResume&&!document.hidden&&usableCamera();resumeNotice(String(error).slice(0,170)+(autoResume?' · Reintentando automáticamente…':' · Pulsa Reanudar el mismo directo.'));if(autoResume)scheduleRetry();}else if(s.live){if(preparedKey){cancelRetry();resumeNotice('Señal detenida. Puedes cambiar la calidad y reanudar el mismo directo, o finalizar en YouTube.');}else resetResume();}
 refreshButtons();youtube?.onStop();
}
$('test').onclick=()=>startEncode(false);$('go').onclick=()=>{if(preparedKey&&!preparedAutoStart)$('confirm').checked=true;if(interrupted)return manualResume();return startEncode(true);};$('end').onclick=()=>stopEncode();$('manualSend').onclick=()=>{if(preparedKey)return;$('sendPanel').hidden=false;$('sendPanel').open=true;};
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelRetry();if(active)stopEncode('El iPhone pasó a segundo plano. Vuelve a esta pantalla y pulsa Reanudar.',{retry:false});}else if(active)holdScreen(active);});
window.addEventListener('online',()=>{if(interrupted&&autoResume&&!active&&!retryTimer)scheduleRetry()});
setStats();refreshButtons();

youtube=setupYouTube({
 onPrepared({key,title,privacy,autoStart}){resetResume();try{const id=youtube?.eventId(),remembered=id&&sessionStorage.getItem('sonferrer-event-quality-'+id);if(remembered&&profiles[remembered]&&remembered!==profile.id)changeQuality(remembered);}catch{}preparedKey=key;preparedAutoStart=!!autoStart;$('key').value='';$('key').disabled=true;$('key').hidden=true;$('keyLabel').hidden=true;$('sendIntro').textContent='Enviarás vídeo y audio a «'+title+'» ('+({private:'privado',unlisted:'oculto',public:'público'}[privacy]||privacy)+'). Mantén esta pantalla abierta.';$('key').placeholder='Clave de este directo (obtenida de YouTube)';$('confirm').checked=false;$('confirmRow').hidden=!autoStart;$('confirmText').textContent='Autorizo enviar el vídeo y el audio a «'+title+'» ('+({private:'privado',unlisted:'oculto',public:'público'}[privacy]||privacy)+').'+(autoStart?' El directo puede comenzar automáticamente al enviar la señal.':'');$('sendSummary').textContent='4 · Enviar vídeo';$('go').textContent=autoStart?'Enviar vídeo (inicio automático posible)':'Enviar vídeo a YouTube';$('sendPanel').hidden=false;$('sendPanel').open=true;refreshButtons();},
 onClear(){resetResume();preparedKey='';preparedAutoStart=false;if(!active&&profile.id!=='hd')changeQuality('hd');$('confirmRow').hidden=false;$('sendPanel').hidden=true;$('sendPanel').open=false;$('key').value='';$('key').disabled=false;$('key').hidden=false;$('keyLabel').hidden=false;$('sendIntro').textContent='Crea una emisión privada con codificador HLS en YouTube Studio. Copia la clave HLS aquí y no la envíes por chat. Mantén esta página abierta y el iPhone en horizontal.';$('key').placeholder='Clave privada del directo';$('confirm').checked=false;$('confirmText').textContent='He preparado una emisión de prueba privada y autorizo el envío del vídeo y audio a mi canal.';$('sendSummary').textContent='Configuración manual avanzada (sin directo seleccionado)';$('go').textContent='Enviar prueba privada';refreshButtons();},
 onStop:()=>{cancelRetry();return stopEncode('')},isSending:()=>!!active?.live,localReady:()=>hasTest
});
refreshButtons();



