const $=id=>document.getElementById(id),key='sonferrer-v1',fields=['rival','date','category','competition','venue','status','notes'],metrics=['ace','se','at','kill','ae','block','rt','rp','re','de','ce'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fresh(){return{id:crypto.randomUUID(),rival:'',date:new Date().toLocaleDateString('sv-SE'),category:'',competition:'',venue:'Local',status:'En preparación',notes:'',easyBallErrors:0,activeSet:0,court:[],courtConfigured:false,courtEvents:[],statsPlayers:[],liberoLinks:[],liberoOn:null,sets:Array.from({length:5},()=>['','']),players:[]}}
let db;try{db=JSON.parse(localStorage.getItem(key))}catch{}if(!Array.isArray(db))db=[];db=normalizeMatches(db);function emptyEditor(){return normalizeMatches([fresh()])[0]}let current=emptyEditor(),storageOK=true;
// A finalized match is protected locally and by the cloud API. Approval is
// retained until the exact pending edits are synchronized, even if offline.
const finalApprovalKey='sonferrer-final-approvals-v1';
let finalApprovals=new Set();try{const saved=JSON.parse(localStorage.getItem(finalApprovalKey));if(Array.isArray(saved))finalApprovals=new Set(saved.filter(id=>typeof id==='string'));}catch{}
const copyMatch=m=>JSON.parse(JSON.stringify(m));
function finalizedForProtection(m){return !!m&&m.status==='Finalizado';}
function stableMatchValue(v){if(Array.isArray(v))return v.map(stableMatchValue);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,stableMatchValue(v[k])]));return v;}
function matchProtectionFingerprint(m){if(!m)return '';const n=normalizeMatches([m])[0];const {activeSet,...data}=n;return JSON.stringify(stableMatchValue(data));}
let finalRecords=new Map(db.filter(finalizedForProtection).map(m=>[m.id,copyMatch(m)])),finalEditSession='',finalDisplayedId='';
function saveFinalApprovals(){try{localStorage.setItem(finalApprovalKey,JSON.stringify([...finalApprovals]));}catch{}}
function approveFinished(m){if(!m)return false;if(finalEditSession===m.id)return true;if(!confirm('El partido «'+(m.rival||'guardado')+'» está finalizado y protegido. ¿Autorizas modificarlo? Se conservará una copia del informe anterior.'))return false;finalEditSession=m.id;finalApprovals.add(m.id);saveFinalApprovals();return true;}
function refreshFinishedBaselines(){finalRecords=new Map(db.filter(finalizedForProtection).map(m=>[m.id,copyMatch(m)]));if(!db.some(m=>m.id===finalEditSession))finalEditSession='';}
function renderFinishedProtection(){if(current.id!==finalDisplayedId){finalDisplayedId=current.id;if(finalEditSession!==current.id)finalEditSession='';}const locked=finalizedForProtection(current)||finalRecords.has(current.id);$('finishedProtection').hidden=!locked;if(!locked)return;const editing=finalEditSession===current.id;$('finishedProtectionText').textContent=editing?'Edición autorizada. Se conservará la versión anterior.':$('cloudState').dataset.state==='saved'?'Informe guardado y protegido en la nube.':'Informe protegido en este dispositivo; pendiente de confirmar la nube.';$('unlockFinished').hidden=editing;$('lockFinished').hidden=!editing;}
function guardFinalizedEdits(){
 let cancelled=false;
 for(const [id,previous] of [...finalRecords]){
  const index=db.findIndex(m=>m.id===id),candidate=index<0?null:db[index];if(candidate&&matchProtectionFingerprint(candidate)===matchProtectionFingerprint(previous))continue;
  if(finalEditSession!==id&&!approveFinished(previous)){const restored=copyMatch(previous);if(index>=0)db[index]=restored;else db.unshift(restored);if(current.id===id||index<0)current=restored;cancelled=true;continue;}
  finalApprovals.add(id);saveFinalApprovals();
  if(candidate&&finalizedForProtection(candidate))finalRecords.set(id,copyMatch(candidate));else finalRecords.delete(id);
 }
 for(const m of db)if(finalizedForProtection(m)&&!finalRecords.has(m.id))finalRecords.set(m.id,copyMatch(m));
 return !cancelled;
}

function save(){Object.assign(current,normalizeMatches([current])[0]);const protectedOK=guardFinalizedEdits();try{localStorage.setItem(key,JSON.stringify(db));storageOK=true;$('saveState').textContent='Guardado en este navegador'}catch{storageOK=false;$('saveState').textContent='No se pudo guardar. Descarga una copia.'}if(!protectedOK){history.length=0;draw();$('validation').textContent='Cambio cancelado. El informe protegido sigue intacto.';}else{list();summary();}if(window.queueCloudSave)window.queueCloudSave();if(finalizedForProtection(current)&&window.queueFinalCloudSave)window.queueFinalCloudSave();return protectedOK;}
function spanishDate(value){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value||'');return m?m[3]+'/'+m[2]+'/'+m[1]:value||''}
function parseSpanishDate(value){if(!value.trim())return '';const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());if(!m||+m[3]<1000)return null;const d=new Date(Date.UTC(+m[3],+m[2]-1,+m[1]));if(d.getUTCFullYear()!==+m[3]||d.getUTCMonth()!==+m[2]-1||d.getUTCDate()!==+m[1])return null;return m[3]+'-'+m[2]+'-'+m[1]}
function searchText(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').trim()}
function matchListTime(m){const t=/\bHora:\s*(\d{1,2}):(\d{2})\b/i.exec(m.notes||'');if(t&&+t[1]<24&&+t[2]<60)return +t[1]*60+ +t[2];return -1;}
function recentMatchesFirst(items){return [...items].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||matchListTime(b)-matchListTime(a));}
function filteredMatches(query,date){const words=searchText(query).split(/\s+/).filter(Boolean);return recentMatchesFirst(db.filter(m=>(!date||m.date===date)&&words.every(w=>searchText((m.rival||'Nuevo partido')+' '+spanishDate(m.date)+' '+m.date).includes(w))))}
function hasOpenMatch(){return db.some(m=>m.id===current.id)}
function matchVisibility(){const yes=hasOpenMatch();document.documentElement.classList.toggle('no-match',!yes);}
function list(){
 const dateInput=$('filterDate').value||'',date=parseSpanishDate(dateInput),invalid=date===null;
 $('filterDate').setAttribute('aria-invalid',String(invalid));
 const matches=invalid?[]:filteredMatches($('matchSearch').value,date);
 const open=hasOpenMatch(),visible=open&&matches.some(m=>m.id===current.id);
 $('matchList').innerHTML='<option value="" '+(!visible?'selected':'')+'>'+(!matches.length?'Sin resultados':'Selecciona un partido')+'</option>'+matches.map(m=>'<option value="'+esc(m.id)+'" '+(m.id===current.id?'selected':'')+'>'+esc(spanishDate(m.date))+' · '+esc(m.rival||'Nuevo partido')+'</option>').join('');
 $('searchResults').textContent=invalid?'Introduce una fecha válida: dd/mm/aaaa.':matches.length+' partido'+(matches.length===1?'':'s')+' encontrado'+(matches.length===1?'':'s')+(!open?' · Selecciona un partido para abrirlo.':!visible?' · El partido abierto se mantiene; selecciona un resultado para cambiarlo.':'');
}

function totals(){return [...metrics,...detailMetrics].reduce((o,k)=>(o[k]=current.players.reduce((s,p)=>s+(p[k]||0),0),o),{})}
function matchMaxSets(m=current){return m.bestOf===3?3:5}
function matchWinSets(m=current){return (matchMaxSets(m)+1)/2}
function matchSets(m=current){return m.sets.slice(0,matchMaxSets(m))}
function matchFinished(){return result().some(n=>n>=matchWinSets())}
function setWinner(s,i){if(s[0]===''||s[1]==='')return null;const a=+s[0],b=+s[1],high=Math.max(a,b),low=Math.min(a,b),target=i===matchMaxSets()-1?(current.bestOf===3&&current.decidingSetPoints===25?25:15):25;return high>=target&&high-low>=2&&(high===target||high-low===2)?(a>b?0:1):null}
function result(){let a=0,b=0;for(const [i,s] of matchSets().entries()){const w=setWinner(s,i);if(w===0)a++;if(w===1)b++;if(current.bestOf===3&&(a>=2||b>=2))break}return[a,b]}

function summary(){renderFinishedProtection();renderLiveScore();$('easyErrors').textContent=current.easyBallErrors||0;if($('genericHomeErrors'))$('genericHomeErrors').textContent=genericCount('home');if($('genericAwayErrors'))$('genericAwayErrors').textContent=genericCount('away');const t=totals(),[a,b]=result();$('score').textContent=`${a} – ${b}`;$('points').textContent=t.ace+t.kill+t.block;$('eff').textContent=t.at?((t.kill-t.ae)/t.at*100).toFixed(1)+' %':'—';$('rec').textContent=t.rt?(t.rp/t.rt*100).toFixed(1)+' %':'—';$('validation').textContent=current.players.length?`${current.players.length} jugadores/as · ${current.rival||'Rival pendiente'}`:'Añade la plantilla para empezar.';$('setWarning').textContent=(a+b<matchSets().filter(s=>s[0]!==''||s[1]!=='').length)?'Hay sets incompletos o con un marcador no válido; no se incluyen en el resultado.':''}
function draw(){matchVisibility();renderTeams();$('matchFormat').value=current.bestOf===3?(current.decidingSetPoints===25?'3-25':'3-15'):'5';fields.forEach(k=>$(k).value=k==='date'?spanishDate(current[k]):current[k]);$('date').setCustomValidity('');$('date').setAttribute('aria-invalid','false');list();renderSets();rows();summary()}
function rows(){renderCourt();quickRows();$('players').innerHTML=current.players.map((p,i)=>`<tr><td><input aria-label="Dorsal" data-i="${i}" data-k="number" type="number" min="0" max="999" value="${esc(p.number)}"></td><td><input aria-label="Nombre" class="name" maxlength="100" data-i="${i}" data-k="name" value="${esc(p.name)}" placeholder="Nombre"></td>${metrics.map(k=>`<td><input aria-label="${k}" type="number" min="0" max="9999" data-i="${i}" data-k="${k}" value="${p[k]||0}"></td>`).join('')}<td><button aria-label="Eliminar jugador" data-remove="${i}">×</button></td></tr>`).join('')}
fields.filter(k=>k!=='date').forEach(k=>$(k).addEventListener('input',()=>{current[k]=$(k).value;save()}));$('date').oninput=()=>{const parsed=parseSpanishDate($('date').value);$('date').setCustomValidity(parsed===null?'Usa una fecha válida en formato dd/mm/aaaa.':'');$('date').setAttribute('aria-invalid',String(parsed===null));if(parsed!==null){current.date=parsed;save()}};$('date').onchange=()=>{if(!$('date').checkValidity())$('date').reportValidity()};$('matchSearch').oninput=list;$('filterDate').oninput=list;$('clearSearch').onclick=()=>{$('matchSearch').value='';$('filterDate').value='';list()};$('matchList').onchange=()=>{const found=db.find(m=>m.id===$('matchList').value);if(found){current=found;draw()}else if(!$('matchList').value){current=emptyEditor();history.length=0;selectedAction=null;selectedReason=null;draw()}};$('new').onclick=()=>{current=fresh();db.unshift(current);save();draw()};$('add').onclick=()=>{current.players.push({pid:crypto.randomUUID(),number:'',name:'',...Object.fromEntries([...metrics,...detailMetrics].map(k=>[k,0]))});save();rows()};
$('matchFormat').onchange=()=>{const v=$('matchFormat').value;if(current.sets.some(s=>s.some(n=>n!==''&&+n>0))||current.courtEvents.length){$('matchFormat').value=current.bestOf===3?(current.decidingSetPoints===25?'3-25':'3-15'):'5';$('setWarning').textContent='El formato solo se puede modificar antes de comenzar el partido.';return}if(v==='5'){delete current.bestOf;delete current.decidingSetPoints}else{current.bestOf=3;current.decidingSetPoints=v==='3-25'?25:15}current.activeSet=0;history.length=0;renderSets();save();rows()};
$('sets').oninput=e=>{let el=e.target;if(el.dataset.set===undefined||+el.dataset.set>=matchMaxSets())return;el.value=el.value===''?'':Math.min(199,Math.max(0,Math.floor(+el.value||0)));current.sets[+el.dataset.set][+el.dataset.side]=el.value;if(matchFinished())current.status='Finalizado';else if(current.status==='Finalizado'||current.sets.some(s=>s.some(n=>n!==''&&+n>0)))current.status='En juego';$('status').value=current.status;history.length=0;save();quickRows()};
$('players').oninput=e=>{let el=e.target,k=el.dataset.k;if(!k)return;let p=current.players[+el.dataset.i];p[k]=k==='name'?el.value:k==='number'?Math.min(999,Math.max(0,Math.floor(+el.value||0))):Math.min(9999,Math.max(0,Math.floor(+el.value||0)));if(k!=='name')el.value=p[k];if(['at','kill','ae'].includes(k)){if(k==='at'){p.kill=Math.min(p.kill,p.at);p.ae=Math.min(p.ae,p.at-p.kill)}else p.at=Math.max(p.at,p.kill+p.ae)}if(['rt','rp','re'].includes(k)){if(k==='rt'){p.rp=Math.min(p.rp,p.rt);p.re=Math.min(p.re,p.rt-p.rp)}else p.rt=Math.max(p.rt,p.rp+p.re)}for(const [total,a,b] of [['se','seNet','seOut'],['ae','aeNet','aeOut']]){p[a]=Math.min(p[a]||0,p[total]);p[b]=Math.min(p[b]||0,p[total]-p[a])}history.length=0;quickRows();el.closest('tr').querySelectorAll('[data-k]').forEach(x=>{if(x!==el)x.value=p[x.dataset.k]});save()};
$('players').onclick=e=>{if(e.target.dataset.remove!==undefined&&confirm('¿Eliminar este jugador y sus estadísticas del partido?')){const removed=current.players[+e.target.dataset.remove];if(current.liberoOn&&[current.liberoOn.liberoId,current.liberoOn.centralId].includes(removed.pid)){alert('Devuelve primero la central a pista antes de eliminar a esta jugadora.');return}current.liberoLinks=current.liberoLinks.filter(l=>l.liberoId!==removed.pid&&l.centralId!==removed.pid);current.court=current.court.filter(id=>id!==removed.pid);current.statsPlayers=current.statsPlayers.filter(id=>id!==removed.pid);current.players.splice(+e.target.dataset.remove,1);history.length=0;save();rows()}};$('delete').onclick=()=>{if(!confirm('¿Eliminar este partido y sus estadísticas?'))return;db=db.filter(m=>m!==current);current=emptyEditor();save();draw()};
const reportColumns=[['ace','Aces'],['se','Errores de saque'],['kill','Ataques ganadores'],['ae','Errores de ataque'],['block','Bloqueos que suman punto'],['re','Errores de recepción'],['de','Errores de defensa']];
function report(){const t=totals(),[a,b]=result();return `<h1>Vóley Son Ferrer</h1><h2>Informe de partido · ${esc(current.rival||'Rival sin indicar')}</h2><p>${esc(spanishDate(current.date))} · ${esc(current.category)} · ${esc(current.competition)}<br>${esc(current.venue)} · ${esc(current.status)} · Resultado por sets: <b>${a} – ${b}</b></p><p>Sets (Son Ferrer / Rival): ${matchSets().map((s,i)=>s[0]!==''||s[1]!==''?`${i+1}: ${esc(s[0]||'0')} / ${esc(s[1]||'0')}`:'').filter(Boolean).join(' · ')||'Sin registrar'}</p><p>Puntos directos: ${t.ace+t.kill+t.block} · Eficacia de ataque: ${$('eff').textContent}</p><table><tr>${['Dorsal','Jugador/a',...reportColumns.map(([,label])=>label)].map(s=>`<th>${s}</th>`).join('')}</tr>${current.players.map(p=>`<tr><td>${esc(p.number)}</td><td>${esc(p.name)}</td>${reportColumns.map(([k])=>`<td>${p[k]||0}</td>`).join('')}</tr>`).join('')}<tr><th colspan="2">TOTAL</th>${reportColumns.map(([k])=>`<td>${t[k]}</td>`).join('')}</tr></table><p>Bolas fáciles sin jugar del equipo: ${current.easyBallErrors||0}</p><p>Errores genéricos: Son Ferrer ${genericCount('home')} · Rival ${genericCount('away')}</p>${rotationReport()}${opponentReport()}${courtReport()}<h3>Notas del cuerpo técnico</h3><p>${esc(current.notes||'Sin observaciones.').replace(/\n/g,'<br>')}</p><p>Eficacia de ataque = (ganadores − errores) / intentos. Puntos directos = aces + ataques ganadores + bloqueos punto. Para el resultado en sets se cuentan únicamente los completos.</p>${matchAnalysis()}`}
function matchAnalysis(){
 const rival=esc(current.rival||'el rival'),our=totals(),their=current.opponentStats||{};
 const n=(p,k)=>p[k]||0, direct=p=>n(p,'ace')+n(p,'kill')+n(p,'block');
 const errors=p=>['se','ae','re','de','ce','missed'].reduce((sum,k)=>sum+n(p,k),0);
 const oursLost=errors(our)+(current.easyBallErrors||0)+genericCount('home'),theirsLost=errors(their)+genericCount('away');
 const pct=(a,b)=>new Intl.NumberFormat('es-ES',{style:'percent',maximumFractionDigits:1}).format(a/b);
 const decimal=a=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:1}).format(a);
 const signed=a=>a>0?'+'+a:String(a);
 const cells=row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>';
 const table=(headers,rows)=>'<table><tr>'+headers.map(s=>'<th>'+s+'</th>').join('')+'</tr>'+rows.map(cells).join('')+'</table>';
 const head=t=>'<h4>'+t+'</h4>',para=t=>'<p>'+t+'</p>';
 const setData=matchSets().map((s,i)=>({i,score:s.map(Number),valid:s.every(v=>v!==''&&v!==null&&v!==undefined),entered:s.some(v=>v!==''&&v!==null&&v!==undefined),winner:setWinner(s,i)}));
 const played=setData.filter(s=>s.entered),completed=played.filter(s=>s.winner!==null),hasScore=played.length>0;
 const expectedFinal=completed.some(s=>s.winner!==null)&&matchFinished();
 const scoreKnown=hasScore&&played.every(x=>x.valid);
 const points=[0,1].map(side=>played.reduce((sum,s)=>sum+s.score[side],0)),[home,away]=result();
 const anyStats=direct(our)+direct(their)+oursLost+theirsLost+n(our,'at')+n(their,'at')+n(our,'rt')+n(their,'rt')>0;
 if(!played.length&&!anyStats)return '<h3>Análisis detallado del partido</h3>'+para('Todavía no hay marcador ni estadísticas suficientes para hacer el análisis.');
 const analysisTitle='<h3>Análisis detallado del partido</h3>';
 const deltas=[['bloqueo',n(our,'block')-n(their,'block')],['ataque ganador',n(our,'kill')-n(their,'kill')],['saque directo',n(our,'ace')-n(their,'ace')]].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
 const directGap=direct(our)-direct(their);
 const directReading=anyStats?('Puntos directos anotados: '+direct(our)+' de Son Ferrer y '+direct(their)+' de '+rival+'.'+(directGap?' '+(directGap>0?'Son Ferrer':rival)+' sumó '+Math.abs(directGap)+' más.':' No hubo diferencia en ese apartado.')+(deltas[0][1]?' La mayor diferencia en puntos directos fue en '+deltas[0][0]+' ('+signed(deltas[0][1])+' para Son Ferrer).':'')):'No hay estadísticas de jugadas anotadas para explicar el resultado.';
 const opening=(expectedFinal?('Son Ferrer '+(home>away?'ganó':'perdió')+' '+home+'–'+away+' en sets. '):('Sets completos: '+home+'–'+away+'. '))+
  (scoreKnown?'Marcador acumulado anotado: '+points.join('–')+'. ':hasScore?'Hay sets con el marcador incompleto. ':'')+directReading;
 const notes=current.courtEvents||[];
 let usedSnapshots=false;
 let setHtml='';
 if(played.length){
  const setRows=played.map(s=>{
   const [a,b]=s.score,margin=a-b;
   const displayed=s.valid?s.score.join('–'):current.sets[s.i].map(v=>v===''?'—':v).join('–');
   if(s.winner===null)return [s.i+1,displayed,s.valid?'Set sin cerrar; no cuenta como ganado.':'Marcador incompleto.'];
   const previous=setData[s.i-1];
   const snapshots=notes.filter(e=>e.set===s.i&&Array.isArray(e.score)&&e.score.length===2&&e.score.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=s.score[i])&&e.score.some(Boolean)&&e.score.some((v,i)=>v!==s.score[i])&&setWinner(e.score,s.i)===null);
   const worst=[...snapshots].filter(e=>e.score[1]>e.score[0]).sort((a,b)=>(b.score[1]-b.score[0])-(a.score[1]-a.score[0]))[0];
   const snap=worst??snapshots.at(-1);
   const opener=s.winner===0?(previous?.winner===1?'Ganado después de perder el anterior. ':'Ganado por '+margin+' puntos. '):'Perdido por '+(-margin)+' puntos. ';
   let detail=Math.abs(margin)<=2?'Set ajustado, decidido por dos puntos.':'';
   if(snap){
    usedSnapshots=true;
    const [x,y]=snap.score,pa=a-x,pb=b-y;
    detail=(s.winner===0&&x<y?'Remontó desde el ':s.winner===1&&x<y&&pa>pb?'Recortó desde el ':'Hay un registro en el ')+x+'–'+y+'. De ahí al final: '+pa+'–'+pb+' en puntos.';
   }
   return [s.i+1,displayed,(opener+detail).trim()];
  });
  setHtml=table(['Set','Marcador','Lectura'],setRows)+(usedSnapshots?para('Los parciales salen de los marcadores registrados. No indican rachas consecutivas ni permiten atribuir el cambio a una rotación concreta.'):'');
 }else setHtml=para('No hay parciales anotados para comparar los sets.');
 const rest=[points[0]-direct(our)-theirsLost,points[1]-direct(their)-oursLost];
 const balanceRows=[['Aces',n(our,'ace'),n(their,'ace')],['Ataques ganadores',n(our,'kill'),n(their,'kill')],['Bloqueos punto',n(our,'block'),n(their,'block')],['Errores identificados del contrario',theirsLost-genericCount('away'),oursLost-genericCount('home')],['Errores genéricos del contrario',genericCount('away'),genericCount('home')]];
 if(scoreKnown){
  balanceRows.push(['Sin jugada identificada',...rest.map(n=>Math.max(0,n))]);
  if(rest.some(d=>d<0))balanceRows.push(['Puntos atribuidos de más',...rest.map(n=>Math.max(0,-n))]);
  balanceRows.push(['Total en el marcador',...points]);
 }
 const balanceNote=!scoreKnown?para('No se puede conciliar el origen de los puntos sin el marcador completo de los sets anotados.'):
  (rest.some(d=>d>0)?para('Los puntos sin identificar sí están en el marcador. No es posible asignarlos a una jugada concreta con el registro disponible.'):'' )+
  (rest.some(d=>d<0)?para('En algún lado las acciones anotadas superan el marcador. Revisa las correcciones y posibles dobles anotaciones antes de interpretar el desglose.'):'' );
 const players=current.players.map((p,i)=>({p,i,d:direct(p),e:errors(p)})).filter(x=>x.d||x.e);
 const by=(f)=>[...players].sort((a,b)=>f(b)-f(a)||b.d-a.d||a.i-b.i);
 const label=({p,i})=>esc(p.name||('Jugadora '+(i+1)))+(p.number!==''&&p.number!=null?' (#'+esc(p.number)+')':'');
 const blockLeaders=by(x=>n(x.p,'block')).filter(x=>x.p.block).slice(0,4);
 const attackLeaders=by(x=>n(x.p,'kill')).filter(x=>x.p.kill);
 const scorers=by(x=>x.d).filter(x=>x.d>0),byBalance=by(x=>x.d-x.e).slice(0,5);
 const attack=p=>n(p,'at')?n(p,'kill')+' ganadores y '+n(p,'ae')+' errores de '+p.at+' intentos anotados ('+signed(n(p,'kill')-n(p,'ae'))+' netos; '+pct(n(p,'kill')-n(p,'ae'),p.at)+' de eficacia)':n(p,'kill')||n(p,'ae')?n(p,'kill')+' ganadores y '+n(p,'ae')+' errores; sin total de intentos para calcular la eficacia':'sin intentos registrados';
 const rec=p=>n(p,'re')+' errores'+(n(p,'rt')?' y '+n(p,'rp')+' recepciones positivas de '+p.rt+' anotadas':'');
 const defence=n(our,'de')+(current.easyBallErrors||0),attackErrors=n(our,'ae');
 const technical=anyStats?para('Bloqueo. '+n(our,'block')+' puntos de Son Ferrer frente a '+n(their,'block')+' de '+rival+'.'+(expectedFinal&&played.every(s=>s.winner!==null)&&completed.length&&our.block?' Media de '+decimal(our.block/completed.length)+' bloqueos punto por set.':'')+(blockLeaders.length?' Mayor aportación registrada: '+blockLeaders.map(x=>label(x)+' ('+x.p.block+')').join(', ')+'.':''))+
  para('Saque y recepción. Son Ferrer: '+n(our,'ace')+' aces y '+n(our,'se')+' fallos de saque; '+rival+': '+n(their,'ace')+' aces y '+n(their,'se')+' fallos. En recepción, Son Ferrer anotó '+rec(our)+'; '+rival+', '+rec(their)+'.'+(!our.rp||!their.rp?' La falta de recepciones positivas en algún registro impide valorar por sí solo la calidad global.':' Los porcentajes y recuentos solo describen lo anotado.'))+
  para('Ataque. Son Ferrer: '+attack(our)+'. '+rival+': '+attack(their)+'. Los intentos anotados pueden no incluir los balones que siguieron en juego.')+
  para('Defensa. '+n(our,'de')+' errores de Son Ferrer y '+n(their,'de')+' de '+rival+'.'+(current.easyBallErrors?' Para Son Ferrer constan además '+current.easyBallErrors+' bolas fáciles sin jugar.':'')+
  (oursLost&&attackErrors+defence?' Ataque y defensa reúnen '+(attackErrors+defence)+' de los '+oursLost+' errores anotados al Son Ferrer ('+pct(attackErrors+defence,oursLost)+').':'')+' Los recuentos no identifican por sí solos la causa de los fallos.') :para('No hay datos técnicos anotados. El marcador por sí solo no permite identificar fortalezas ni fallos.');
 const shown=byBalance.length?table(['Jugadora','Directos','Errores','Balance','Detalle anotado'],byBalance.map(x=>{
  const p=x.p, breakdown=[['ace','ace','aces'],['kill','ataque ganador','ataques ganadores'],['block','bloqueo punto','bloqueos punto']].filter(([k])=>p[k]).map(([k,s,pL])=>p[k]+' '+(p[k]===1?s:pL));
  const detail=(breakdown.length?breakdown.join(', '):'Sin puntos directos anotados')+(p.ae?'; errores de ataque: '+p.ae:'')+'.';
  return [label(x),x.d,x.e,signed(x.d-x.e),detail];
 }))+para('Balance orientativo: directos menos errores anotados. No mide tiempo en pista, dificultad, posición ni aportaciones que no se registraron.')+
 (byBalance[0].d-byBalance[0].e>0?para('Mejor balance registrado: '+label(byBalance[0])+' ('+signed(byBalance[0].d-byBalance[0].e)+').'):'')+
 (attackLeaders.length?para('Mayor aportación en ataque: '+label(attackLeaders[0])+' ('+attackLeaders[0].p.kill+' ataques ganadores; '+pct(attackLeaders[0].p.kill,our.kill)+' de los del equipo).'):'')+
 (scorers.length>1?para('Reparto de anotación: '+scorers.slice(0,3).map(label).join(', ')+' sumaron '+pct(scorers.slice(0,3).reduce((s,x)=>s+x.d,0),direct(our))+' de los puntos directos del equipo'+(scorers.length>3?'; con '+label(scorers[3])+', '+pct(scorers.slice(0,4).reduce((s,x)=>s+x.d,0),direct(our)):'')+'.'):'')
 :para('No hay acciones individuales suficientes para destacar aportaciones.');
 const drills=[
 [attackErrors,'Ataque fuera de sistema','Hacer series con colocación alejada de la red. Distinguir cuándo cerrar el punto y cuándo jugar profundo o buscar el bloqueo. Anotar ganador, fallo y balón que sigue en juego.'],
 [defence,'Defensa y cobertura','Alternar ataque de línea, diagonal y finta. Acordar quién cubre cada zona y revisar en vídeo el primer paso, la posición de salida y la llamada.'],
 [n(our,'se'),'Saque bajo presión','Alternar saques por zonas, incluyendo cinco intentos con marcador ajustado. Registrar si se logra la zona objetivo y cuántos saques se fallan.'],
 [n(our,'re'),'Primera recepción','Practicar saques entre receptoras, acordar quién llama y registrar tanto errores como recepciones controladas.'],
 [n(our,'ce'),'Colocación fuera de sistema','Practicar la salida desde recepción desplazada: alternar balón alto seguro y envío a la zona que permita seguir el punto.']
 ].filter(([count])=>count>0).sort((a,b)=>b[0]-a[0]).slice(0,2);
 const conclusion=(expectedFinal?'El '+home+'–'+away+' cierra el partido. ':'La lectura es provisional mientras falten sets completos. ')+
  (directGap>0?'La ventaja en puntos directos es el dato más favorable del Son Ferrer. ':directGap<0?'El rival anotó más puntos directos; es el primer contraste que conviene revisar. ':'')+
  (drills.length?'La primera prioridad a partir de los errores anotados es '+drills[0][1].toLowerCase()+'.':'Sin errores anotados no hay base para señalar una prioridad de mejora.')+
  (our.ace>our.se&&our.ace>their.ace?' Mantendría la presión del saque: '+our.ace+' aces frente a '+our.se+' fallos anotados.':'');
 return analysisTitle+para(opening)+head('1. Cómo cambió el partido, set a set')+setHtml+
  head('2. De dónde salieron los puntos')+table(['Origen','Son Ferrer',rival],balanceRows)+balanceNote+
  head('3. Qué funcionó y qué costó puntos')+technical+head('4. Aportaciones individuales')+shown+
  head('5. Qué trabajaría en el próximo entrenamiento')+(drills.length?drills.map(([count,title,tip])=>para(title+' ('+count+' errores anotados). '+tip)).join(''):para('No hay errores registrados suficientes para proponer prioridades a partir de este informe.'))+head('Conclusión')+para(conclusion);
}
function download(data,type,name){let u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000)}
$('pdf').onclick=()=>{$('report').innerHTML=report();window.print()};$('word').onclick=()=>download('\ufeff<html xmlns:w="urn:schemas-microsoft-com:office:word"><meta charset="utf-8"><style>body{font-family:Arial}table{border-collapse:collapse;width:100%;table-layout:fixed}td,th{border:1px solid #bbb;padding:5px;font-size:10px;white-space:normal;word-wrap:break-word;vertical-align:top}th{font-weight:bold}h1{color:#123c84}</style><body>'+report()+'</body></html>','application/msword','Son-Ferrer-'+current.date+'.doc');$('backup').onclick=()=>download(JSON.stringify({version:2,matches:db,teams},null,2),'application/json','Son-Ferrer-copia.json');$('restore').onclick=()=>$('file').click();
function valid(data){return validMatches(data)&&data.length>0}
$('file').onchange=async()=>{try{if($('file').files[0].size>5000000)throw Error();let imported=JSON.parse(await $('file').files[0].text());let data=normalizeMatches(Array.isArray(imported)?imported:imported.matches);const importedTeams=Array.isArray(imported)?[]:imported.teams;if(!valid(data)||!validTeams(importedTeams))throw Error();if(!confirm('Se añadirán los partidos de la copia como nuevos registros. ¿Continuar?'))return;if(importedTeams.length){const merged=[...teams,...importedTeams.map(t=>({...t,id:crypto.randomUUID()}))];if(!persistTeams(merged))throw Error();}data.forEach(m=>m.id=crypto.randomUUID());db.unshift(...data);current=emptyEditor();save();draw()}catch{alert('No se pudo importar. Selecciona una copia válida de Son Ferrer (máximo 5 MB).')}finally{$('file').value=''}};
const actionDefs=[['ace','Ace','positive'],['se','Error de saque','error'],['kill','Ataque ganador','positive'],['ae','Error de ataque','error'],['block','Bloqueo punto','positive'],['rp','Recepción positiva','positive'],['re','Error de recepción','error'],['de','Error en defensa','error'],['ce','Error de colocación','error'],['missed','Nadie va al balón · Bola fácil','error'],['generic','Error genérico','error']];
const detailMetrics=['seNet','seOut','aeNet','aeOut'];
const history=[];
let selectedAction=null;let selectedReason=null;
function statSnapshot(){return JSON.stringify(current)}
function quickRows(){
 const selected=actionDefs.find(d=>d[0]===selectedAction),needsReason=false,ready=selected&&(!needsReason||selectedReason);
 $('actionPicker').innerHTML=actionDefs.filter(([k])=>!['rp','ce','missed'].includes(k)).map(([k,label,style])=>'<button class="'+style+'" data-action="'+k+'" aria-pressed="'+(k===selectedAction)+'"><strong>'+label+'</strong>'+'</button>').join('');
 $('errorPicker').innerHTML=needsReason?['Net','Out'].map(r=>'<button data-reason="'+r+'" aria-pressed="'+(r===selectedReason)+'">'+(r==='Net'?'Red':'Fuera')+(r===selectedReason?' ✓':'')+'</button>').join(''):'';
 const label=selected?selected[1]+(needsReason&&selectedReason?' · '+(selectedReason==='Net'?'Red':'Fuera'):''):'';
 $('selectionHint').textContent=!selected?'Selecciona una estadística.':needsReason&&!selectedReason?'Elige si el error ha sido Red o Fuera.':selectedAction==='generic'?'Error genérico: elige qué equipo lo ha cometido.':selectedAction==='missed'?'Bola fácil sin jugar. Asigna el error al equipo.':'Seleccionada: '+label+'. Pulsa un jugador para sumar +1.';
 $('quickPlayers').innerHTML=selectedAction==='generic'?'<button class="assign-player team-error" data-generic-error="home"><strong>🔵 Error del Son Ferrer</strong><span>+1 al rival · '+genericCount('home')+'</span></button><button class="assign-player opponent-player" data-generic-error="away"><strong>Error del equipo contrario</strong><span>+1 al Son Ferrer · '+genericCount('away')+'</span></button>':selectedAction==='missed'?'<button class="assign-player team-error" data-team-error="true"><strong>Asignar al equipo · +1</strong><span>Nadie va al balón: '+(current.easyBallErrors||0)+'</span></button>':current.players.map((p,i)=>({p,i})).filter(({p})=>!current.courtConfigured||statsPlayerIds().includes(p.pid)).map(({p,i})=>'<button class="assign-player '+(p.role==='libero'?'libero-player':'')+'" data-player="'+i+'" '+(!ready?'disabled':'')+' aria-label="'+esc((ready?'Asignar '+label+' a ':'')+(p.name||'Jugador/a '+(i+1))+(p.number!==''?', dorsal '+p.number:''))+'" title="'+esc(p.name||'Jugador/a '+(i+1))+'"><span class="player-dorsal">'+esc(p.number!==''?'#'+p.number:'—')+'</span><strong class="player-name">'+esc(p.name||'Jugador/a '+(i+1))+(p.role==='libero'?' <span class="libero-tag">Líbero</span>':'')+'</strong>'+(ready?'<span class="player-count">'+actionCount(p,needsReason?selectedAction+selectedReason:selectedAction)+' · +1</span>':'')+'</button>').join('');
 if(selectedAction!=='generic')$('quickPlayers').innerHTML+='<button class="assign-player opponent-player" data-opponent="true" '+(!ready?'disabled':'')+'><strong class="player-name">Equipo contrario</strong></button>';
 const last=history[history.length-1];$('undo').disabled=!last||last.match!==current.id||last.after!==statSnapshot();
 if(!current.players.length&&selectedAction!=='missed'&&selectedAction!=='generic')$('actionStatus').textContent='Carga una plantilla o añade jugadores para empezar.';
}

function actionCount(p,k){return k==='at'?p.at-p.kill-p.ae:k==='rt'?p.rt-p.rp-p.re:p[k]||0}
function recordAction(i,k){
 const subtype=['seNet','seOut','aeNet','aeOut'].includes(k),base=subtype?k.slice(0,2):k;
 const p=current.players[i],def=actionDefs.find(d=>d[0]===base);if(!p||!def||(current.courtConfigured&&!statsPlayerIds().includes(p.pid))||base==='missed'||base==='generic')return;
 const keys=[k,...(subtype?[base]:[]),...(['kill','ae'].includes(base)?['at']:['rp','re'].includes(base)?['rt']:[])];
 if(keys.some(key=>(p[key]||0)>=9999)){$('actionStatus').textContent='Se ha alcanzado el límite del contador.';return}
 const pointSide=['ace','kill','block'].includes(base)?0:base==='rp'?null:1;if(pointSide!==null&&!canScore())return;const before=statSnapshot();if(pointSide!==null)addScore(pointSide);keys.forEach(key=>p[key]=(p[key]||0)+1);pushHistory(before);selectedAction=null;selectedReason=null;
 const saved=save();renderSets();rows();if(saved&&['ace','kill','block'].includes(base)){try{window.obsRecordHighlight?.(current.id,base,p);}catch{}}$('actionStatus').textContent=def[1]+(subtype?' · '+(k.endsWith('Net')?'Red':'Fuera'):'')+' · '+(p.name||'Jugador/a '+(i+1))+' · Pendiente de sincronizar';
 const btn=$('quickPlayers').querySelector('[data-player="'+i+'"]');if(btn)btn.focus({preventScroll:true});
}
function pushHistory(before){history.push({match:current.id,before,after:statSnapshot()});if(history.length>100)history.shift()}
function genericCount(side){return current.genericErrors?.[side]||0;}
function recordGenericError(side){if(!['home','away'].includes(side)||genericCount(side)>=9999||!hasOpenMatch()||!canScore())return;const before=statSnapshot();addScore(side==='home'?1:0);current.genericErrors={home:genericCount('home'),away:genericCount('away')};current.genericErrors[side]++;pushHistory(before);selectedAction=null;selectedReason=null;save();renderSets();rows();$('actionStatus').textContent='Error genérico · '+(side==='home'?'Son Ferrer · Punto rival':'Equipo contrario · Punto Son Ferrer')+' · Guardado pendiente de sincronizar';}
function recordTeamError(){if((current.easyBallErrors||0)>=9999||!canScore())return;const before=statSnapshot();addScore(1);current.easyBallErrors=(current.easyBallErrors||0)+1;pushHistory(before);selectedAction=null;selectedReason=null;save();renderSets();rows();$('actionStatus').textContent='Bola fácil sin jugar · Punto rival · Pendiente de sincronizar'}

$('actionPicker').onclick=e=>{const b=e.target.closest('button[data-action]');if(!b)return;selectedAction=b.dataset.action;selectedReason=null;quickRows();const active=$('actionPicker').querySelector('[data-action="'+selectedAction+'"]');if(active)active.focus({preventScroll:true})};
$('errorPicker').onclick=e=>{const b=e.target.closest('button[data-reason]');if(b){selectedReason=b.dataset.reason;quickRows()}};
$('quickPlayers').onclick=e=>{const generic=e.target.closest('button[data-generic-error]');if(generic){if(selectedAction==='generic')recordGenericError(generic.dataset.genericError);return;}if(e.target.closest('button[data-opponent]')){recordOpponentAction();return}if(e.target.closest('button[data-team-error]')){if(selectedAction==='missed')recordTeamError();return}const b=e.target.closest('button[data-player]');if(!b||!selectedAction)return;recordAction(+b.dataset.player,selectedAction)};
$('undo').onclick=()=>{const last=history[history.length-1];if(!last||last.match!==current.id||last.after!==statSnapshot())return;const previous=JSON.parse(history.pop().before);for(const field of ['genericErrors','startRotations'])if(!Object.hasOwn(previous,field))delete current[field];Object.assign(current,previous);save();try{window.obsCancelHighlight?.(current.id);}catch{}$('status').value=current.status;renderSets();rows();$('actionStatus').textContent=storageOK?'Última acción deshecha y guardada.':'Acción deshecha. No se pudo guardar: descarga una copia.'};


const teamsKey='sonferrer-teams-v1';let teams=[];let editingTeam=null;let rosterDraft=[{number:'',name:''}];
try{const data=JSON.parse(localStorage.getItem(teamsKey));if(validTeams(data))teams=data}catch{}
function validTeams(data){return Array.isArray(data)&&data.length<=1000&&data.every(t=>t&&typeof t.id==='string'&&typeof t.name==='string'&&t.name.trim()&&t.name.length<=100&&Array.isArray(t.players)&&t.players.length<=100&&t.players.every(p=>p&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=100&&(p.number===''||Number.isInteger(+p.number)&&+p.number>=0&&+p.number<=999)))}
function persistTeams(next){try{localStorage.setItem(teamsKey,JSON.stringify(next));teams=next;if(window.queueCloudSave)window.queueCloudSave();return true}catch{$('teamMessage').textContent='No se pudo guardar la plantilla. Descarga una copia antes de salir.';return false}}
function renderTeams(){const previous=$('teamSelect').value;$('teamSelect').innerHTML='<option value="">Elige un equipo</option>'+teams.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+' · '+t.players.length+' jugadores/as</option>').join('');$('teamSelect').value=teams.some(t=>t.id===previous)?previous:'';if(typeof renderTeamCalendar==='function')renderTeamCalendar();}
function editTeam(t){editingTeam=t?.id||null;$('teamName').value=t?.name||'';rosterDraft=t?t.players.map(p=>({number:p.number,name:p.name,role:p.role||'normal'})):[{number:'',name:''}];renderRoster();if(typeof renderTeamCalendar==='function')renderTeamCalendar();}
function teamPlayers(t){return t.players.map(p=>({pid:crypto.randomUUID(),name:p.name,number:p.number,role:p.role||'normal',...Object.fromEntries([...metrics,...detailMetrics].map(k=>[k,0]))}))}
$('teamSelect').onchange=()=>{editTeam(teams.find(t=>t.id===$('teamSelect').value));$('teamMessage').textContent=''};
$('blankTeam').onclick=()=>{$('teamSelect').value='';editTeam(null);$('teamManager').open=true};
$('fromMatch').onclick=()=>{if(!current.players.length){$('teamMessage').textContent='Este partido todavía no tiene jugadores.';return}rosterDraft=current.players.map(p=>({number:p.number,name:p.name,role:p.role||'normal'}));renderRoster();if(!$('teamName').value)$('teamName').value=current.category;$('teamManager').open=true;$('teamMessage').textContent='Jugadores copiados. Revisa la lista y pulsa Guardar plantilla.'};
$('saveTeam').onclick=()=>{const name=$('teamName').value.trim();const players=rosterDraft.map(p=>({number:String(p.number).trim(),name:p.name.trim(),role:p.role||'normal'})).filter(p=>p.number!==''||p.name!=='');const t={id:editingTeam||crypto.randomUUID(),name,players};if(!players.length||!validTeams([t])){$('teamMessage').textContent='Indica un nombre de equipo y entre 1 y 100 jugadores. Completa el nombre de cada jugador y, si lo indicas, un dorsal entre 0 y 999.';return}const duplicate=teams.find(x=>x.id!==t.id&&x.name.toLocaleLowerCase()===name.toLocaleLowerCase());if(duplicate){$('teamMessage').textContent='Ya existe una plantilla con ese nombre. Selecciónala para editarla.';return}const next=teams.some(x=>x.id===t.id)?teams.map(x=>x.id===t.id?t:x):[...teams,t];if(!persistTeams(next))return;renderTeams();$('teamSelect').value=t.id;editTeam(t);$('teamMessage').textContent='Plantilla guardada: '+name+'. Ya puedes crear un partido con todo el equipo.'};
$('deleteTeam').onclick=()=>{const t=teams.find(t=>t.id===$('teamSelect').value);if(!t)return;if(!confirm('¿Eliminar la plantilla '+t.name+'? Los partidos ya guardados se conservan.'))return;if(persistTeams(teams.filter(x=>x.id!==t.id))){editTeam(null);renderTeams();$('teamMessage').textContent='Plantilla eliminada.'}};
function applyTeam(newMatch){if(!newMatch&&!hasOpenMatch())return;const t=teams.find(t=>t.id===$('teamSelect').value);if(!t){$('teamMessage').textContent='Selecciona primero un equipo guardado.';return}if(!newMatch&&current.players.length&&!confirm('Se sustituirán los jugadores y se pondrán sus estadísticas a cero en este partido. ¿Continuar?'))return;if(newMatch){current=fresh();db.unshift(current)}current.players=teamPlayers(t);current.court=[];current.courtConfigured=false;current.courtEvents=[];current.statsPlayers=[];current.liberoLinks=[];current.liberoOn=null;current.category=t.name;history.length=0;selectedAction=null;save();draw();$('teamMessage').textContent=t.name+': '+t.players.length+' jugadores cargados con las estadísticas a cero.';}
$('newWithTeam').onclick=()=>applyTeam(true);$('loadTeam').onclick=()=>applyTeam(false);

$('unlockFinished').onclick=()=>{approveFinished(current);renderFinishedProtection()};$('lockFinished').onclick=()=>{finalEditSession='';renderFinishedProtection()};
db=normalizeMatches(db);current=db.find(m=>m.id===current.id)||emptyEditor();draw();


function renderRoster(){
 $('rosterRows').innerHTML=rosterDraft.map((p,i)=>'<div class="roster-row"><label>Dorsal<input aria-label="Dorsal del jugador '+(i+1)+'" type="number" min="0" max="999" step="1" data-roster-i="'+i+'" data-roster-field="number" value="'+esc(p.number)+'" placeholder="7"></label><label>Jugador/a<input aria-label="Nombre del jugador '+(i+1)+'" maxlength="100" data-roster-i="'+i+'" data-roster-field="name" value="'+esc(p.name)+'" placeholder="Nombre y apellidos"></label><label class="roster-role">Posición<select aria-label="Posición del jugador '+(i+1)+'" data-roster-i="'+i+'" data-roster-field="role">'+schemaPlayerRoles.map(r=>'<option value="'+r+'" '+((p.role||'normal')===r?'selected':'')+'>'+({normal:'Otra',central:'Central',colocadora:'Colocadora',opuesta:'Opuesta',punta:'Punta',libero:'L · Líbero'}[r])+'</option>').join('')+'</select></label><button data-roster-remove="'+i+'" aria-label="Quitar jugador '+(i+1)+' de la plantilla">×</button></div>').join('');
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

function renderSets(){$('sets').innerHTML=matchSets().map((s,i)=>`<label class="set">SET ${i+1}<div><input aria-label="Son Ferrer set ${i+1}" type="number" min="0" max="199" data-set="${i}" data-side="0" value="${s[0]}"> / <input aria-label="Rival set ${i+1}" type="number" min="0" max="199" data-set="${i}" data-side="1" value="${s[1]}"></div></label>`).join('');}
initializeLive();





function recordOpponentAction(){
 const base=selectedAction,needsReason=false,def=actionDefs.find(d=>d[0]===base);if(!def||needsReason&&!selectedReason)return;if(base==='generic'){recordGenericError('away');return;}
 const k=needsReason?base+selectedReason:base,p=current.opponentStats;
 const keys=[k,...(needsReason?[base]:[]),...(['kill','ae'].includes(base)?['at']:['rp','re'].includes(base)?['rt']:[])];
 if(keys.some(k=>(p[k]||0)>=9999))return;
 const side=['ace','kill','block'].includes(base)?1:base==='rp'?null:0;
 if(side!==null&&!canScore())return;
 const before=statSnapshot();if(side!==null)addScore(side);keys.forEach(k=>p[k]=(p[k]||0)+1);pushHistory(before);selectedAction=null;selectedReason=null;save();renderSets();rows();$('actionStatus').textContent=def[1]+' · Equipo contrario · Guardado pendiente de sincronizar';
}
function opponentReport(){
 const p=current.opponentStats||{};
 const rivalScore=matchSets().reduce((sum,set)=>sum+(+set[1]||0),0);
 const direct=['ace','kill','block'].reduce((sum,k)=>sum+(p[k]||0),0);
 const ourStats=totals();
 const ourErrors=['se','ae','re','de','ce'].reduce((sum,k)=>sum+(ourStats[k]||0),(current.easyBallErrors||0)+genericCount('home'));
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
  stats.filter(([k,,detail])=>!detail||p[k]>0).map(([k,label])=>'<tr><td>'+label+'</td><td>'+(p[k]||0)+'</td></tr>').join('')+'<tr><td>Errores genéricos del rival</td><td>'+genericCount('away')+'</td></tr></table>';
}
