/* OBS controller: read-only projection of the current match, isolated from report storage. */
(() => {
  const ui=id=>document.getElementById(id);
  const el=ui('obsPanel'); if(!el)return;
  let controller='',matchId='',token='',busy=false,lastSent='',lastAck=0,notice=null,presentationEnd=0,seenCourtEvents=new Set(),swapQueue=[],visibleSwapKey='',highlight=null;
  let labelsDirty=false,activeLabels=null,labelsKey='',localLabelOverrides=new Map(),startedPresentationId='',sentEventId='',presentationResult='';
  const PRESENTATION_MS=5400,VICTORY_MS=10000,swapPose=new Map();let privateRoster=[],personalizationLoaded=false,convocationKey='',convocation=new Set(),coachIncluded=true;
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
  function openObsMode(){if(obsModeOpen||!modePanel.classList.contains('match-focus'))return;refreshFields();obsModeOpen=true;realVideoOpen=false;ui('obsVideoStatus').textContent='Vista de los gráficos OBS. Abre el vídeo solo si lo necesitas.';savedPanelOpen=el.open;modeControls.append(el);el.open=true;modePanel.classList.add('obs-mode-selected');modePane.hidden=false;ui('obsStatsTab').setAttribute('aria-pressed','false');ui('obsModeTab').setAttribute('aria-pressed','true');refreshModeFrame();}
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
  function labelOverrides(){if(localLabelOverrides.has(current.id))return {...localLabelOverrides.get(current.id)};try{const v=JSON.parse(localStorage.getItem('sonferrer-obs-labels:'+current.id));const good=s=>typeof s==='string'&&s.length<=120&&s.trim();if(Array.isArray(v)&&v.length===2&&v.every(good)){const d=defaults();return { ...(v[0]!=='CV SON FERRER'&&v[0]!==d[0]?{home:v[0]}:{}), ...(v[1]!=='EQUIPO RIVAL'&&v[1]!==d[1]?{away:v[1]}:{})};}if(v&&typeof v==='object'&&!Array.isArray(v))return { ...(good(v.home)?{home:v.home}:{}), ...(good(v.away)?{away:v.away}:{})};}catch{}return {}; }
  function savedLabels(){const d=defaults(),v=labelOverrides();return [v.home||d[0],v.away||d[1]];}
  function refreshFields(force=false){const key=JSON.stringify([current.id,...defaults()]);if(!force&&labelsKey===key)return;labelsKey=key;labelsDirty=false;const [a,b]=savedLabels();ui('obsHome').value=a;ui('obsAway').value=b;if(controller&&current.id===matchId)activeLabels=[a,b];}
  function payload(m){
    refreshFields();const active=Math.max(0,Math.min(m.bestOf===3?2:4,+m.activeSet||0));
    const s=m.sets[active]||[0,0], wins=result();
    return {...(teamKey(m.category)==='infantil'?{team:'infantil'}:{}),size:scoreSize,volume:celebrationVolume,home:text(ui('obsHome').value)||defaults()[0],away:text(ui('obsAway').value)||defaults()[1],points:s.map(x=>Math.max(0,Math.min(199,+x||0))),sets:wins,set:active+1,finished:m.status==='Finalizado',event:notice,highlight};
  }
  const normalized=v=>text(v,80).toLocaleLowerCase('es-ES').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
  function teamKey(category=current?.category){const key=normalized(category);return ['cadete azul','cadete a'].includes(key)?'cadete':['infantil azul','infantil a'].includes(key)?'infantil':'';}
  function teamRoster(team=teamKey()){return privateRoster.filter(r=>team&&(r.team||'cadete')===team);}
  function privateMatch(p){
    const team=teamKey();if(!team)return null;
    const name=normalized(p?.name);if(!name)return null;
    return teamRoster(team).find(r=>!r.coach&&[r.name,...(r.aliases||[])].some(a=>normalized(a)===name)&&(team!=='infantil'||!String(p?.number??'')||String(p.number)===String(r.number)))||null;
  }
  function displayPlayer(p){
    const number=/^\d{1,3}$/.test(String(p?.number??''))?String(p.number):'';
    const match=privateMatch(p);
    if(match){const result={number:number||match.number||'',name:text(match.name,60)};if(match.available&&match.id)result.avatar=match.id;return result;}
    const name=text(p?.name,60).split(/\s+/)[0];
    return {number,name};
  }
  function sourcePlayers(m){return (m.players||[]).filter(p=>p.name||String(p.number??'')!=='');}
  function playerKey(p){return String(p.pid||[p.number,p.name].join('|'));}
  function attendanceDefault(p){const r=privateMatch(p);return !r||(!r.guest&&r.available&&!r.defaultExcluded);}
  function attendanceStorageKey(){return 'sonferrer-obs-convocatoria:'+current.id;}
  function coach(){return teamRoster().find(p=>p.coach&&p.available)||null;}
  function updateAttendanceLabel(){
    const node=ui('obsConvocationSummary');if(node)node.textContent='Convocatoria · '+sourcePlayers(current).filter(p=>convocation.has(playerKey(p))).length+' jugadoras'+(coach()&&coachIncluded?(teamKey()==='infantil'?' + entrenadora':' + entrenador'):'');
  }
  function saveAttendance(){try{localStorage.setItem(attendanceStorageKey(),JSON.stringify({players:[...convocation],coach:coachIncluded}));}catch{}updateAttendanceLabel();buttons();}
  function renderAttendance(force=false){
    const container=ui('obsConvocationList');if(!container)return;
    if(teamKey()&&!personalizationLoaded){container.textContent='Pulsa «Usar partido abierto» para cargar las figuras y las convocadas.';return;}
    const players=sourcePlayers(current),signature=JSON.stringify([current.id,players.map(p=>[playerKey(p),p.number,p.name]),privateRoster.length,privateRoster.map(r=>[r.id,r.available,r.guest,r.defaultExcluded])]);
    if(!force&&signature===convocationKey)return;convocationKey=signature;
    let saved;try{saved=JSON.parse(localStorage.getItem(attendanceStorageKey()));}catch{}
    convocation=new Set(players.filter(p=>Array.isArray(saved?.players)?saved.players.includes(playerKey(p)):attendanceDefault(p)).map(playerKey));
    coachIncluded=typeof saved?.coach==='boolean'?saved.coach:true;
    container.replaceChildren();
    for(const p of players){
      const label=document.createElement('label'),cb=document.createElement('input'),name=document.createElement('span'),r=privateMatch(p),d=displayPlayer(p);
      cb.type='checkbox';cb.checked=convocation.has(playerKey(p));cb.onchange=()=>{if(cb.checked)convocation.add(playerKey(p));else convocation.delete(playerKey(p));saveAttendance();};
      name.textContent=(d.number?d.number+' · ':'')+(d.name||'Jugadora')+(r?.guest?' (refuerzo)':r&&!r.available?' (sin figura)':r?.defaultExcluded?' (no convocada por defecto)':'');label.append(cb,name);container.append(label);
    }
    const trainer=coach();
    if(trainer){const label=document.createElement('label'),cb=document.createElement('input'),span=document.createElement('span');cb.type='checkbox';cb.checked=coachIncluded;span.textContent=trainer.name+(teamKey()==='infantil'?' · Entrenadora':' · Entrenador');cb.onchange=()=>{coachIncluded=cb.checked;saveAttendance();};label.append(cb,span);container.append(label);}
    updateAttendanceLabel();
  }
  function acceptRoster(x){
    if(!Array.isArray(x?.roster))return;
    privateRoster=x.roster;personalizationLoaded=true;renderAttendance(true);buttons();
  }
  function roster(m){
    if(ui('obsConvocationList'))renderAttendance();
    const players=sourcePlayers(m).filter(p=>!ui('obsConvocationList')||convocation.has(playerKey(p))).map(displayPlayer).filter(p=>p.number!==''||p.name);
    const trainer=coach();if(trainer&&coachIncluded&&players.length)players.push({number:'',name:trainer.name,avatar:trainer.id});
    return players;
  }
  function courtEventKey(e){return [e.kind,e.at,e.set,e.out?.pid,e.in?.pid].join('|');}
  function confirmedEvents(m){return (m.courtEvents||[]).filter(e=>['substitution','libero'].includes(e.kind)&&e.out&&e.in);}
  function alternatingPose(p){if(!p.avatar)return p;const pose=swapPose.get(p.avatar)===1?2:1;swapPose.set(p.avatar,pose);return {...p,pose};}
  function event(kind,players,out=[],incoming=[]){if(kind==='substitution'||kind==='libero'){out=out.map(alternatingPose);incoming=incoming.map(alternatingPose);}return {id:crypto.randomUUID(),kind,at:Date.now(),players,out,in:incoming};}
  function canVictory(){if(!controller||matchId!==current.id||current.status!=='Finalizado')return false;const wins=result();return wins[0]>wins[1];}
  function eventDuration(e){return e.kind==='presentation'?e.players.length*PRESENTATION_MS:e.kind==='victory'?VICTORY_MS:Math.max(1,e.out.length,e.in.length)*3500;}
  async function api(path,method,body={}){
    const r=await fetch('/api/obs/'+path,{method,headers:{'Content-Type':'application/json','X-SonFerrer-Request':'1'},body:JSON.stringify(body),credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(7000)});
    if(!r.ok){const e=new Error('OBS '+r.status);e.code=r.status;throw e;}return await r.json();
  }
  async function getLink(){if(!token){const x=await api('config','POST');token=x.token;acceptRoster(x);refreshModeFrame(true);}return location.origin+'/obs#token='+token;}
  async function copyLink(){try{const url=await getLink();ui('obsLink').value=url;ui('obsLink').hidden=false;try{await navigator.clipboard.writeText(url);say('Enlace privado copiado. Pégalo en una fuente Navegador de OBS.');}catch{ui('obsLink').focus();ui('obsLink').select();say('Copia este enlace privado y pégalo en OBS.');}}catch{say('No se pudo obtener el enlace. Comprueba tu conexión.');}}
  function updateProgress(){
    const nodes=[ui('obsProgress'),ui('obsProgressPanel')].filter(Boolean);let message='';
    if(controller&&current.id===matchId){
      if(notice?.kind==='presentation'&&Date.now()<presentationEnd){const index=Math.min(notice.players.length-1,Math.floor(Math.max(0,Date.now()-notice.at)/PRESENTATION_MS)),p=notice.players[index],left=Math.ceil((presentationEnd-Date.now())/1000);message=(sentEventId===notice.id?'Presentando':'Enviando presentación')+' · '+(index+1)+'/'+notice.players.length+' · '+(p.name||'Dorsal '+(p.number||'–'))+' · quedan '+left+' s';}
      else if(startedPresentationId&&Date.now()>=presentationEnd&&!presentationResult){presentationResult=sentEventId===startedPresentationId?'✓ Presentación terminada':'Presentación sin confirmar; comprueba la conexión.';}
      if(!message)message=presentationResult;
    }
    for(const node of nodes){node.hidden=!message;if(node.textContent!==message)node.textContent=message;}
  }
  function buttons(){
    const active=!!controller&&current.id===matchId;
    ui('obsPresent').disabled=!active||!current.players.length||!!ui('obsConvocationList')&&convocation.size===0;
    if(ui('obsVictory'))ui('obsVictory').disabled=!canVictory();
    ui('obsStop').disabled=!controller;ui('obsActivate').textContent=active?'Partido conectado ✓':'Usar partido abierto';
    ui('obsActivate').disabled=active;
  }
  for(const [id,side] of [['obsHome','home'],['obsAway','away']])ui(id).oninput=()=>{const value=text(ui(id).value),v=labelOverrides();if(value)v[side]=value;else delete v[side];labelsDirty=true;labelsKey=JSON.stringify([current.id,...defaults()]);localLabelOverrides.set(current.id,{...v});try{localStorage.setItem('sonferrer-obs-labels:'+current.id,JSON.stringify(v));}catch{}if(controller&&current.id===matchId)activeLabels=[ui('obsHome').value,ui('obsAway').value];};
  ui('obsCopy').onclick=copyLink;
  ui('obsActivate').onclick=async()=>{
    if(busy)return;
    if(!text(current.rival)){say('Abre primero un partido con rival.');return;}
    if(controller&&matchId!==current.id&&!confirm('¿Cambiar el partido que se muestra en OBS?'))return;
    if(!controller&&!confirm('¿Mostrar este partido en el marcador OBS? No inicia ninguna emisión en YouTube.'))return;
    busy=true;const m=current;refreshFields(true);
    try{notice=null;highlight=null;presentationEnd=0;startedPresentationId='';sentEventId='';presentationResult='';const data=payload(m);const x=await api('activate','POST',{data});
      token=x.token;controller=x.controller;matchId=m.id;if(testActive){testActive=false;showTestUI(false);}acceptRoster(x);refreshModeFrame(true);activeLabels=[data.home,data.away];seenCourtEvents=new Set(confirmedEvents(m).map(courtEventKey));swapQueue=[];visibleSwapKey='';lastSent=JSON.stringify(data);lastAck=Date.now();labelsDirty=false;
      say('Partido conectado al marcador de OBS.');buttons();
    }catch{say('No se pudo conectar. Reintenta con internet.');}finally{busy=false;}
  };
  ui('obsPresent').onclick=()=>{
    if(!controller||matchId!==current.id)return;
    const players=roster(current);if(!players.length){say('No hay dorsales que presentar.');return;}
    visibleSwapKey='';notice=event('presentation',players.slice(0,100));presentationEnd=notice.at+notice.players.length*PRESENTATION_MS;startedPresentationId=notice.id;sentEventId='';presentationResult='';say('Presentación del equipo preparada.');lastSent='';updateProgress();
  };
  if(ui('obsVictory'))ui('obsVictory').onclick=()=>{
    if(!canVictory())return;
    const players=roster(current).filter(p=>p.avatar!=='coach'&&p.avatar!=='inf-coach');
    if(!players.length){say('Selecciona las jugadoras convocadas.');return;}
    highlight=null;visibleSwapKey='';presentationEnd=0;startedPresentationId='';presentationResult='';notice=event('victory',players.slice(0,30));lastSent='';say('Celebración de victoria enviada a OBS.');
  };
  ui('obsCancelPresentation').onclick=()=>{notice=null;visibleSwapKey='';presentationEnd=0;startedPresentationId='';presentationResult='Presentación ocultada.';lastSent='';say('Presentación ocultada.');updateProgress();};
  ui('obsStop').onclick=async()=>{
    if(testActive){await stopTest();return;}
    if(!controller||busy)return;busy=true;
    try{await api('stop','POST',{controller});controller='';matchId='';activeLabels=null;notice=null;highlight=null;seenCourtEvents.clear();swapQueue=[];visibleSwapKey='';presentationEnd=0;lastSent='';say('Marcador desconectado. No afecta al directo ni a los informes.');buttons();}catch(e){if(e.code===409){controller='';matchId='';buttons();say('El marcador se controla desde otro dispositivo.');}else say('Sin conexión. No se pudo ocultar el marcador.');}finally{busy=false;}
  };
  // Dedicated ephemeral OBS test: never enters db.matches, save(), sync or reports.
  let testActive=false,testPoints=[0,0],testSet=1,testSets=[0,0],testSent='',testAck=0;
  const testSay=s=>{const el=ui('obsTestStatus');if(el)el.textContent=s;};
  function showTestUI(active){
    const controls=ui('obsTestControls');if(!controls)return;
    controls.hidden=!active;ui('obsTestStart').disabled=active;ui('obsTestStop').disabled=!active;if(ui('obsTestCategory'))ui('obsTestCategory').disabled=active;
    if(!active)testSay('Sin prueba activa.');
  }
  function testPlayer(row){return row?{number:String(row.number||''),name:text(row.name,60),...(row.id&&row.available?{avatar:row.id}:{})}:null;}
  function selectedTestTeam(){return ui('obsTestCategory')?.value==='infantil'?'infantil':'cadete';}
  function testRoster(){return teamRoster(selectedTestTeam());}
  function testAvailable(){return testRoster().filter(p=>p.available&&!p.coach);}
  let testConvocation=new Set();
  function testAttendance(){
    const node=ui('obsTestConvocationList');if(!node)return;node.replaceChildren();
    testConvocation=new Set(testRoster().filter(p=>p.available&&!p.guest&&!p.defaultExcluded).map(p=>p.id));
    const refresh=()=>{const sum=ui('obsTestConvocationSummary');if(sum)sum.textContent='Convocatoria de prueba · '+testRoster().filter(p=>!p.coach&&testConvocation.has(p.id)).length+' jugadoras'+(testConvocation.has('coach')?' + entrenador':testConvocation.has('inf-coach')?' + entrenadora':'');};
    for(const p of testRoster()){const label=document.createElement('label'),cb=document.createElement('input'),span=document.createElement('span');cb.type='checkbox';cb.checked=testConvocation.has(p.id);cb.onchange=()=>{if(cb.checked)testConvocation.add(p.id);else testConvocation.delete(p.id);refresh();};span.textContent=(p.number?p.number+' · ':'')+p.name+(p.guest?' (refuerzo)':p.coach?(selectedTestTeam()==='infantil'?' · Entrenadora':' · Entrenador'):!p.available?' (sin figura)':'');label.append(cb,span);node.append(label);}
    refresh();
  }
  function testSelected(includeCoach){return testRoster().filter(p=>testConvocation.has(p.id)&&(includeCoach||!p.coach)).map(testPlayer).filter(Boolean);}

  function testOptionFill(){
    const available=testAvailable();for(const id of ['obsTestPlayer','obsTestOut','obsTestIn']){
      const select=ui(id);if(!select)continue;select.replaceChildren();for(const p of available){const option=document.createElement('option');option.value=p.id;option.textContent=(p.number?p.number+' · ':'')+p.name;select.append(option);}select.value=available[id==='obsTestIn'&&available.length>1?1:0]?.id||'';
    }
  }
  const getTestPlayer=(id)=>testPlayer(testAvailable().find(p=>p.id===ui(id)?.value));
  function testScoreUI(){if(ui('obsTestScore'))ui('obsTestScore').textContent='SET '+testSet+' · '+testPoints[0]+' – '+testPoints[1]+' · Sets '+testSets.join(' – ');}
  function testPayload(){const infantil=selectedTestTeam()==='infantil';return {...(infantil?{team:'infantil'}:{}),size:scoreSize,volume:celebrationVolume,home:infantil?'PRUEBA INFANTIL · LORACAR CV SON FERRER':'PRUEBA · LORACAR CV SON FERRER',away:'EQUIPO RIVAL DE PRUEBA',points:[...testPoints],sets:[...testSets],set:testSet,finished:false,event:notice,highlight};}
  function testReset(){testPoints=[0,0];testSets=[0,0];testSet=1;highlight=null;notice=null;testSent='';testScoreUI();}
  function testEndLocal(){testActive=false;showTestUI(false);testReset();}
  async function startTest(){
    if(busy||testActive)return;
    if(!confirm('¿Activar prueba OBS? Sustituye el marcador visible en OBS pero no inicia YouTube, no crea partidos y no guarda estadísticas.'))return;
    busy=true;try{
      testReset();notice=null;highlight=null;
      const x=await api('activate','POST',{data:testPayload()});
      token=x.token;controller=x.controller;matchId='__obs-test__';acceptRoster(x);testActive=true;
      testSent=JSON.stringify(testPayload());testAck=Date.now();seenCourtEvents.clear();swapQueue=[];visibleSwapKey='';presentationEnd=0;startedPresentationId='';presentationResult='';
      testOptionFill();testAttendance();showTestUI(true);testSay('Prueba conectada. Puedes iniciar una emisión privada desde OBS.');buttons();
    }catch{testSay('No se pudo activar la prueba. Comprueba internet.');}finally{busy=false;}
  }
  async function stopTest(){
    if(!testActive||busy)return;busy=true;
    try{await api('stop','POST',{controller});controller='';matchId='';notice=null;highlight=null;testEndLocal();buttons();testSay('Prueba finalizada; no se ha creado ningún partido.');}
    catch(e){if(e.code===409){controller='';matchId='';testEndLocal();buttons();testSay('Otro dispositivo controla ahora OBS.');}else testSay('Sin conexión; no se ha podido ocultar la prueba.');}finally{busy=false;}
  }
  function testAction(kind){
    if(!testActive)return;
    const player=getTestPlayer('obsTestPlayer');if(!player){testSay('Elige una jugadora.');return;}
    const testVariantInput={ace:'obsTestAceVariant',kill:'obsTestKillVariant',block:'obsTestBlockVariant'};const testVariants={ace:['rocket','target','tornado'],kill:['hulk','meteor','gold'],block:['wall','shield','shutter']};const chosen=ui(testVariantInput[kind])?.value;const variant=testVariants[kind]?.includes(chosen)?chosen:null;
    testPoints[0]=Math.min(199,testPoints[0]+1);notice=null;highlight={id:crypto.randomUUID(),kind,at:Date.now(),player,...(variant?{variant}:{})};testSent='';testScoreUI();testSay('Acción de prueba enviada: '+kind);
  }
  async function tickTest(){
    if(!testActive||!controller||busy)return;
    const now=Date.now();if(highlight&&now-highlight.at>=5400)highlight=null;
    if(notice&&now>=notice.at+eventDuration(notice)+1000)notice=null;
    const data=testPayload(),serialized=JSON.stringify(data);if(serialized===testSent&&now-testAck<9000)return;
    busy=true;try{await api('state','PUT',{controller,data});testSent=serialized;testAck=Date.now();testSay('Prueba OBS sincronizada · sin estadísticas guardadas.');}
    catch(e){if(e.code===409){controller='';matchId='';testEndLocal();buttons();testSay('Otro dispositivo controla ahora OBS.');}else testSay('OBS sin conexión. Reintentando…');}finally{busy=false;}
  }
  if(ui('obsTestPanel')){
    ui('obsTestStart').onclick=startTest;ui('obsTestStop').onclick=stopTest;
    ui('obsTestCopy').onclick=async()=>{try{const url=await getLink();const field=ui('obsTestLink');field.hidden=false;field.value=url;try{await navigator.clipboard.writeText(url);testSay('Enlace privado copiado.');}catch{field.focus();field.select();testSay('Copia este enlace privado en OBS.');}}catch{testSay('No se puede obtener el enlace.');}};
    ui('obsTestHome').onclick=()=>{if(testActive){testPoints[0]=Math.min(199,testPoints[0]+1);testScoreUI();}};
    ui('obsTestAway').onclick=()=>{if(testActive){testPoints[1]=Math.min(199,testPoints[1]+1);testScoreUI();}};
    ui('obsTestReset').onclick=()=>{if(testActive)testReset();};
    ui('obsTestNextSet').onclick=()=>{if(testActive&&testSet<5){if(testPoints[0]>testPoints[1])testSets[0]++;else if(testPoints[1]>testPoints[0])testSets[1]++;testSet++;testPoints=[0,0];notice=null;highlight=null;testScoreUI();}};
    for(const [id,kind] of [['obsTestAce','ace'],['obsTestKill','kill'],['obsTestBlock','block']])ui(id).onclick=()=>testAction(kind);
    ui('obsTestSwap').onclick=()=>{if(!testActive)return;const out=getTestPlayer('obsTestOut'),incoming=getTestPlayer('obsTestIn');if(!out||!incoming||out.avatar===incoming.avatar){testSay('Selecciona dos jugadoras diferentes.');return;}highlight=null;notice=event('substitution',[],[out],[incoming]);testSent='';testSay('Cambio de prueba preparado.');};
    ui('obsTestPresent').onclick=()=>{if(!testActive)return;const players=testSelected(true);if(!players.length){testSay('No hay figuras cargadas.');return;}highlight=null;notice=event('presentation',players);testSent='';testSay('Presentación de prueba preparada.');};
    if(ui('obsTestVictory'))ui('obsTestVictory').onclick=()=>{if(!testActive)return;const players=testSelected(false);if(!players.length){testSay('No hay figuras cargadas.');return;}highlight=null;notice=event('victory',players);testSent='';testSay('Celebración de victoria de prueba preparada.');};
    ui('obsTestHide').onclick=()=>{if(testActive){notice=null;highlight=null;testSent='';}};
    ui('obsTestVolume').value=String(celebrationVolume);ui('obsTestVolumeValue').textContent=celebrationVolume+' %';
    ui('obsTestVolume').oninput=()=>{celebrationVolume=Math.max(0,Math.min(100,Math.round(Number(ui('obsTestVolume').value)/5)*5));ui('obsTestVolumeValue').textContent=celebrationVolume+' %';if(ui('obsCelebrationVolume')){ui('obsCelebrationVolume').value=String(celebrationVolume);ui('obsCelebrationVolumeValue').textContent=celebrationVolume+' %';}try{localStorage.setItem('sonferrer-obs-celebration-volume',String(celebrationVolume));}catch{}};
    showTestUI(false);
  }

  let shownId='';
  async function tick(){
    if(testActive){await tickTest();return;}
    if(typeof current==='undefined')return;
    refreshFields();updateProgress();renderAttendance();if(ui('obsVictory'))ui('obsVictory').disabled=!canVictory();
    if(shownId!==current.id){if(realVideoOpen)backToGraphics();shownId=current.id;restoreVideoLink();labelsDirty=false;refreshFields();renderAttendance();buttons();}
    if(!controller||busy)return;
    if(current.id!==matchId){say('OBS conserva el último marcador. Pulsa «Usar partido abierto» para cambiarlo.');return;}
    let now=Date.now();if(highlight&&now-highlight.at>=5400)highlight=null;const confirmed=confirmedEvents(current),keys=new Set(confirmed.map(courtEventKey));
    swapQueue=swapQueue.filter(e=>keys.has(courtEventKey(e))&&now-Date.parse(e.at)<30000);
    if(visibleSwapKey&&!keys.has(visibleSwapKey)){notice=null;visibleSwapKey='';}
    for(const entry of confirmed){const k=courtEventKey(entry);if(seenCourtEvents.has(k))continue;seenCourtEvents.add(k);const age=now-Date.parse(entry.at);if(age>=-3000&&age<15000)swapQueue.push(entry);}
    if(notice&&now>notice.at+eventDuration(notice)+1000){notice=null;visibleSwapKey='';}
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
  if(ui('obsConvocationReset'))ui('obsConvocationReset').onclick=()=>{try{localStorage.removeItem(attendanceStorageKey());}catch{}renderAttendance(true);buttons();};
  refreshFields();renderAttendance();buttons();setInterval(()=>{try{void tick().catch(()=>say('Reintentando sincronización de OBS…'));}catch{}},450);
})();

;(()=>{const panels=[...document.querySelectorAll('[data-remote-panel]')];if(!panels.length)return;
 let last=null,busy=false;
 const api=async(path,data={})=>{const r=await fetch('/api/obs/remote/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-SonFerrer-Request':'1'},credentials:'same-origin',cache:'no-store',body:JSON.stringify(data),signal:AbortSignal.timeout(7000)});const j=await r.json();if(!r.ok)throw Error(j.error||'No se pudo consultar OBS');return j;};
 function render(status){last=status;for(const p of panels){const camera=p.querySelector('[data-remote-camera]');if(status?.camera&&/^https:\/\/vdo\.ninja\/\?push=[A-Za-z0-9_-]+(?:&[^#]+)?$/.test(status.camera)){camera.href=status.camera;camera.hidden=false;}const s=p.querySelector('[data-remote-status]');s.textContent=!status?.online?'Ordenador OBS sin conexión':!status.ready?'OBS conectado · falta permiso o seleccionar escena Vóley Son Ferrer':status.pending?'Orden enviada, esperando confirmación de OBS…':status.streaming?'🔴 OBS está transmitiendo':'🟢 OBS listo · no está transmitiendo';if(status?.result==='error'||status?.result==='refused')s.textContent+=' · última orden no pudo ejecutarse';for(const btn of p.querySelectorAll('[data-remote-action]'))btn.disabled=busy||!status?.online||!status.ready||status.pending||(btn.dataset.remoteAction==='start'?status.streaming!==false:status.streaming!==true);}}
 async function refresh(){if(busy)return;try{render(await api('status'));}catch{render(null);}}
 for(const p of panels){p.querySelector('[data-remote-refresh]').addEventListener('click',refresh);for(const btn of p.querySelectorAll('[data-remote-action]'))btn.addEventListener('click',async()=>{if(busy||!last?.ready||last.pending)return;const action=btn.dataset.remoteAction;const msg=action==='start'?'¿Iniciar la emisión de YouTube que dejaste seleccionada en OBS? Comprueba que es tu partido y que la cámara está activa.':'¿Finalizar la emisión actual de OBS? Si solo hay un corte de conexión, no la finalices.';if(!confirm(msg))return;busy=true;render(last);try{await api('command',{action,confirm:true});}catch(e){alert(e.message);}finally{busy=false;await refresh();}});}
 refresh();setInterval(()=>{if(!document.hidden)refresh();},4500);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
})();
