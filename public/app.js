const $=id=>document.getElementById(id),key='sonferrer-v1',fields=['rival','date','category','competition','venue','status','notes'],metrics=['ace','se','at','kill','ae','block','rt','rp','re','de','ce'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fresh(){return{id:crypto.randomUUID(),rival:'',date:new Date().toLocaleDateString('sv-SE'),category:'',competition:'',venue:'Local',status:'En preparación',notes:'',easyBallErrors:0,activeSet:0,court:[],courtConfigured:false,courtEvents:[],statsPlayers:[],liberoLinks:[],liberoOn:null,sets:Array.from({length:5},()=>['','']),players:[]}}
let db;try{db=JSON.parse(localStorage.getItem(key))}catch{}if(!Array.isArray(db)||!db.length)db=[fresh()];db=normalizeMatches(db);let current=db[0],storageOK=true;
function save(){Object.assign(current,normalizeMatches([current])[0]);try{localStorage.setItem(key,JSON.stringify(db));storageOK=true;$('saveState').textContent='Guardado en este navegador'}catch{storageOK=false;$('saveState').textContent='No se pudo guardar. Descarga una copia.'}list();summary();if(window.queueCloudSave)window.queueCloudSave()}
function spanishDate(value){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value||'');return m?m[3]+'/'+m[2]+'/'+m[1]:value||''}
function parseSpanishDate(value){if(!value.trim())return '';const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());if(!m||+m[3]<1000)return null;const d=new Date(Date.UTC(+m[3],+m[2]-1,+m[1]));if(d.getUTCFullYear()!==+m[3]||d.getUTCMonth()!==+m[2]-1||d.getUTCDate()!==+m[1])return null;return m[3]+'-'+m[2]+'-'+m[1]}
function searchText(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').trim()}
function filteredMatches(query,date){const words=searchText(query).split(/\s+/).filter(Boolean);return db.filter(m=>(!date||m.date===date)&&words.every(w=>searchText((m.rival||'Nuevo partido')+' '+spanishDate(m.date)+' '+m.date).includes(w)))}
function list(){
 const dateInput=$('filterDate').value||'',date=parseSpanishDate(dateInput),invalid=date===null;
 $('filterDate').setAttribute('aria-invalid',String(invalid));
 const matches=invalid?[]:filteredMatches($('matchSearch').value,date);
 const visible=matches.some(m=>m.id===current.id);
 $('matchList').innerHTML='<option value="" '+(!visible?'selected':'')+'>'+(!matches.length?'Sin resultados':'Selecciona un partido')+'</option>'+matches.map(m=>'<option value="'+esc(m.id)+'" '+(m.id===current.id?'selected':'')+'>'+esc(spanishDate(m.date))+' · '+esc(m.rival||'Nuevo partido')+'</option>').join('');
 $('searchResults').textContent=invalid?'Introduce una fecha válida: dd/mm/aaaa.':matches.length+' partido'+(matches.length===1?'':'s')+' encontrado'+(matches.length===1?'':'s')+(!visible?' · El partido abierto se mantiene; selecciona un resultado para cambiarlo.':'');
}

function totals(){return [...metrics,...detailMetrics].reduce((o,k)=>(o[k]=current.players.reduce((s,p)=>s+(p[k]||0),0),o),{})}
function setWinner(s,i){if(s[0]===''||s[1]==='')return null;const a=+s[0],b=+s[1],high=Math.max(a,b),low=Math.min(a,b),target=i===4?15:25;return high>=target&&high-low>=2&&(high===target||high-low===2)?(a>b?0:1):null}
function result(){let a=0,b=0;current.sets.forEach((s,i)=>{const w=setWinner(s,i);if(w===0)a++;if(w===1)b++});return[a,b]}

function summary(){renderLiveScore();$('easyErrors').textContent=current.easyBallErrors||0;const t=totals(),[a,b]=result();$('score').textContent=`${a} – ${b}`;$('points').textContent=t.ace+t.kill+t.block;$('eff').textContent=t.at?((t.kill-t.ae)/t.at*100).toFixed(1)+' %':'—';$('rec').textContent=t.rt?(t.rp/t.rt*100).toFixed(1)+' %':'—';$('validation').textContent=current.players.length?`${current.players.length} jugadores/as · ${current.rival||'Rival pendiente'}`:'Añade la plantilla para empezar.';$('setWarning').textContent=(a+b<current.sets.filter(s=>s[0]!==''||s[1]!=='').length)?'Hay sets incompletos o con un marcador no válido; no se incluyen en el resultado.':''}
function draw(){renderTeams();fields.forEach(k=>$(k).value=k==='date'?spanishDate(current[k]):current[k]);$('date').setCustomValidity('');$('date').setAttribute('aria-invalid','false');list();renderSets();rows();summary()}
function rows(){renderCourt();quickRows();$('players').innerHTML=current.players.map((p,i)=>`<tr><td><input aria-label="Dorsal" data-i="${i}" data-k="number" type="number" min="0" max="999" value="${esc(p.number)}"></td><td><input aria-label="Nombre" class="name" maxlength="100" data-i="${i}" data-k="name" value="${esc(p.name)}" placeholder="Nombre"></td>${metrics.map(k=>`<td><input aria-label="${k}" type="number" min="0" max="9999" data-i="${i}" data-k="${k}" value="${p[k]||0}"></td>`).join('')}<td><button aria-label="Eliminar jugador" data-remove="${i}">×</button></td></tr>`).join('')}
fields.filter(k=>k!=='date').forEach(k=>$(k).addEventListener('input',()=>{current[k]=$(k).value;save()}));$('date').oninput=()=>{const parsed=parseSpanishDate($('date').value);$('date').setCustomValidity(parsed===null?'Usa una fecha válida en formato dd/mm/aaaa.':'');$('date').setAttribute('aria-invalid',String(parsed===null));if(parsed!==null){current.date=parsed;save()}};$('date').onchange=()=>{if(!$('date').checkValidity())$('date').reportValidity()};$('matchSearch').oninput=list;$('filterDate').oninput=list;$('clearSearch').onclick=()=>{$('matchSearch').value='';$('filterDate').value='';list()};$('matchList').onchange=()=>{const found=db.find(m=>m.id===$('matchList').value);if(found){current=found;draw()}};$('new').onclick=()=>{current=fresh();db.unshift(current);save();draw()};$('add').onclick=()=>{current.players.push({pid:crypto.randomUUID(),number:'',name:'',...Object.fromEntries([...metrics,...detailMetrics].map(k=>[k,0]))});save();rows()};
$('sets').oninput=e=>{let el=e.target;if(el.dataset.set===undefined)return;el.value=el.value===''?'':Math.min(199,Math.max(0,Math.floor(+el.value||0)));current.sets[+el.dataset.set][+el.dataset.side]=el.value;history.length=0;save();quickRows()};
$('players').oninput=e=>{let el=e.target,k=el.dataset.k;if(!k)return;let p=current.players[+el.dataset.i];p[k]=k==='name'?el.value:k==='number'?Math.min(999,Math.max(0,Math.floor(+el.value||0))):Math.min(9999,Math.max(0,Math.floor(+el.value||0)));if(k!=='name')el.value=p[k];if(['at','kill','ae'].includes(k)){if(k==='at'){p.kill=Math.min(p.kill,p.at);p.ae=Math.min(p.ae,p.at-p.kill)}else p.at=Math.max(p.at,p.kill+p.ae)}if(['rt','rp','re'].includes(k)){if(k==='rt'){p.rp=Math.min(p.rp,p.rt);p.re=Math.min(p.re,p.rt-p.rp)}else p.rt=Math.max(p.rt,p.rp+p.re)}for(const [total,a,b] of [['se','seNet','seOut'],['ae','aeNet','aeOut']]){p[a]=Math.min(p[a]||0,p[total]);p[b]=Math.min(p[b]||0,p[total]-p[a])}history.length=0;quickRows();el.closest('tr').querySelectorAll('[data-k]').forEach(x=>{if(x!==el)x.value=p[x.dataset.k]});save()};
$('players').onclick=e=>{if(e.target.dataset.remove!==undefined&&confirm('¿Eliminar este jugador y sus estadísticas del partido?')){const removed=current.players[+e.target.dataset.remove];if(current.liberoOn&&[current.liberoOn.liberoId,current.liberoOn.centralId].includes(removed.pid)){alert('Devuelve primero la central a pista antes de eliminar a esta jugadora.');return}current.liberoLinks=current.liberoLinks.filter(l=>l.liberoId!==removed.pid&&l.centralId!==removed.pid);current.court=current.court.filter(id=>id!==removed.pid);current.statsPlayers=current.statsPlayers.filter(id=>id!==removed.pid);current.players.splice(+e.target.dataset.remove,1);history.length=0;save();rows()}};$('delete').onclick=()=>{if(!confirm('¿Eliminar este partido y sus estadísticas?'))return;db=db.filter(m=>m!==current);if(!db.length)db=[fresh()];current=db[0];save();draw()};
const reportColumns=[['ace','Aces'],['se','Errores de saque'],['kill','Ataques ganadores'],['ae','Errores de ataque'],['block','Bloqueos que suman punto'],['re','Errores de recepción'],['de','Errores de defensa']];
function report(){const t=totals(),[a,b]=result();return `<h1>Vóley Son Ferrer</h1><h2>Informe de partido · ${esc(current.rival||'Rival sin indicar')}</h2><p>${esc(spanishDate(current.date))} · ${esc(current.category)} · ${esc(current.competition)}<br>${esc(current.venue)} · ${esc(current.status)} · Resultado por sets: <b>${a} – ${b}</b></p><p>Sets (Son Ferrer / Rival): ${current.sets.map((s,i)=>s[0]!==''||s[1]!==''?`${i+1}: ${esc(s[0]||'0')} / ${esc(s[1]||'0')}`:'').filter(Boolean).join(' · ')||'Sin registrar'}</p><p>Puntos directos: ${t.ace+t.kill+t.block} · Eficacia de ataque: ${$('eff').textContent}</p><table><tr>${['Dorsal','Jugador/a',...reportColumns.map(([,label])=>label)].map(s=>`<th>${s}</th>`).join('')}</tr>${current.players.map(p=>`<tr><td>${esc(p.number)}</td><td>${esc(p.name)}</td>${reportColumns.map(([k])=>`<td>${p[k]||0}</td>`).join('')}</tr>`).join('')}<tr><th colspan="2">TOTAL</th>${reportColumns.map(([k])=>`<td>${t[k]}</td>`).join('')}</tr></table><p>Bolas fáciles sin jugar del equipo: ${current.easyBallErrors||0}</p>${opponentReport()}${courtReport()}<h3>Notas del cuerpo técnico</h3><p>${esc(current.notes||'Sin observaciones.').replace(/\n/g,'<br>')}</p><p>Eficacia de ataque = (ganadores − errores) / intentos. Puntos directos = aces + ataques ganadores + bloqueos punto. Para el resultado en sets se cuentan únicamente los completos.</p>${matchAnalysis()}`}
function matchAnalysis(){
 const rival=esc(current.rival||'el rival'),our=totals(),their=current.opponentStats||{};
 const direct=p=>(p.ace||0)+(p.kill||0)+(p.block||0);
 const errors=p=>['se','ae','re','de','ce','missed'].reduce((sum,k)=>sum+(p[k]||0),0);
 const reads=(p,k)=>p[k]||0;
 const completed=current.sets.map((s,i)=>({set:i+1,score:s.map(Number),winner:setWinner(s,i)})).filter(s=>s.winner!==null);
 const [home,away]=result();
 const points=[0,1].map(side=>current.sets.reduce((sum,s)=>sum+(+s[side]||0),0));
 const recorded=points.some(Boolean)||direct(our)||direct(their)||errors(our)||errors(their)||our.at||our.rt||their.at||their.rt||current.easyBallErrors;
 if(!recorded)return '<h3>Análisis del partido</h3><p>Todavía no hay marcador ni estadísticas suficientes para analizar el partido.</p>';
 const attributed=[[direct(our),errors(their)],[direct(their),errors(our)+(current.easyBallErrors||0)]];
 const rest=points.map((total,side)=>total-attributed[side][0]-attributed[side][1]);
 const row=(label,left,right)=>'<tr><td>'+label+'</td><td>'+left+'</td><td>'+right+'</td></tr>';
 const percent=(a,b)=>b?new Intl.NumberFormat('es-ES',{style:'percent',maximumFractionDigits:1}).format(a/b):'sin intentos registrados';
 const scoreline=completed.length
  ? 'Sets completos: '+home+'–'+away+'. '+completed.map(({set,score:[a,b],winner})=>'Set '+set+': '+a+'–'+b+' ('+(winner===0?'Son Ferrer':rival)+', '+Math.abs(a-b)+' puntos de margen)').join(' · ')+'.'
  : 'Aún no hay sets completados en el marcador.';
 const swings=completed.slice(1).filter((s,i)=>s.winner===0&&completed[i].winner===1).map(s=>'Son Ferrer ganó el set '+s.set+' ('+s.score.join('–')+') después de perder el anterior.');
 const directGap=direct(our)-direct(their);
 const winnerOfDirect=directGap>0?'Son Ferrer':rival;
 const comparison=directGap?' '+winnerOfDirect+' sumó '+Math.abs(directGap)+' puntos directos más.':' Ambos equipos anotaron los mismos puntos directos.';
 const attack=p=>reads(p,'kill')+' ganadores y '+reads(p,'ae')+' errores; eficacia '+percent(reads(p,'kill')-reads(p,'ae'),reads(p,'at'));
 const reception=p=>reads(p,'re')+' errores'+(p.rt?' y '+reads(p,'rp')+' recepciones positivas de '+p.rt+' anotadas':' (sin volumen de recepción suficiente para valorar la calidad)');
 const players=current.players.map((p,i)=>({p,i,d:direct(p),e:errors(p)})).filter(x=>x.d||x.e);
 const ranked=[...players].sort((a,b)=>(b.d-b.e)-(a.d-a.e)||b.d-a.d||a.i-b.i).slice(0,5);
 const attackLeaders=players.filter(x=>x.p.kill>0).sort((a,b)=>b.p.kill-a.p.kill||a.i-b.i);
 const leaders=[...players].sort((a,b)=>b.d-a.d||a.i-b.i).filter(x=>x.d>0).slice(0,3);
 const name=({p,i})=>esc(p.name||('Jugadora '+(i+1)))+(p.number!==''&&p.number!=null?' (#'+esc(p.number)+')':'');
 const priorities=[
  [reads(our,'ae'),'Ataque: practicar la resolución de balones difíciles y elegir cuándo arriesgar para reducir los errores.'],
  [reads(our,'de')+(current.easyBallErrors||0),'Defensa: revisar la colocación tras el bloqueo, las coberturas y quién toma las bolas fáciles.'],
  [reads(our,'se'),'Saque: alternar objetivos de precisión y presión sin aumentar los fallos.'],
  [reads(our,'re'),'Recepción: practicar las zonas de duda y la comunicación entre receptoras.'],
  [reads(our,'ce'),'Colocación: revisar las decisiones y la precisión con balones fuera de sistema.']
 ].filter(([n])=>n>0).sort((a,b)=>b[0]-a[0]).slice(0,2);
 const surplus=rest.some(n=>n<0)?'<p>Hay más puntos atribuidos por estadísticas que en el marcador de algún equipo. Revisa si hubo correcciones o dos anotaciones de la misma jugada; el informe no modifica los datos.</p>':'';
 return '<h3>Análisis del partido</h3><p>'+scoreline+'</p>'+(swings.length?'<p>'+swings.join(' ')+'</p>':'')+
  '<h4>De dónde vinieron los puntos</h4><table><tr><th>Origen</th><th>Son Ferrer</th><th>'+rival+'</th></tr>'+
  row('Aces',reads(our,'ace'),reads(their,'ace'))+row('Ataques ganadores',reads(our,'kill'),reads(their,'kill'))+row('Bloqueos ganadores',reads(our,'block'),reads(their,'block'))+
  row('Errores anotados al contrario',attributed[0][1],attributed[1][1])+row('Sin jugada identificada',...rest.map(n=>Math.max(0,n)))+
  (surplus?row('Puntos atribuidos de más',...rest.map(n=>Math.max(0,-n))):'')+row('Total en el marcador',...points)+'</table>'+surplus+
  (rest.some(n=>n>0)?'<p>Los puntos sin identificar están en el marcador, pero no se pueden atribuir a una jugada concreta con el registro disponible.</p>':'')+
  '<p>Puntos directos anotados: '+direct(our)+' de Son Ferrer y '+direct(their)+' de '+rival+'.'+comparison+'</p>'+
  '<h4>Lectura técnica</h4><p>Ataque: Son Ferrer, '+attack(our)+'; '+rival+', '+attack(their)+'. La eficacia se calcula solo con los intentos anotados.</p>'+
  '<p>Saque y bloqueo: Son Ferrer, '+reads(our,'ace')+' aces, '+reads(our,'se')+' fallos de saque y '+reads(our,'block')+' bloqueos punto; '+rival+', '+reads(their,'ace')+', '+reads(their,'se')+' y '+reads(their,'block')+', respectivamente.</p>'+
  '<p>Recepción: Son Ferrer, '+reception(our)+'; '+rival+', '+reception(their)+'. Defensa: '+reads(our,'de')+' errores de Son Ferrer frente a '+reads(their,'de')+' del rival.</p>'+
  '<h4>Aportación individual</h4>'+
  (ranked.length?'<table><tr><th>Jugadora</th><th>Puntos directos</th><th>Errores</th><th>Balance</th></tr>'+ranked.map(x=>'<tr><td>'+name(x)+'</td><td>'+x.d+'</td><td>'+x.e+'</td><td>'+(x.d-x.e>0?'+':'')+(x.d-x.e)+'</td></tr>').join('')+'</table>'+
   (ranked[0].d-ranked[0].e>0?'<p>Mejor balance registrado: '+name(ranked[0])+' (+'+(ranked[0].d-ranked[0].e)+').</p>':'')+
   (attackLeaders.length?'<p>Mayor aportación en ataque: '+name(attackLeaders[0])+' ('+attackLeaders[0].p.kill+' ataques ganadores).</p>':'')+
   (leaders.length>1?'<p>'+leaders.map(name).join(', ')+' sumaron '+percent(leaders.reduce((sum,x)=>sum+x.d,0),direct(our))+' de los puntos directos del equipo.</p>':'')+
   '<p>Balance orientativo: puntos directos menos errores anotados. No mide tiempo en pista, dificultad ni todas las aportaciones de cada posición.</p>':'<p>No hay acciones individuales suficientes para destacar aportaciones.</p>')+
  '<h4>Qué entrenar</h4>'+(priorities.length?priorities.map(([n,tip])=>'<p>'+tip+' Errores de este tipo anotados: '+n+'.</p>').join(''):'<p>No hay errores registrados suficientes para proponer prioridades a partir de este informe.</p>');
}
function download(data,type,name){let u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000)}
$('pdf').onclick=()=>{$('report').innerHTML=report();window.print()};$('word').onclick=()=>download('\ufeff<html xmlns:w="urn:schemas-microsoft-com:office:word"><meta charset="utf-8"><style>body{font-family:Arial}table{border-collapse:collapse;width:100%;table-layout:fixed}td,th{border:1px solid #bbb;padding:5px;font-size:10px;white-space:normal;word-wrap:break-word;vertical-align:top}th{font-weight:bold}h1{color:#123c84}</style><body>'+report()+'</body></html>','application/msword','Son-Ferrer-'+current.date+'.doc');$('backup').onclick=()=>download(JSON.stringify({version:2,matches:db,teams},null,2),'application/json','Son-Ferrer-copia.json');$('restore').onclick=()=>$('file').click();
function valid(data){return validMatches(data)&&data.length>0}
$('file').onchange=async()=>{try{if($('file').files[0].size>5000000)throw Error();let imported=JSON.parse(await $('file').files[0].text());let data=normalizeMatches(Array.isArray(imported)?imported:imported.matches);const importedTeams=Array.isArray(imported)?[]:imported.teams;if(!valid(data)||!validTeams(importedTeams))throw Error();if(!confirm('Se añadirán los partidos de la copia como nuevos registros. ¿Continuar?'))return;if(importedTeams.length){const merged=[...teams,...importedTeams.map(t=>({...t,id:crypto.randomUUID()}))];if(!persistTeams(merged))throw Error();}data.forEach(m=>m.id=crypto.randomUUID());db.unshift(...data);current=db[0];save();draw()}catch{alert('No se pudo importar. Selecciona una copia válida de Son Ferrer (máximo 5 MB).')}finally{$('file').value=''}};
const actionDefs=[['ace','Ace','positive'],['se','Error de saque','error'],['kill','Ataque ganador','positive'],['ae','Error de ataque','error'],['block','Bloqueo punto','positive'],['rp','Recepción positiva','positive'],['re','Error de recepción','error'],['de','Error en defensa','error'],['ce','Error de colocación','error'],['missed','Nadie va al balón · Bola fácil','error']];
const detailMetrics=['seNet','seOut','aeNet','aeOut'];
const history=[];
let selectedAction=null;let selectedReason=null;
function statSnapshot(){return JSON.stringify(current)}
function quickRows(){
 const selected=actionDefs.find(d=>d[0]===selectedAction),needsReason=false,ready=selected&&(!needsReason||selectedReason);
 $('actionPicker').innerHTML=actionDefs.filter(([k])=>!['rp','ce','missed'].includes(k)).map(([k,label,style])=>'<button class="'+style+'" data-action="'+k+'" aria-pressed="'+(k===selectedAction)+'"><strong>'+label+'</strong>'+'</button>').join('');
 $('errorPicker').innerHTML=needsReason?['Net','Out'].map(r=>'<button data-reason="'+r+'" aria-pressed="'+(r===selectedReason)+'">'+(r==='Net'?'Red':'Fuera')+(r===selectedReason?' ✓':'')+'</button>').join(''):'';
 const label=selected?selected[1]+(needsReason&&selectedReason?' · '+(selectedReason==='Net'?'Red':'Fuera'):''):'';
 $('selectionHint').textContent=!selected?'Selecciona una estadística.':needsReason&&!selectedReason?'Elige si el error ha sido Red o Fuera.':selectedAction==='missed'?'Bola fácil sin jugar. Asigna el error al equipo.':'Seleccionada: '+label+'. Pulsa un jugador para sumar +1.';
 $('quickPlayers').innerHTML=selectedAction==='missed'?'<button class="assign-player team-error" data-team-error="true"><strong>Asignar al equipo · +1</strong><span>Nadie va al balón: '+(current.easyBallErrors||0)+'</span></button>':current.players.map((p,i)=>({p,i})).filter(({p})=>!current.courtConfigured||statsPlayerIds().includes(p.pid)).map(({p,i})=>'<button class="assign-player '+(p.role==='libero'?'libero-player':'')+'" data-player="'+i+'" '+(!ready?'disabled':'')+' aria-label="'+esc((ready?'Asignar '+label+' a ':'')+(p.name||'Jugador/a '+(i+1))+(p.number!==''?', dorsal '+p.number:''))+'" title="'+esc(p.name||'Jugador/a '+(i+1))+'"><span class="player-dorsal">'+esc(p.number!==''?'#'+p.number:'—')+'</span><strong class="player-name">'+esc(p.name||'Jugador/a '+(i+1))+(p.role==='libero'?' <span class="libero-tag">Líbero</span>':'')+'</strong>'+(ready?'<span class="player-count">'+actionCount(p,needsReason?selectedAction+selectedReason:selectedAction)+' · +1</span>':'')+'</button>').join('');
 $('quickPlayers').innerHTML+='<button class="assign-player opponent-player" data-opponent="true" '+(!ready?'disabled':'')+'><strong class="player-name">Equipo contrario</strong></button>';
 const last=history[history.length-1];$('undo').disabled=!last||last.match!==current.id||last.after!==statSnapshot();
 if(!current.players.length&&selectedAction!=='missed')$('actionStatus').textContent='Carga una plantilla o añade jugadores para empezar.';
}

function actionCount(p,k){return k==='at'?p.at-p.kill-p.ae:k==='rt'?p.rt-p.rp-p.re:p[k]||0}
function recordAction(i,k){
 const subtype=['seNet','seOut','aeNet','aeOut'].includes(k),base=subtype?k.slice(0,2):k;
 const p=current.players[i],def=actionDefs.find(d=>d[0]===base);if(!p||!def||(current.courtConfigured&&!statsPlayerIds().includes(p.pid))||base==='missed')return;
 const keys=[k,...(subtype?[base]:[]),...(['kill','ae'].includes(base)?['at']:['rp','re'].includes(base)?['rt']:[])];
 if(keys.some(key=>(p[key]||0)>=9999)){$('actionStatus').textContent='Se ha alcanzado el límite del contador.';return}
 const pointSide=['ace','kill','block'].includes(base)?0:base==='rp'?null:1;if(pointSide!==null&&!canScore())return;const before=statSnapshot();if(pointSide!==null)addScore(pointSide);keys.forEach(key=>p[key]=(p[key]||0)+1);pushHistory(before);selectedAction=null;selectedReason=null;
 save();renderSets();rows();$('actionStatus').textContent=def[1]+(subtype?' · '+(k.endsWith('Net')?'Red':'Fuera'):'')+' · '+(p.name||'Jugador/a '+(i+1))+' · Pendiente de sincronizar';
 const btn=$('quickPlayers').querySelector('[data-player="'+i+'"]');if(btn)btn.focus({preventScroll:true});
}
function pushHistory(before){history.push({match:current.id,before,after:statSnapshot()});if(history.length>100)history.shift()}
function recordTeamError(){if((current.easyBallErrors||0)>=9999||!canScore())return;const before=statSnapshot();addScore(1);current.easyBallErrors=(current.easyBallErrors||0)+1;pushHistory(before);selectedAction=null;selectedReason=null;save();renderSets();rows();$('actionStatus').textContent='Bola fácil sin jugar · Punto rival · Pendiente de sincronizar'}

$('actionPicker').onclick=e=>{const b=e.target.closest('button[data-action]');if(!b)return;selectedAction=b.dataset.action;selectedReason=null;quickRows();const active=$('actionPicker').querySelector('[data-action="'+selectedAction+'"]');if(active)active.focus({preventScroll:true})};
$('errorPicker').onclick=e=>{const b=e.target.closest('button[data-reason]');if(b){selectedReason=b.dataset.reason;quickRows()}};
$('quickPlayers').onclick=e=>{if(e.target.closest('button[data-opponent]')){recordOpponentAction();return}if(e.target.closest('button[data-team-error]')){if(selectedAction==='missed')recordTeamError();return}const b=e.target.closest('button[data-player]');if(!b||!selectedAction)return;recordAction(+b.dataset.player,selectedAction)};
$('undo').onclick=()=>{const last=history[history.length-1];if(!last||last.match!==current.id||last.after!==statSnapshot())return;const previous=JSON.parse(history.pop().before);Object.assign(current,previous);save();$('status').value=current.status;renderSets();rows();$('actionStatus').textContent=storageOK?'Última acción deshecha y guardada.':'Acción deshecha. No se pudo guardar: descarga una copia.'};


const teamsKey='sonferrer-teams-v1';let teams=[];let editingTeam=null;let rosterDraft=[{number:'',name:''}];
try{const data=JSON.parse(localStorage.getItem(teamsKey));if(validTeams(data))teams=data}catch{}
function validTeams(data){return Array.isArray(data)&&data.length<=1000&&data.every(t=>t&&typeof t.id==='string'&&typeof t.name==='string'&&t.name.trim()&&t.name.length<=100&&Array.isArray(t.players)&&t.players.length<=100&&t.players.every(p=>p&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=100&&(p.number===''||Number.isInteger(+p.number)&&+p.number>=0&&+p.number<=999)))}
function persistTeams(next){try{localStorage.setItem(teamsKey,JSON.stringify(next));teams=next;if(window.queueCloudSave)window.queueCloudSave();return true}catch{$('teamMessage').textContent='No se pudo guardar la plantilla. Descarga una copia antes de salir.';return false}}
function renderTeams(){const previous=$('teamSelect').value;$('teamSelect').innerHTML='<option value="">Elige un equipo</option>'+teams.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+' · '+t.players.length+' jugadores/as</option>').join('');$('teamSelect').value=teams.some(t=>t.id===previous)?previous:'';if(typeof renderTeamCalendar==='function')renderTeamCalendar();}
function editTeam(t){editingTeam=t?.id||null;$('teamName').value=t?.name||'';rosterDraft=t?t.players.map(p=>({number:p.number,name:p.name,role:p.role||'normal'})):[{number:'',name:''}];renderRoster();if(typeof renderTeamCalendar==='function')renderTeamCalendar();}
function teamPlayers(t){return t.players.map(p=>({pid:crypto.randomUUID(),name:p.name,number:p.number,role:p.role||'normal',...Object.fromEntries([...metrics,...detailMetrics].map(k=>[k,0]))}))}
$('teamSelect').onchange=()=>{editTeam(teams.find(t=>t.id===$('teamSelect').value));$('teamMessage').textContent=''};
$('blankTeam').onclick=()=>{$('teamSelect').value='';editTeam(null);$('teamManager').open=true};
$('fromMatch').onclick=()=>{if(!current.players.length){$('teamMessage').textContent='Este partido todavía no tiene jugadores.';return}rosterDraft=current.players.map(p=>({number:p.number,name:p.name}));renderRoster();if(!$('teamName').value)$('teamName').value=current.category;$('teamManager').open=true;$('teamMessage').textContent='Jugadores copiados. Revisa la lista y pulsa Guardar plantilla.'};
$('saveTeam').onclick=()=>{const name=$('teamName').value.trim();const players=rosterDraft.map(p=>({number:String(p.number).trim(),name:p.name.trim(),role:p.role||'normal'})).filter(p=>p.number!==''||p.name!=='');const t={id:editingTeam||crypto.randomUUID(),name,players};if(!players.length||!validTeams([t])){$('teamMessage').textContent='Indica un nombre de equipo y entre 1 y 100 jugadores. Completa el nombre de cada jugador y, si lo indicas, un dorsal entre 0 y 999.';return}const duplicate=teams.find(x=>x.id!==t.id&&x.name.toLocaleLowerCase()===name.toLocaleLowerCase());if(duplicate){$('teamMessage').textContent='Ya existe una plantilla con ese nombre. Selecciónala para editarla.';return}const next=teams.some(x=>x.id===t.id)?teams.map(x=>x.id===t.id?t:x):[...teams,t];if(!persistTeams(next))return;renderTeams();$('teamSelect').value=t.id;editTeam(t);$('teamMessage').textContent='Plantilla guardada: '+name+'. Ya puedes crear un partido con todo el equipo.'};
$('deleteTeam').onclick=()=>{const t=teams.find(t=>t.id===$('teamSelect').value);if(!t)return;if(!confirm('¿Eliminar la plantilla '+t.name+'? Los partidos ya guardados se conservan.'))return;if(persistTeams(teams.filter(x=>x.id!==t.id))){editTeam(null);renderTeams();$('teamMessage').textContent='Plantilla eliminada.'}};
function applyTeam(newMatch){const t=teams.find(t=>t.id===$('teamSelect').value);if(!t){$('teamMessage').textContent='Selecciona primero un equipo guardado.';return}if(!newMatch&&current.players.length&&!confirm('Se sustituirán los jugadores y se pondrán sus estadísticas a cero en este partido. ¿Continuar?'))return;if(newMatch){current=fresh();db.unshift(current)}current.players=teamPlayers(t);current.court=[];current.courtConfigured=false;current.courtEvents=[];current.statsPlayers=[];current.liberoLinks=[];current.liberoOn=null;current.category=t.name;history.length=0;selectedAction=null;save();draw();$('teamMessage').textContent=t.name+': '+t.players.length+' jugadores cargados con las estadísticas a cero.';}
$('newWithTeam').onclick=()=>applyTeam(true);$('loadTeam').onclick=()=>applyTeam(false);

db=normalizeMatches(db);current=db.find(m=>m.id===current.id)||db[0];draw();save();


function renderRoster(){
 $('rosterRows').innerHTML=rosterDraft.map((p,i)=>'<div class="roster-row"><label>Dorsal<input aria-label="Dorsal del jugador '+(i+1)+'" type="number" min="0" max="999" step="1" data-roster-i="'+i+'" data-roster-field="number" value="'+esc(p.number)+'" placeholder="7"></label><label>Jugador/a<input aria-label="Nombre del jugador '+(i+1)+'" maxlength="100" data-roster-i="'+i+'" data-roster-field="name" value="'+esc(p.name)+'" placeholder="Nombre y apellidos"></label><label class="roster-role">Posición<select aria-label="Posición del jugador '+(i+1)+'" data-roster-i="'+i+'" data-roster-field="role">'+['normal','central','libero'].map(r=>'<option value="'+r+'" '+((p.role||'normal')===r?'selected':'')+'>'+({normal:'Otra',central:'Central',libero:'L · Líbero'}[r])+'</option>').join('')+'</select></label><button data-roster-remove="'+i+'" aria-label="Quitar jugador '+(i+1)+' de la plantilla">×</button></div>').join('');
 $('addRosterPlayer').disabled=rosterDraft.length>=100;
}
$('rosterRows').oninput=e=>{const i=e.target.dataset.rosterI,k=e.target.dataset.rosterField;if(i!==undefined&&['name','number','role'].includes(k)&&rosterDraft[+i])rosterDraft[+i][k]=e.target.value};
$('rosterRows').onclick=e=>{const b=e.target.closest('button[data-roster-remove]');if(!b)return;rosterDraft.splice(+b.dataset.rosterRemove,1);if(!rosterDraft.length)rosterDraft=[{number:'',name:''}];renderRoster()};
$('addRosterPlayer').onclick=()=>{if(rosterDraft.length>=100)return;rosterDraft.push({number:'',name:''});renderRoster();const field=$('rosterRows').querySelector('[data-roster-i="'+(rosterDraft.length-1)+'"][data-roster-field="number"]');if(field)field.focus()};
renderRoster();

let matchFocus=false;let matchScroll=0;
function toggleMatchFocus(){matchFocus=!matchFocus;const panel=$('matchPanel');if(matchFocus)matchScroll=window.scrollY;panel.classList.toggle('match-focus',matchFocus);document.body.classList.toggle('match-focus-open',matchFocus);$('focusMatch').setAttribute('aria-pressed',String(matchFocus));$('focusMatch').textContent=matchFocus?'✕ Salir del modo partido':'⛶ Modo partido';if(!matchFocus)window.scrollTo({top:matchScroll,behavior:'instant'});}
$('focusMatch').onclick=toggleMatchFocus;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&matchFocus)toggleMatchFocus()});

function renderSets(){$('sets').innerHTML=current.sets.map((s,i)=>`<label class="set">SET ${i+1}<div><input aria-label="Son Ferrer set ${i+1}" type="number" min="0" max="199" data-set="${i}" data-side="0" value="${s[0]}"> / <input aria-label="Rival set ${i+1}" type="number" min="0" max="199" data-set="${i}" data-side="1" value="${s[1]}"></div></label>`).join('');}
initializeLive();





function recordOpponentAction(){
 const base=selectedAction,needsReason=false,def=actionDefs.find(d=>d[0]===base);if(!def||needsReason&&!selectedReason)return;
 const k=needsReason?base+selectedReason:base,p=current.opponentStats;
 const keys=[k,...(needsReason?[base]:[]),...(['kill','ae'].includes(base)?['at']:['rp','re'].includes(base)?['rt']:[])];
 if(keys.some(k=>(p[k]||0)>=9999))return;
 const side=['ace','kill','block'].includes(base)?1:base==='rp'?null:0;
 if(side!==null&&!canScore())return;
 const before=statSnapshot();if(side!==null)addScore(side);keys.forEach(k=>p[k]=(p[k]||0)+1);pushHistory(before);selectedAction=null;selectedReason=null;save();renderSets();rows();$('actionStatus').textContent=def[1]+' · Equipo contrario · Guardado pendiente de sincronizar';
}
function opponentReport(){
 const p=current.opponentStats||{};
 const rivalScore=current.sets.reduce((sum,set)=>sum+(+set[1]||0),0);
 const direct=['ace','kill','block'].reduce((sum,k)=>sum+(p[k]||0),0);
 const ourStats=totals();
 const ourErrors=['se','ae','re','de','ce'].reduce((sum,k)=>sum+(ourStats[k]||0),current.easyBallErrors||0);
 const difference=rivalScore-direct-ourErrors;
 const balance=difference<0
  ? 'Las jugadas anotadas suman '+(-difference)+' puntos más que el marcador. Revisa las correcciones; no se ha cambiado ningún dato.'
  : 'Puntos del marcador sin jugada identificada: '+difference+'.';
 const stats=[
  ['ace','Aces'],['se','Errores de saque'],['seNet','De saque: a la red',true],['seOut','De saque: fuera',true],
  ['at','Ataques totales'],['kill','Ataques ganadores'],['ae','Errores de ataque'],['aeNet','De ataque: a la red',true],['aeOut','De ataque: fuera',true],
  ['block','Bloqueos que suman punto'],['rt','Recepciones totales'],['rp','Recepciones positivas'],['re','Errores de recepción'],
  ['de','Errores de defensa'],['ce','Errores de colocación'],['missed','Bolas fáciles sin jugar']
 ];
 return '<h3>Estadísticas del equipo contrario</h3>'+
  '<p>Puntos del rival en el marcador: <strong>'+rivalScore+'</strong> · Por jugadas ganadoras del rival: '+direct+' · Por errores anotados a Son Ferrer: '+ourErrors+'</p>'+
  '<p>'+balance+'</p><table><tr><th>Jugada del rival</th><th>Cantidad</th></tr>'+
  stats.filter(([k,,detail])=>!detail||p[k]>0).map(([k,label])=>'<tr><td>'+label+'</td><td>'+(p[k]||0)+'</td></tr>').join('')+'</table>';
}
