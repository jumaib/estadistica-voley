// Official FVIB calendar snapshots, checked 07/11/2026. Copa fixtures are refreshed independently from the trip app.
const copaSource='https://esvoley.es/voleibol/competiciones-de-menores/copas-de-espana/copa-de-espana-2026-almeria/resultados';
const copaSlug=s=>searchText(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function copaFixture(m){return {id:('copa-2026-'+copaSlug(m.fase)+'-'+copaSlug(m.rival)).slice(0,100),date:'2026-12-'+String(m.dia).padStart(2,'0'),time:m.hora,rival:m.rival,venue:m.pabellon+' · Pista '+m.pista,phase:m.fase,round:m.fase,bestOf:3,decidingSetPoints:15}}
let copaFixtures=[{"dia":27,"hora":"11:30","rival":"Las Flores Plaza de España","pabellon":"Antonio Rivera","pista":1,"fase":"Grupo F"},{"dia":27,"hora":"20:30","rival":"VP Madrid Negro B C.E.","pabellon":"Moisés Ruiz","pista":3,"fase":"Grupo F"},{"dia":28,"hora":"11:30","rival":"Vallbona Protegim Cadet B","pabellon":"Máximo Cuervo","pista":3,"fase":"Grupo F"}].map(copaFixture);
let copaFetchBusy=false;
async function refreshCopaFixtures(){if(copaFetchBusy)return;copaFetchBusy=true;try{const options={cache:'no-store',...(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(7000)}:{})};let res;try{res=await fetch('https://son-ferrer-copa-almeria-2026.jumaib.workers.dev/api/partidos',{...options,credentials:'omit',mode:'cors'});if(!res.ok)throw Error('calendar response')}catch{res=await fetch('/api/copa-fixtures',{...options,...(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(7000)}:{}),credentials:'same-origin'})}if(!res.ok)return;const data=await res.json();if(!Array.isArray(data)||data.length<3||data.length>20)return;const next=data.map(copaFixture);if(next.some(m=>!m.rival||!m.phase||!/^2026-12-(2[7-9]|30)$/.test(m.date))||new Set(next.map(m=>m.id)).size!==next.length)return;if(JSON.stringify(next)!==JSON.stringify(copaFixtures)){copaFixtures=next;renderTeamCalendar()}}catch{}finally{copaFetchBusy=false}}
function teamCalendar(t){
 if(!t)return null;
 if(t.id==='sonferrer-cadete-azul'||searchText(t.name)==='cadete azul')return {id:8259,fixtures:[...cadetFixtures,...copaFixtures].sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)),title:'Cadete femenina · Liga y Copa de España'};
 if(t.id==='sonferrer-infantil-azul'||searchText(t.name)==='infantil azul')return {id:8245,fixtures:infantilFixtures,title:'Infantil femenina · 1.ª División'};
 return null;
}
const calendarPanel=document.createElement('section');calendarPanel.className='panel';calendarPanel.id='cadetCalendar';calendarPanel.hidden=true;
calendarPanel.innerHTML='<h2 id="calendarTitle"></h2><p id="calendarDescription"></p><div id="calendarContent"><label>Selecciona el partido<select id="fixtureSelect"></select></label><p id="fixtureDetail" class="notice"></p><div class="actions"><button id="openFixture" class="primary">Abrir partido con este equipo</button><a id="calendarSource" target="_blank" rel="noopener noreferrer">Ver calendario oficial</a></div><p class="notice">Liga: calendario consultado el 07/11/2026. Copa: se actualiza con el calendario de Almería. Las fechas y horas pueden cambiar.</p></div><p id="fixtureMessage" role="status"></p>';
const teamPanel=$('teamSelect').closest('.panel');$('matchSearch').closest('.panel').before(teamPanel);teamPanel.after(calendarPanel);
let displayedCalendar=null;
function fixtureLabel(f){return (f.bestOf===3?'Copa · '+f.phase:'J'+f.round)+' · '+spanishDate(f.date)+(f.time?' '+f.time:'')+' · '+f.rival+' · '+f.venue}
function fixtureDetails(){const c=teamCalendar(teams.find(t=>t.id===$('teamSelect').value)),f=c?.fixtures.find(f=>f.id===$('fixtureSelect').value);$('calendarSource').href=f?.bestOf===3?copaSource:'https://www.voleibolib.net/clasificaciones?id='+c?.id;$('fixtureDetail').textContent=f?(f.bestOf===3?'Copa de España · '+f.phase:'Jornada '+f.round)+' · '+spanishDate(f.date)+' · '+(f.time||'Hora pendiente')+' · '+f.venue+' · '+f.rival:''}
function renderTeamCalendar(){
 const t=teams.find(t=>t.id===$('teamSelect').value),c=teamCalendar(t);calendarPanel.hidden=!t;if(!t)return;
 $('calendarTitle').textContent='Calendario · '+t.name;$('calendarContent').hidden=!c;
 $('calendarDescription').textContent=c?'LORACAR CV SON FERRER · '+c.title+' · '+c.fixtures.length+' partidos':'Este equipo todavía no tiene calendario asociado.';
 $('fixtureMessage').textContent=c?'Selecciona el partido. Se cargarán las jugadoras de '+t.name+'.':'Puedes crear un partido nuevo con su plantilla.';
 if(!c)return;
 const calendarKey=c.id+':'+c.fixtures.map(f=>[f.id,f.date,f.time,f.venue].join('|')).join(';');if(displayedCalendar!==calendarKey){const old=$('fixtureSelect').value;$('fixtureSelect').innerHTML=c.fixtures.map(f=>'<option value="'+esc(f.id)+'">'+esc(fixtureLabel(f))+'</option>').join('');const next=c.fixtures.find(f=>f.date>=new Date().toLocaleDateString('sv-SE'));if(c.fixtures.some(f=>f.id===old))$('fixtureSelect').value=old;else if(next)$('fixtureSelect').value=next.id;displayedCalendar=calendarKey}
 $('calendarSource').href='https://www.voleibolib.net/clasificaciones?id='+c.id;fixtureDetails();
}
$('teamSelect').addEventListener('change',renderTeamCalendar);$('fixtureSelect').onchange=fixtureDetails;
$('openFixture').onclick=()=>{
 const t=teams.find(t=>t.id===$('teamSelect').value),c=teamCalendar(t),f=c?.fixtures.find(f=>f.id===$('fixtureSelect').value);if(!f)return;
 let m=db.find(m=>m.id===f.id)||db.find(m=>m.date===f.date&&searchText(m.rival)===searchText(f.rival)&&searchText(m.category)===searchText(t.name));const existing=!!m;
 if(!m){m=fresh();m.id=f.id;m.rival=f.rival;m.date=f.date;m.category=t.name;if(f.bestOf===3){m.bestOf=3;m.decidingSetPoints=f.decidingSetPoints;m.competition='Copa de España · Almería 2026 · '+f.phase;m.venue='Neutral';m.notes='Copa de España · '+f.phase+' · '+spanishDate(f.date)+' · Hora: '+f.time+' · '+f.venue+'\nCalendario oficial: '+copaSource}else{m.competition='Insular Escolar Mallorca · '+(c.id===8259?'Cadete femenina · 2.ª División A':c.title)+' · Liga 2 vueltas';m.venue=f.venue;m.notes='Jornada '+f.round+' · '+spanishDate(f.date)+' · '+(f.time?'Hora: '+f.time:'Hora pendiente de publicación')+'\nCalendario FVIB: https://www.voleibolib.net/clasificaciones?id='+c.id+'\nDatos consultados el 07/11/2026.'}m.players=teamPlayers(t);db.unshift(m)}
 current=m;history.length=0;selectedAction=null;selectedReason=null;courtDraftFor=null;$('matchSearch').value='';$('filterDate').value='';save();draw();syncMobileStep();$('fixtureMessage').textContent=existing?'Partido guardado abierto. Se conservan tus estadísticas y jugadoras.':'Partido creado con los datos del calendario y las jugadoras de '+t.name+'.';$('rival').scrollIntoView({behavior:'smooth',block:'center'});
};
renderTeamCalendar();
void refreshCopaFixtures();window.addEventListener('online',()=>void refreshCopaFixtures());setInterval(()=>void refreshCopaFixtures(),120000);
