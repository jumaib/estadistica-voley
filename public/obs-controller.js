/* OBS controller: read-only projection of the current match, isolated from report storage. */
(() => {
  const ui=id=>document.getElementById(id);
  const el=ui('obsPanel'); if(!el)return;
  let controller='',matchId='',token='',busy=false,lastSent='',lastAck=0,notice=null,presentationEnd=0,seenCourtEvents=new Set(),swapQueue=[],visibleSwapKey='',highlight=null;
  let labelsDirty=false,activeLabels=null,startedPresentationId='',sentEventId='',presentationResult='';
  const animationInputs={ace:'obsAnimAce',kill:'obsAnimKill',block:'obsAnimBlock'},animationEnabled={ace:true,kill:true,block:true};
  try{const saved=JSON.parse(localStorage.getItem('sonferrer-obs-animations'));for(const k of Object.keys(animationInputs))if(typeof saved?.[k]==='boolean')animationEnabled[k]=saved[k];}catch{}
  for(const [kind,id] of Object.entries(animationInputs)){const input=ui(id);if(!input)continue;input.checked=animationEnabled[kind];input.onchange=()=>{animationEnabled[kind]=input.checked;try{localStorage.setItem('sonferrer-obs-animations',JSON.stringify(animationEnabled));}catch{}if(!input.checked&&highlight?.kind===kind)highlight=null;};}
  if(typeof window!=='undefined'){window.obsRecordHighlight=(id,kind,player)=>{if(!controller||matchId!==id||!animationEnabled[kind]||!Object.hasOwn(animationInputs,kind))return;const p=displayPlayer(player);highlight={id:crypto.randomUUID(),kind,at:Date.now(),player:p.number||p.name?p:null};};window.obsCancelHighlight=id=>{if(id===matchId)highlight=null;};}
  let obsModeOpen=false,savedPanelOpen=false,realVideoOpen=false,scoreSize=75,celebrationVolume=25;
  try{const saved=Number(localStorage.getItem('sonferrer-obs-size'));if(saved>=60&&saved<=120)scoreSize=Math.round(saved/5)*5;}catch{}
  if(ui('obsSize')){ui('obsSize').value=String(scoreSize);ui('obsSizeValue').textContent=scoreSize+' %';ui('obsSize').oninput=()=>{scoreSize=Math.max(60,Math.min(120,Math.round(Number(ui('obsSize').value)/5)*5));ui('obsSizeValue').textContent=scoreSize+' %';try{localStorage.setItem('sonferrer-obs-size',String(scoreSize));}catch{}};}
  try{const raw=localStorage.getItem('sonferrer-obs-celebration-volume'),saved=Number(raw);if(raw!==null&&Number.isFinite(saved)&&saved>=0&&saved<=100)celebrationVolume=Math.round(saved/5)*5;}catch{}
  if(ui('obsCelebrationVolume')){const field=ui('obsCelebrationVolume'),label=ui('obsCelebrationVolumeValue');field.value=String(celebrationVolume);label.textContent=celebrationVolume+' %';field.oninput=()=>{celebrationVolume=Math.max(0,Math.min(100,Math.round(Number(field.value)/5)*5));label.textContent=celebrationVolume+' %';try{localStorage.setItem('sonferrer-obs-celebration-volume',String(celebrationVolume));}catch{}};}
  const modePanel=ui('matchPanel'),modeAnchor=ui('obsPanelAnchor'),modePane=ui('obsModePane'),modeControls=ui('obsModeControls'),modeFrame=ui('obsModeFrame');
  function refreshModeFrame(force=false){if(!obsModeOpen||!modeFrame||realVideoOpen)return;modeFrame.setAttribute('referrerpolicy','no-referrer');modeFrame.setAttribute('title','Vista actual del marcador OBS');modeFrame.removeAttribute('allow');modeFrame.removeAttribute('allowfullscreen');const url=token?location.origin+'/obs?monitor=1#token='+token:'/api/obs/preview';if(force||modeFrame.getAttribute('src')!==url)modeFrame.setAttribute('src',url);}
  function closeObsMode(){if(!obsModeOpen)return;obsModeOpen=false;realVideoOpen=false;if(ui('obsBackPreview'))ui('obsBackPreview').hidden=true;modePanel.classList.remove('obs-mode-selected');modePane.hidden=true;modeFrame.setAttribute('src','about:blank');modeAnchor.after(el);el.open=savedPanelOpen;ui('obsStatsTab').setAttribute('aria-pressed','true');ui('obsModeTab').setAttribute('aria-pressed','false');}
  function openObsMode(){if(obsModeOpen||!modePanel.classList.contains('match-focus'))return;obsModeOpen=true;realVideoOpen=false;ui('obsVideoStatus').textContent='Vista de los gráficos OBS. Abre el vídeo solo si lo necesitas.';savedPanelOpen=el.open;modeControls.append(el);el.open=true;modePanel.classList.add('obs-mode-selected');modePane.hidden=false;ui('obsStatsTab').setAttribute('aria-pressed','false');ui('obsModeTab').setAttribute('aria-pressed','true');refreshModeFrame();}
  function videoId(value){const s=String(value||'').trim();if(/^[A-Za-z0-9_-]{11}$/.test(s))return s;try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)return '';const host=u.hostname.toLowerCase(),parts=u.pathname.split('/').filter(Boolean);let id='';if(host==='youtu.be')id=parts[0];else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(host)){if(u.pathname==='/watch')id=u.searchParams.get('v');else if(['live','embed','shorts'].includes(parts[0]))id=parts[1];}else if(host==='studio.youtube.com'&&parts[0]==='video')id=parts[1];return /^[A-Za-z0-9_-]{11}$/.test(id||'')?id:'';}catch{return '';}}
  function restoreVideoLink(){const field=ui('obsVideoLink');if(!field)return;try{field.value=sessionStorage.getItem('sonferrer-obs-video-'+current.id)||'';}catch{field.value='';}ui('obsOpenVideo').hidden=true;}
  function backToGraphics(){realVideoOpen=false;ui('obsBackPreview').hidden=true;ui('obsVideoStatus').textContent='Vista de los gráficos OBS. Puedes abrir el vídeo real cuando quieras.';refreshModeFrame(true);}
  function watchVideo(){if(!obsModeOpen)return;const id=videoId(ui('obsVideoLink').value);if(!id){ui('obsVideoStatus').textContent='Pega un enlace de YouTube válido, del directo concreto.';return;}try{sessionStorage.setItem('sonferrer-obs-video-'+current.id,'https://www.youtube.com/watch?v='+id);}catch{}realVideoOpen=true;modeFrame.setAttribute('title','Retransmisión real de YouTube');modeFrame.setAttribute('referrerpolicy','strict-origin-when-cross-origin');modeFrame.setAttribute('allow','autoplay; encrypted-media; picture-in-picture; fullscreen');modeFrame.setAttribute('allowfullscreen','');modeFrame.setAttribute('src','https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&mute=1&playsinline=1&rel=0');ui('obsBackPreview').hidden=false;ui('obsOpenVideo').href='https://www.youtube.com/watch?v='+id;ui('obsOpenVideo').hidden=false;ui('obsVideoStatus').textContent='Retransmisión real de YouTube (con retardo). Si no admite reproducción integrada, ábrela en YouTube.';}
  if(modePanel?.classList&&modeAnchor?.parentNode&&modePane&&modeControls&&modeFrame){ui('obsWatchVideo').onclick=watchVideo;ui('obsBackPreview').onclick=backToGraphics;restoreVideoLink();ui('obsStatsTab').onclick=closeObsMode;ui('obsModeTab').onclick=openObsMode;ui('focusMatch').addEventListener('click',()=>{if(!modePanel.classList.contains('match-focus'))closeObsMode();});if(typeof MutationObserver!=='undefined')new MutationObserver(()=>{if(!modePanel.classList.contains('match-focus'))closeObsMode();}).observe(modePanel,{attributes:true,attributeFilter:['class']});}
  const say=s=>{ui('obsStatus').textContent=s};
  const text=(s,n=120)=>String(s??'').trim().slice(0,n);
  const official={'cadete azul':'LORACAR CV SON FERRER','cadete a':'LORACAR CV SON FERRER','infantil azul':'LORACAR CV SON FERRER','infantil a':'LORACAR CV SON FERRER'};
  function defaults(){
    const category=text(current.category),key=category.toLowerCase().replace(/\s+/g,' ');
    return [official[key]||(category?(/son\s*ferrer/i.test(category)?category.toUpperCase():'CV SON FERRER · '+category.toUpperCase()):'CV SON FERRER'),text(current.rival).toLocaleUpperCase('es-ES')||'EQUIPO RIVAL'];
  }
  function savedLabels(){try{const v=JSON.parse(localStorage.getItem('sonferrer-obs-labels:'+current.id));if(Array.isArray(v)&&v.length===2&&v.every(s=>typeof s==='string'&&s.length<=120))return v;}catch{}return defaults();}
  function refreshFields(){if(labelsDirty)return;const [a,b]=controller&&current.id===matchId&&activeLabels?activeLabels:savedLabels();ui('obsHome').value=a;ui('obsAway').value=b;}
  function payload(m){
    const active=Math.max(0,Math.min(m.bestOf===3?2:4,+m.activeSet||0));
    const s=m.sets[active]||[0,0], wins=result();
    return {size:scoreSize,volume:celebrationVolume,home:text(ui('obsHome').value)||defaults()[0],away:text(ui('obsAway').value)||defaults()[1],points:s.map(x=>Math.max(0,Math.min(199,+x||0))),sets:wins,set:active+1,finished:m.status==='Finalizado',event:notice,highlight};
  }
  function displayPlayer(p){
    const number=/^\d{1,3}$/.test(String(p?.number??''))?String(p.number):'';
    const name=text(p?.name,60).split(/\s+/)[0];
    return {number,name};
  }
  function roster(m){return m.players.filter(p=>p.name||String(p.number??'')!=='').map(displayPlayer).filter(p=>p.number!==''||p.name);}
  function courtEventKey(e){return [e.kind,e.at,e.set,e.out?.pid,e.in?.pid].join('|');}
  function confirmedEvents(m){return (m.courtEvents||[]).filter(e=>['substitution','libero'].includes(e.kind)&&e.out&&e.in);}
  function event(kind,players,out=[],incoming=[]){return {id:crypto.randomUUID(),kind,at:Date.now(),players,out,in:incoming};}
  async function api(path,method,body={}){
    const r=await fetch('/api/obs/'+path,{method,headers:{'Content-Type':'application/json','X-SonFerrer-Request':'1'},body:JSON.stringify(body),credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(7000)});
    if(!r.ok){const e=new Error('OBS '+r.status);e.code=r.status;throw e;}return await r.json();
  }
  async function getLink(){if(!token){const x=await api('config','POST');token=x.token;refreshModeFrame(true);}return location.origin+'/obs#token='+token;}
  async function copyLink(){try{const url=await getLink();ui('obsLink').value=url;ui('obsLink').hidden=false;try{await navigator.clipboard.writeText(url);say('Enlace privado copiado. Pégalo en una fuente Navegador de OBS.');}catch{ui('obsLink').focus();ui('obsLink').select();say('Copia este enlace privado y pégalo en OBS.');}}catch{say('No se pudo obtener el enlace. Comprueba tu conexión.');}}
  function updateProgress(){
    const nodes=[ui('obsProgress'),ui('obsProgressPanel')].filter(Boolean);let message='';
    if(controller&&current.id===matchId){
      if(notice?.kind==='presentation'&&Date.now()<presentationEnd){const index=Math.min(notice.players.length-1,Math.floor(Math.max(0,Date.now()-notice.at)/4300)),p=notice.players[index],left=Math.ceil((presentationEnd-Date.now())/1000);message=(sentEventId===notice.id?'Presentando':'Enviando presentación')+' · '+(index+1)+'/'+notice.players.length+' · '+(p.name||'Dorsal '+(p.number||'–'))+' · quedan '+left+' s';}
      else if(startedPresentationId&&Date.now()>=presentationEnd&&!presentationResult){presentationResult=sentEventId===startedPresentationId?'✓ Presentación terminada':'Presentación sin confirmar; comprueba la conexión.';}
      if(!message)message=presentationResult;
    }
    for(const node of nodes){node.hidden=!message;if(node.textContent!==message)node.textContent=message;}
  }
  function buttons(){
    const active=!!controller&&current.id===matchId;
    ui('obsPresent').disabled=!active||!current.players.length;
    ui('obsStop').disabled=!controller;ui('obsActivate').textContent=active?'Partido conectado ✓':'Usar partido abierto';
    ui('obsActivate').disabled=active;
  }
  ui('obsHome').oninput=ui('obsAway').oninput=()=>{labelsDirty=true;if(controller&&current.id===matchId)activeLabels=[ui('obsHome').value,ui('obsAway').value];try{localStorage.setItem('sonferrer-obs-labels:'+current.id,JSON.stringify([ui('obsHome').value,ui('obsAway').value]));}catch{}};
  ui('obsCopy').onclick=copyLink;
  ui('obsActivate').onclick=async()=>{
    if(busy)return;
    if(!text(current.rival)){say('Abre primero un partido con rival.');return;}
    if(controller&&matchId!==current.id&&!confirm('¿Cambiar el partido que se muestra en OBS?'))return;
    if(!controller&&!confirm('¿Mostrar este partido en el marcador OBS? No inicia ninguna emisión en YouTube.'))return;
    busy=true;const m=current;
    try{notice=null;highlight=null;presentationEnd=0;startedPresentationId='';sentEventId='';presentationResult='';const data=payload(m);const x=await api('activate','POST',{data});
      token=x.token;refreshModeFrame(true);controller=x.controller;matchId=m.id;activeLabels=[data.home,data.away];seenCourtEvents=new Set(confirmedEvents(m).map(courtEventKey));swapQueue=[];visibleSwapKey='';lastSent=JSON.stringify(data);lastAck=Date.now();labelsDirty=false;
      say('Partido conectado al marcador de OBS.');buttons();
    }catch{say('No se pudo conectar. Reintenta con internet.');}finally{busy=false;}
  };
  ui('obsPresent').onclick=()=>{
    if(!controller||matchId!==current.id)return;
    const players=roster(current);if(!players.length){say('No hay dorsales que presentar.');return;}
    visibleSwapKey='';notice=event('presentation',players.slice(0,100));presentationEnd=notice.at+notice.players.length*4300;startedPresentationId=notice.id;sentEventId='';presentationResult='';say('Presentación del equipo preparada.');lastSent='';updateProgress();
  };
  ui('obsCancelPresentation').onclick=()=>{notice=null;visibleSwapKey='';presentationEnd=0;startedPresentationId='';presentationResult='Presentación ocultada.';lastSent='';say('Presentación ocultada.');updateProgress();};
  ui('obsStop').onclick=async()=>{
    if(!controller||busy)return;busy=true;
    try{await api('stop','POST',{controller});controller='';matchId='';activeLabels=null;notice=null;highlight=null;seenCourtEvents.clear();swapQueue=[];visibleSwapKey='';presentationEnd=0;lastSent='';say('Marcador desconectado. No afecta al directo ni a los informes.');buttons();}catch(e){if(e.code===409){controller='';matchId='';buttons();say('El marcador se controla desde otro dispositivo.');}else say('Sin conexión. No se pudo ocultar el marcador.');}finally{busy=false;}
  };
  let shownId='';
  async function tick(){
    if(typeof current==='undefined')return;
    updateProgress();
    if(shownId!==current.id){if(realVideoOpen)backToGraphics();shownId=current.id;restoreVideoLink();labelsDirty=false;refreshFields();buttons();}
    if(!controller||busy)return;
    if(current.id!==matchId){say('OBS conserva el último marcador. Pulsa «Usar partido abierto» para cambiarlo.');return;}
    let now=Date.now();if(highlight&&now-highlight.at>=(highlight.kind==='block'?5200:3500))highlight=null;const confirmed=confirmedEvents(current),keys=new Set(confirmed.map(courtEventKey));
    swapQueue=swapQueue.filter(e=>keys.has(courtEventKey(e))&&now-Date.parse(e.at)<30000);
    if(visibleSwapKey&&!keys.has(visibleSwapKey)){notice=null;visibleSwapKey='';}
    for(const entry of confirmed){const k=courtEventKey(entry);if(seenCourtEvents.has(k))continue;seenCourtEvents.add(k);const age=now-Date.parse(entry.at);if(age>=-3000&&age<15000)swapQueue.push(entry);}
    if(notice&&now>notice.at+(notice.kind==='presentation'?notice.players.length*4300+1000:Math.max(notice.out.length,notice.in.length)*3500+1000)){notice=null;visibleSwapKey='';}
    // Only persisted, confirmed changes create an announcement. Initial lineup
    // and pending ticks never touch the scoreboard event channel.
    if(!notice&&swapQueue.length&&now>=presentationEnd){
      const swap=swapQueue.shift(),out=displayPlayer(swap.out),incoming=displayPlayer(swap.in);
      if((out.number||out.name)&&(incoming.number||incoming.name)){notice=event(swap.kind,[],[out],[incoming]);visibleSwapKey=courtEventKey(swap);}
    }
    const data=payload(current),serialized=JSON.stringify(data);
    if(serialized===lastSent&&now-lastAck<9000)return;
    busy=true;
    try{await api('state','PUT',{controller,data});lastAck=Date.now();lastSent=serialized;if(data.event?.kind==='presentation')sentEventId=data.event.id;updateProgress();say(notice?.kind==='presentation'?'Presentación en OBS.':'Marcador OBS sincronizado.');}
    catch(e){if(e.code===409){controller='';matchId='';notice=null;highlight=null;buttons();say('Otro dispositivo ha tomado el control de OBS.');}else say('OBS sin conexión. Reintentando…');}finally{busy=false;}
  }
  refreshFields();buttons();setInterval(()=>{try{void tick().catch(()=>say('Reintentando sincronización de OBS…'));}catch{}},450);
})();
