function renderLiveScore(){
 const active=current.activeSet||0,s=current.sets[active];
 $('activeSet').innerHTML=matchSets().map((set,i)=>'<option value="'+i+'" '+(i===active?'selected':'')+'>Set '+(i+1)+'</option>').join('');
 $('liveScore').textContent=(s[0]||0)+' – '+(s[1]||0);
 const finished=matchFinished()||setWinner(s,active)!==null;
 $('homePoint').disabled=finished;$('awayPoint').disabled=finished;
 $('removeHomePoint').disabled=(+s[0]||0)<=0;$('removeAwayPoint').disabled=(+s[1]||0)<=0;
}
function canScore(){
 const i=current.activeSet||0,s=current.sets[i];
 if(current.bestOf===3&&i>0&&matchSets().slice(0,i).some((set,j)=>setWinner(set,j)===null)){$('actionStatus').textContent='Termina el set anterior antes de seguir.';return false}
 if(matchFinished()){$('actionStatus').textContent='Partido finalizado. Usa Deshacer o corrige el marcador de sets.';return false}
 if(setWinner(s,i)!==null){$('actionStatus').textContent='Este set ya ha terminado. Selecciona el siguiente set.';return false}
 if(s.some(n=>+n>=199)){$('actionStatus').textContent='Se ha alcanzado el límite del marcador.';return false}
 return true;
}
function addScore(side){
 const i=current.activeSet||0,s=current.sets[i];current.sets[i]=[String(+s[0]||0),String(+s[1]||0)];current.sets[i][side]=String(+current.sets[i][side]+1);
 current.status='En juego';
 if(setWinner(current.sets[i],i)!==null){if(matchFinished())current.status='Finalizado';else if(i<matchMaxSets()-1)current.activeSet=i+1}
 $('status').value=current.status;
}
function manualPoint(side){if(!canScore())return;const before=statSnapshot(),set=(current.activeSet||0)+1;addScore(side);pushHistory(before);save();renderSets();rows();$('actionStatus').textContent='Punto '+(side===0?'Son Ferrer':'rival')+' · Set '+set+' · Sin estadística individual'}
function removePoint(side){
 if(![0,1].includes(side))return;
 const i=current.activeSet||0,points=+current.sets[i][side]||0;
 if(points<=0){$('actionStatus').textContent='No se pueden restar puntos: el marcador ya está a cero.';return}
 const before=statSnapshot();current.sets[i][side]=String(points-1);
 if(matchFinished())current.status='Finalizado';else if(current.status==='Finalizado')current.status='En juego';
 $('status').value=current.status;pushHistory(before);save();renderSets();rows();
 $('actionStatus').textContent='−1 punto '+(side===0?'Son Ferrer':'rival')+' · Set '+(i+1)+' · Corrección del marcador; estadísticas conservadas.';
}
function courtPlayer(id){return current.players.find(p=>p.pid===id)}
function playerLabel(p){return (p.number!==''?'#'+p.number+' · ':'')+(p.name||'Sin nombre')+(p.role==='libero'?' · L':'')}
function renderCourt(){renderLibero();
 const selected=current.courtConfigured?statsPlayerIds():[];
 $('courtSummary').textContent=current.courtConfigured?selected.length+' de 8 seleccionadas · '+current.court.length+' en pista':'Sin selección: se muestran todas las jugadoras.';
 const choices=$('courtChoices');
 choices.innerHTML=current.players.map(p=>'<label class="'+(p.role==='libero'?'libero-choice':'')+'"><input type="checkbox" data-court-player="'+esc(p.pid)+'" '+(selected.includes(p.pid)?'checked':'')+'>'+esc(playerLabel(p))+'</label>').join('');
 $('subHistory').innerHTML=[...current.courtEvents].reverse().map(event=>'<div class="sub-log">Set '+(event.set+1)+' · '+esc(event.score.join(' – '))+' · '+(event.kind==='lineup'?'Pista: '+event.players.map(p=>esc(playerLabel(p))).join(', '):(event.kind==='libero'?'Relevo líbero · no cuenta como cambio · ':'')+'Sale '+esc(playerLabel(event.out))+' → Entra '+esc(playerLabel(event.in)))+'</div>').join('')||'<p class="muted">Sin cambios registrados.</p>';
}
function courtEventBase(){return{set:current.activeSet||0,score:current.sets[current.activeSet||0].map(n=>+n||0),at:new Date().toISOString()}}
function courtPerson(p){return{pid:p.pid,name:p.name,number:p.number}}
function toggleCourtPlayer(id,checked){
 const player=courtPlayer(id);if(!player)return false;
 const selected=current.courtConfigured?statsPlayerIds():[];
 const next=checked?[...new Set([...selected,id])]:selected.filter(pid=>pid!==id);
 const players=next.map(courtPlayer).filter(Boolean);
 const normal=players.filter(p=>p.role!=='libero'),liberos=players.filter(p=>p.role==='libero');
 if(normal.length>6||liberos.length>2){$('courtMessage').textContent='Máximo 6 jugadoras de pista y 2 líberos. Desmarca una antes de marcar otra.';return false}
 const before=statSnapshot();
 current.statsPlayers=next;current.courtConfigured=true;
 const pair=current.liberoOn;
 if(pair&&(!next.includes(pair.liberoId)||!next.includes(pair.centralId)))current.liberoOn=null;
 current.court=normal.map(p=>current.liberoOn?.centralId===p.pid?current.liberoOn.liberoId:p.pid);
 const event={...courtEventBase(),kind:'lineup',viaTicks:true,players:current.court.map(pid=>courtPerson(courtPlayer(pid)))};
 const last=current.courtEvents[current.courtEvents.length-1];
 if(last?.viaTicks&&last.set===event.set&&last.score.every((n,i)=>n===event.score[i]))current.courtEvents[current.courtEvents.length-1]=event;
 else if(current.courtEvents.length<1000)current.courtEvents.push(event);
 pushHistory(before);save();rows();$('courtMessage').textContent=next.length?next.length+' seleccionadas. Cambio guardado.':'Ninguna jugadora seleccionada.';
 return true;
}
function courtReport(){return '<h3>Pista y cambios</h3><p>En pista al cerrar el informe: '+(current.court.map(courtPlayer).filter(Boolean).map(p=>esc(playerLabel(p))).join(', ')||'Sin configurar')+'</p>'+current.courtEvents.map(event=>'<p>Set '+(event.set+1)+' · '+event.score.join(' – ')+' · '+(event.kind==='lineup'?'Pista: '+event.players.map(p=>esc(playerLabel(p))).join(', '):(event.kind==='libero'?'Relevo líbero · no cuenta como cambio · ':'')+'Sale '+esc(playerLabel(event.out))+' → Entra '+esc(playerLabel(event.in)))+'</p>').join('')}
function initializeLive(){initializeLibero();
 $('homePoint').onclick=()=>manualPoint(0);$('awayPoint').onclick=()=>manualPoint(1);
 $('removeHomePoint').onclick=()=>removePoint(0);$('removeAwayPoint').onclick=()=>removePoint(1);
 $('activeSet').onchange=()=>{const i=+$('activeSet').value;if(!Number.isInteger(i)||i<0||i>=matchMaxSets())return;current.activeSet=i;history.length=0;save();quickRows()};
 $('openCourt').onclick=()=>{$('courtManager').open=!$('courtManager').open};
 $('courtChoices').onchange=e=>{const input=e.target,id=input.dataset.courtPlayer;if(!courtPlayer(id))return;if(!toggleCourtPlayer(id,input.checked)){input.checked=!input.checked;return}const checkbox=Array.from($('courtChoices').querySelectorAll('[data-court-player]')).find(el=>el.dataset.courtPlayer===id);if(checkbox)checkbox.focus({preventScroll:true})};
}

function renderLibero(){
 $('playerRoles').innerHTML=current.players.map(p=>'<label class="role-row"><span>'+esc(playerLabel(p))+'</span><select data-player-role="'+esc(p.pid)+'" aria-label="Posición de '+esc(p.name)+'">'+schemaPlayerRoles.map(r=>'<option value="'+r+'" '+(p.role===r?'selected':'')+'>'+({normal:'Otra',central:'Central',colocadora:'Colocadora',opuesta:'Opuesta',punta:'Punta',libero:'Líbero'}[r])+'</option>').join('')+'</select></label>').join('');
 const liberos=current.players.filter(p=>p.role==='libero'),centrals=current.players.filter(p=>p.role==='central');
 $('liberoLinksEditor').innerHTML=liberos.map(l=>{const links=current.liberoLinks.filter(x=>x.liberoId===l.pid);return '<div class="libero-link"><strong>'+esc(playerLabel(l))+' · Líbero</strong>'+[0,1].map((slot)=>'<label>Central '+(slot+1)+'<select data-link-libero="'+esc(l.pid)+'" data-link-slot="'+slot+'"><option value="">Sin vincular</option>'+centrals.map(c=>'<option value="'+esc(c.pid)+'" '+(links[slot]?.centralId===c.pid?'selected':'')+'>'+esc(playerLabel(c))+'</option>').join('')+'</select></label>').join('')+'</div>'}).join('')||'<p class="muted">Marca primero una jugadora como Líbero.</p>';
 if(current.liberoOn){const pair=current.liberoOn,c=courtPlayer(pair.centralId),l=courtPlayer(pair.liberoId);$('liberoQuick').innerHTML=c&&l?'<button class="return-libero" data-libero-return="true">↩ Vuelve '+esc(playerLabel(c))+' · Sale '+esc(l.name)+'<br>Relevo líbero · Sin cambio</button>':''}
 else $('liberoQuick').innerHTML=current.liberoLinks.map(link=>{const l=courtPlayer(link.liberoId),c=courtPlayer(link.centralId);if(!l||!c)return '';return '<button data-libero-enter="'+esc(l.pid)+'" data-central="'+esc(c.pid)+'" '+(!current.courtConfigured||!current.court.includes(c.pid)||current.court.includes(l.pid)?'disabled':'')+'>Entra '+esc(playerLabel(l))+' por '+esc(playerLabel(c))+'<br>Relevo líbero · Sin cambio</button>'}).join('');
}
function changePlayerRole(id,role){const p=courtPlayer(id);if(!p||!schemaPlayerRoles.includes(role))return;
 if(current.liberoOn&&[current.liberoOn.liberoId,current.liberoOn.centralId].includes(id)){$('liberoMessage').textContent='Devuelve primero la central a pista antes de cambiar estas posiciones.';renderLibero();return}
 if(p.role==='libero'&&role!=='libero'&&current.statsPlayers.includes(id)&&current.statsPlayers.filter(x=>courtPlayer(x)?.role!=='libero').length>=6){$('liberoMessage').textContent='Desmarca primero a esta jugadora: ya hay seis de pista.';renderLibero();return}
 if(role==='libero'&&current.court.includes(id)){$('liberoMessage').textContent='Quita primero a esta jugadora de la alineación normal para designarla líbero.';renderLibero();return}
 if(role==='libero'&&current.statsPlayers.includes(id)&&current.statsPlayers.filter(x=>courtPlayer(x)?.role==='libero'&&x!==id).length>=2){$('liberoMessage').textContent='La selección ya tiene dos líberos. Quita una de la selección antes de añadir otra.';renderLibero();return}const before=statSnapshot();p.role=role;current.liberoLinks=current.liberoLinks.filter(l=>courtPlayer(l.liberoId)?.role==='libero'&&courtPlayer(l.centralId)?.role==='central');pushHistory(before);save();rows();$('liberoMessage').textContent='Posición guardada en este partido.';
}
function setLiberoLink(liberoId,slot,centralId){
 if(current.liberoOn){$('liberoMessage').textContent='Devuelve primero la central a pista para editar los vínculos.';renderLibero();return}
 if(courtPlayer(liberoId)?.role!=='libero'||![0,1].includes(slot)||centralId&&courtPlayer(centralId)?.role!=='central')return;
 const own=current.liberoLinks.filter(l=>l.liberoId===liberoId);if(centralId&&own.some((l,i)=>i!==slot&&l.centralId===centralId)){$('liberoMessage').textContent='Elige dos centrales diferentes.';renderLibero();return}
 const before=statSnapshot();const selected=[own[0]?.centralId||'',own[1]?.centralId||''];selected[slot]=centralId;current.liberoLinks=[...current.liberoLinks.filter(l=>l.liberoId!==liberoId),...selected.filter(Boolean).map(id=>({liberoId,centralId:id}))];pushHistory(before);save();rows();$('liberoMessage').textContent='Vínculo guardado. Los botones rápidos aparecen junto a los jugadores.';
}
function liberoRelay(liberoId,centralId,returning=false){
 const l=courtPlayer(liberoId),c=courtPlayer(centralId);if(!l||!c||l.role!=='libero'||c.role!=='central'||!current.courtConfigured)return;
 if(current.courtEvents.length>=1000){$('actionStatus').textContent='Se ha alcanzado el límite del historial.';return}
 if(returning){if(current.liberoOn?.liberoId!==liberoId||current.liberoOn?.centralId!==centralId||!current.court.includes(liberoId)||current.court.includes(centralId))return}
 else if(current.liberoOn||current.court.some(id=>courtPlayer(id)?.role==='libero')||!current.court.includes(centralId)||current.court.includes(liberoId)||!current.liberoLinks.some(p=>p.liberoId===liberoId&&p.centralId===centralId))return;
 if(!returning&&current.statsPlayers.length&& !current.statsPlayers.includes(liberoId)&&current.statsPlayers.filter(id=>courtPlayer(id)?.role==='libero').length>=2){$('actionStatus').textContent='Selecciona primero esta líbero en el grupo de estadísticas.';return}const before=statSnapshot(),out=returning?l:c,incoming=returning?c:l;current.court[current.court.indexOf(out.pid)]=incoming.pid;current.liberoOn=returning?null:{liberoId,centralId};
 current.courtEvents.push({...courtEventBase(),kind:'libero',out:courtPerson(out),in:courtPerson(incoming)});pushHistory(before);save();rows();$('actionStatus').textContent='Relevo líbero · Sale '+out.name+' → Entra '+incoming.name+' · No cuenta como cambio';
}
function initializeLibero(){
 $('playerRoles').onchange=e=>{if(e.target.dataset.playerRole)changePlayerRole(e.target.dataset.playerRole,e.target.value)};
 $('liberoLinksEditor').onchange=e=>{if(e.target.dataset.linkLibero)setLiberoLink(e.target.dataset.linkLibero,+e.target.dataset.linkSlot,e.target.value)};
 $('liberoQuick').onclick=e=>{const back=e.target.closest('button[data-libero-return]');if(back&&current.liberoOn){liberoRelay(current.liberoOn.liberoId,current.liberoOn.centralId,true);return}const b=e.target.closest('button[data-libero-enter]');if(b)liberoRelay(b.dataset.liberoEnter,b.dataset.central)};
}


function statsPlayerIds(){
 if(!current.courtConfigured)return current.players.map(p=>p.pid);
 const base=current.statsPlayers?.length||current.courtEvents.some(e=>e.viaTicks)?[...current.statsPlayers]:[...current.court,...current.players.filter(p=>p.role==='libero').slice(0,2).map(p=>p.pid),...(current.liberoOn?[current.liberoOn.centralId]:[])];
 return [...new Set([...base,...current.court])].filter(id=>courtPlayer(id));
}

