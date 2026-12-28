import {Output,PathedTarget,HlsOutputFormat,MpegTsOutputFormat,BufferTarget,NullTarget,MediaStreamVideoTrackSource,MediaStreamAudioTrackSource,canEncodeVideo,canEncodeAudio} from 'mediabunny';
import {setupYouTube} from './youtube.js';
import {registerAacEncoder} from '@mediabunny/aac-encoder';
const $=id=>document.getElementById(id);
const token=new URLSearchParams(location.hash.slice(1)).get('acceso')||sessionStorage.getItem('previewAccess')||'';
if(token){sessionStorage.setItem('previewAccess',token);history.replaceState(null,'',location.pathname)}
const canvas=$('canvas'),ctx=canvas.getContext('2d',{alpha:false}),video=$('video');
let youtube=null,preparedKey='';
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
 const data=await res.json();if(!Array.isArray(data.matches))throw Error('Datos inválidos');if(active&&score&&score!==demo&&!data.matches.some(m=>m.id===score.id))throw Error('Partido no disponible');matches=data.matches;const opts=$('match'),old=opts.value,existing=JSON.stringify(Array.from(opts.options).map(x=>[x.value,x.text])),next=JSON.stringify([['demo','Demostración (marcador de ejemplo)'],...matches.map(m=>[m.id,matchLabel(m)])]);
 if(existing!==next)opts.replaceChildren(new Option('Demostración (marcador de ejemplo)','demo'),...matches.map(m=>new Option(matchLabel(m),m.id)));
 // Never switch an active encoder or a manually selected match.
 opts.value=chooseMatch(matches,old,manualMatch,!!active,currentDate());
 lastSync=Date.now();setStats();$('sync').textContent='Marcador conectado · '+(score&&score!==demo?ownName(score)+' vs '+rivalName(score):'Abre o elige un partido en Estadísticas')+' · '+new Date().toLocaleTimeString('es-ES');
 }catch{$('sync').textContent='Marcador sin conexión. Se conserva el último resultado; reintentando…';}
}
let polling=false;async function poll(){if(!polling){polling=true;await sync();polling=false;}setTimeout(poll,2300)}poll();
function textFit(text,x,y,max,size,color,weight=700){ctx.font=weight+' '+size+'px system-ui';while(ctx.measureText(text).width>max&&size>15)ctx.font=weight+' '+(--size)+'px system-ui';ctx.fillStyle=color;ctx.fillText(text,x,y);}
function teamText(name,x,y,max,size){let text=String(name).toLocaleUpperCase('es-ES'),n=size;ctx.font='700 '+n+'px system-ui';while(ctx.measureText(text).width>max&&n>13)ctx.font='700 '+(--n)+'px system-ui';if(ctx.measureText(text).width>max){const letters=Array.from(text);while(letters.length&&ctx.measureText(letters.join('')+'…').width>max)letters.pop();text=letters.join('')+'…';}ctx.fillStyle='#fff';ctx.fillText(text,x,y);}
function draw(){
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
function refreshButtons(){const ready=!!stream&&!active;$('test').disabled=!ready;$('test').hidden=!ready||hasTest;$('go').disabled=!ready||!hasTest||((!preparedKey||preparedAutoStart)&&!$('confirm').checked)||!($('key').value.trim()||preparedKey)||!token||(preparedKey&&!score);$('end').disabled=!active||!active.live;$('camera').disabled=!!stream||!!active;$('camera').hidden=!!stream;$('stop').disabled=!stream||!!active;$('stop').hidden=!stream;$('match').disabled=!!active&&active.live;$('autoMatch').disabled=!!active;youtube?.controls();updateDock();}
$('confirm').onchange=refreshButtons;$('key').oninput=refreshButtons;
$('camera').onclick=async()=>{try{if(!navigator.mediaDevices?.getUserMedia)throw Error('El navegador no permite acceso a la cámara. Abre en Safari.');stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:25,max:30}},audio:{echoCancellation:false,noiseSuppression:false,channelCount:1}});video.srcObject=stream;await video.play();hasTest=false;status('Cámara activada. Vista previa local, todavía no estás emitiendo.');stream.getTracks().forEach(t=>t.onended=()=>{if(active)stopEncode('La cámara o el micrófono se han interrumpido.');});}catch(e){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;status('No se pudo activar: '+e.message)}refreshButtons();if(stream&&!active){status('Cámara activada. Comprobando vídeo y audio durante 10 segundos…');await startEncode(false);}};
$('stop').onclick=()=>{if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;hasTest=false;status('Cámara apagada. No se está emitiendo.');refreshButtons()};
async function checkEncoder(){
 if(!canvas.captureStream)throw Error('Este navegador no admite capturar la imagen con marcador. Prueba Safari actualizado.');
 const v=await canEncodeVideo('avc',{width:1280,height:720,bitrate:2500000}); let a=await canEncodeAudio('aac',{numberOfChannels:1,sampleRate:48000,bitrate:96000}); if(!a){registerAacEncoder();a=await canEncodeAudio('aac',{numberOfChannels:1,sampleRate:48000,bitrate:96000});}
 if(!v||!a)throw Error('Codificación no compatible: '+(!v?'H.264 ':'')+(!a?'AAC ':'')+'. Prueba Safari y comprueba la versión de iOS.');
}
async function pushFile(name,buffer,key){
 const type=name.endsWith('.ts')?'video/mp2t':'application/vnd.apple.mpegurl';let last='';for(let i=0;i<3;i++){try{const r=await fetch('/api/ingest/'+name,{method:'POST',headers:{authorization:'Bearer '+token,'X-YouTube-Key':key,'Content-Type':type},body:buffer,signal:AbortSignal.timeout(10000)});if(r.ok)return;last='YouTube: HTTP '+r.status;if(r.status<500&&r.status!==429)break;}catch{last='Conexión interrumpida';}await new Promise(r=>setTimeout(r,300*(i+1)));}throw Error(last||'Error de subida');
}
async function startEncode(live){
 if(active||!stream)return;
 if(live&&(!hasTest||!$('confirm').checked||!token))return;if(live&&preparedKey&&!score){status('Selecciona el partido antes de enviar el vídeo.');return;}
 const key=live?(preparedKey||$('key').value.trim()):'',prefix='m'+crypto.randomUUID().replaceAll('-',''),files=new Map();
 if(live&&!/^[a-zA-Z0-9_-]{8,160}$/.test(key)){status('Revisa la clave HLS.');return}
 if(live)$('key').value='';
 const state={live,stopping:false,segments:0,bytes:0,uploadedSegments:0,uploadedPlaylists:0,key,files,started:Date.now(),fault:false};
 active=state;refreshButtons();$('encoding').textContent='Comprobando codificadores…';
 try{
 if(live&&preparedKey)await youtube.verifyPreparedForSend();await checkEncoder();if(state.stopping||active!==state)return;if(!stream.getAudioTracks().length)throw Error('No hay micrófono disponible.');
 state.capture=canvas.captureStream(25);
 state.output=new Output({format:new HlsOutputFormat({segmentFormat:new MpegTsOutputFormat(),targetDuration:2,live:true,maxLiveSegmentCount:4,getPlaylistPath:()=>prefix+'.m3u8',getSegmentPath:info=>prefix+'-'+info.n+'.ts'}),target:new PathedTarget('',({path,isRoot})=>isRoot?new NullTarget():new BufferTarget({onFinalize:async buffer=>{
     if(state.fault)return;const name=String(path).split('/').pop();if(!name||!name.startsWith(prefix))return;
     if(name.endsWith('.m3u8')){let manifest=new TextDecoder().decode(buffer);if([...manifest.matchAll(/#EXTINF:([0-9.]+)/g)].some(v=>Number(v[1])>5))throw Error('Segmento demasiado largo. Reduce la carga del iPhone y reinicia.');manifest=manifest.replace(/#EXT-X-TARGETDURATION:[0-9]+/,'#EXT-X-TARGETDURATION:5');buffer=new TextEncoder().encode(manifest).buffer;}
     if(name.endsWith('.ts')){state.segments++;state.bytes+=buffer.byteLength;if(!live&&files.size<8)files.set(name,buffer);}
     if(live){await pushFile(name,buffer,state.key);if(name.endsWith('.ts'))state.uploadedSegments++;else if(name.endsWith('.m3u8'))state.uploadedPlaylists++;youtube?.markSending();$('sendStatus').textContent='YouTube ha aceptado '+state.uploadedSegments+' segmentos de vídeo y '+state.uploadedPlaylists+' listas · '+Math.round((Date.now()-state.started)/1000)+' s.';}
     else if(name.endsWith('.m3u8'))files.set(name,buffer);
 }}))});
 state.v=new MediaStreamVideoTrackSource(state.capture.getVideoTracks()[0],{codec:'avc',bitrate:2500000,keyFrameInterval:1,latencyMode:'realtime'},{frameRate:25});
 state.a=new MediaStreamAudioTrackSource(stream.getAudioTracks()[0],{codec:'aac',bitrate:96000,transform:{numberOfChannels:1,sampleRate:48000}});
 state.output.addVideoTrack(state.v,{frameRate:25});state.output.addAudioTrack(state.a);
 state.v.errorPromise.catch(e=>stopEncode(e.message));state.a.errorPromise.catch(e=>stopEncode(e.message));
 if(state.stopping||active!==state)return;await state.output.start();if(state.stopping||active!==state){try{await state.output.cancel()}catch{}return;}
 $('encoding').textContent=live?'Codificación activa. Mantén el iPhone desbloqueado.':'Codificando 10 segundos de prueba local…';
 if(live)$('sendStatus').textContent='Enviando; espera la vista previa de YouTube Studio.';
 else state.timer=setTimeout(()=>stopEncode(),10000);
 try{state.wake=await navigator.wakeLock?.request('screen')}catch{}
 }catch(e){await stopEncode(e.message||'No se pudo iniciar');}
}
async function stopEncode(error){
 const s=active;if(!s||s.stopping)return;s.stopping=true;clearTimeout(s.timer);if(error)s.fault=true;
 try{if(s.output?.state==='started'){if(error)await s.output.cancel();else{ s.v?.close();s.a?.close();await s.output.finalize();}}}catch(e){error=error||e.message;s.fault=true;}
 s.capture?.getTracks().forEach(t=>t.stop());try{await s.wake?.release()}catch{}
 s.key='';
 if(error){$('encoding').textContent='Prueba interrumpida: '+String(error).slice(0,150);$('sendStatus').textContent=s.live?'Señal detenida: '+String(error).slice(0,120):'Sin envío a YouTube.';hasTest=false;}
 else if(!s.live){hasTest=s.segments>=2;$('encoding').textContent=hasTest?'Cámara y audio listos. Puedes enviar el vídeo.':'No se ha podido comprobar el vídeo. Repite la comprobación.';status(hasTest?'Cámara lista. Aún no estás emitiendo.':'Repite la comprobación de cámara.');window.__testFiles=s.files;}
 else{$('sendStatus').textContent='Envío detenido. Finaliza el directo privado desde YouTube Studio si sigue abierto.';}
 active=null;refreshButtons();youtube?.onStop();
}
$('test').onclick=()=>startEncode(false);$('go').onclick=()=>{if(preparedKey&&!preparedAutoStart)$('confirm').checked=true;return startEncode(true);};$('end').onclick=()=>stopEncode();$('manualSend').onclick=()=>{if(preparedKey)return;$('sendPanel').hidden=false;$('sendPanel').open=true;};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stopEncode('La página ha pasado a segundo plano. Mantén la web visible.');});
setStats();refreshButtons();

youtube=setupYouTube({
 onPrepared({key,title,privacy,autoStart}){preparedKey=key;preparedAutoStart=!!autoStart;$('key').value='';$('key').disabled=true;$('key').hidden=true;$('keyLabel').hidden=true;$('sendIntro').textContent='Enviarás vídeo y audio a «'+title+'» ('+({private:'privado',unlisted:'oculto',public:'público'}[privacy]||privacy)+'). Mantén esta pantalla abierta.';$('key').placeholder='Clave de este directo (obtenida de YouTube)';$('confirm').checked=false;$('confirmRow').hidden=!autoStart;$('confirmText').textContent='Autorizo enviar el vídeo y el audio a «'+title+'» ('+({private:'privado',unlisted:'oculto',public:'público'}[privacy]||privacy)+').'+(autoStart?' El directo puede comenzar automáticamente al enviar la señal.':'');$('sendSummary').textContent='4 · Enviar vídeo';$('go').textContent=autoStart?'Enviar vídeo (inicio automático posible)':'Enviar vídeo a YouTube';$('sendPanel').hidden=false;$('sendPanel').open=true;refreshButtons();},
 onClear(){preparedKey='';preparedAutoStart=false;$('confirmRow').hidden=false;$('sendPanel').hidden=true;$('sendPanel').open=false;$('key').value='';$('key').disabled=false;$('key').hidden=false;$('keyLabel').hidden=false;$('sendIntro').textContent='Crea una emisión privada con codificador HLS en YouTube Studio. Copia la clave HLS aquí y no la envíes por chat. Mantén esta página abierta y el iPhone en horizontal.';$('key').placeholder='Clave privada del directo';$('confirm').checked=false;$('confirmText').textContent='He preparado una emisión de prueba privada y autorizo el envío del vídeo y audio a mi canal.';$('sendSummary').textContent='Configuración manual avanzada (sin directo seleccionado)';$('go').textContent='Enviar prueba privada';refreshButtons();},
 onStop:()=>stopEncode(''),isSending:()=>!!active?.live,localReady:()=>hasTest
});
refreshButtons();



