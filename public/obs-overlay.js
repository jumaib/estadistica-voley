(() => {
 const $=id=>document.getElementById(id);
 const token=new URLSearchParams(location.hash.slice(1)).get('token')||'';
 const demo=new URLSearchParams(location.search).get('demo')==='1';
 const monitor=new URLSearchParams(location.search).get('monitor')==='1'&&!demo;
 if(monitor){document.body.classList.add('monitor');$('monitorInfo').hidden=false;}
 let state=null,updated=0,lastContact=0,pending=false,renderedEvent='',renderedSlot=-1,invalid=false,renderedHighlight='';
 const create=(tag,cls,t)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(t!==undefined)x.textContent=t;return x;};
 function playerCard(p,label){
   const box=create('div','');if(label)box.append(create('div','subLabel '+(label==='SALE'?'out':'in'),label));
   box.append(create('div','jersey',p.number||'–'));box.append(create('div','name',p.name||('Dorsal '+(p.number||'–'))));return box;
 }
 const highlightTitles={ace:['⚡','ACE · SAQUE DIRECTO'],kill:['🏐','REMATE GANADOR'],block:['✦','BLOQUEO PUNTO']};
 function renderHighlight(fresh){const box=$('highlight'),h=state?.highlight,t=highlightTitles[h?.kind];const visible=!!(h&&t&&fresh&&Date.now()-h.at>=-3000&&Date.now()-h.at<3500&&!(state.event?.kind==='presentation'&&Date.now()-state.event.at<state.event.players.length*4300));box.hidden=!visible;if(!visible){renderedHighlight='';return;}if(renderedHighlight===h.id)return;renderedHighlight=h.id;const banner=create('div','highlightBanner highlight-'+h.kind);banner.append(create('span','highlightIcon',t[0]),create('span','highlightTitle',t[1]));if(h.player?.number||h.player?.name)banner.append(create('span','highlightPlayer',[h.player.number?'#'+h.player.number:'',h.player.name||''].filter(Boolean).join(' · ')));box.replaceChildren(banner);}
 function render(){
   const fresh=demo||Date.now()-lastContact<15000;
   $('score').hidden=!state;
   if(monitor){const m=$('monitorInfo');m.textContent=invalid?'Enlace OBS no válido':!state?'Esperando a que se conecte un partido desde estadísticas':(!fresh||Date.now()-updated>22000?'Sin señal reciente · último marcador recibido':'Vista en directo del marcador y los gráficos OBS');}
   if(!state){$('notice').hidden=true;$('highlight').hidden=true;renderedHighlight='';renderedEvent='';renderedSlot=-1;return;}
   $('score').classList.toggle('stale',!fresh||(!demo&&Date.now()-updated>22000));const size=Number.isInteger(state.size)&&state.size>=60&&state.size<=120?state.size:75;$('score').style.transformOrigin='top left';$('score').style.transform='scale('+(size/100)+')';
   $('home').textContent=state.home;$('away').textContent=state.away;
   $('setLabel').textContent=state.finished?'FINAL':'SET '+state.set;
   $('hs').textContent=state.sets[0];$('as').textContent=state.sets[1];$('hp').textContent=state.points[0];$('ap').textContent=state.points[1];renderHighlight(fresh);
   const e=state.event,elapsed=e?Math.max(0,Date.now()-e.at):0;
   const slot=e?.kind==='presentation'?Math.floor(elapsed/4300):Math.floor(elapsed/3500);
   const length=e?.kind==='presentation'?e.players.length:Math.max(e?.out?.length||0,e?.in?.length||0);
   const visible=e&&fresh&&slot<length&&elapsed<Math.max(1,length)*(e.kind==='presentation'?4300:3500);
   $('notice').hidden=!visible;
   if(!visible){renderedEvent='';renderedSlot=-1;return;}
   if(renderedEvent===e.id&&renderedSlot===slot)return;
   renderedEvent=e.id;renderedSlot=slot;
   const box=create('div','noticeBox');
   if(e.kind==='presentation'){box.append(create('div','headline','PRESENTACIÓN DEL EQUIPO'));box.append(playerCard(e.players[slot]));}
   else{box.append(create('div','headline',e.kind==='libero'?'RELEVO LÍBERO':'CAMBIO DE JUGADORAS'));const grid=create('div','subGrid');if(e.out[slot])grid.append(playerCard(e.out[slot],'SALE'));grid.append(create('span','arrow','➜'));if(e.in[slot])grid.append(playerCard(e.in[slot],'ENTRA'));box.append(grid);}
   $('notice').replaceChildren(box);
 }
 async function poll(){
   if(pending||!/^[a-f0-9]{64}$/.test(token))return;pending=true;
   try{const r=await fetch('/obs/state',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(5000)});if(r.status===401){state=null;invalid=true;return;}if(!r.ok)throw Error('offline');const d=await r.json();invalid=false;state=d.data;updated=d.updatedAt;lastContact=Date.now();}catch{}finally{pending=false;render();}
 }
 if(demo){
   $('demoTools').hidden=false;document.body.style.background='linear-gradient(135deg,#7391b0,#c6a878)';state={home:'LORACAR CV SON FERRER',away:'EQUIPO RIVAL',points:[12,10],sets:[1,0],set:2,finished:false,event:null};
   const p={number:'3',name:'Valeria'},q={number:'5',name:'Paula'};
   $('demoPoint').onclick=()=>{state.points[0]++;render();};for(const [id,kind] of [['demoAce','ace'],['demoKill','kill'],['demoBlock','block']])$(id).onclick=()=>{state.event=null;state.points[0]++;state.highlight={id:crypto.randomUUID(),kind,at:Date.now(),player:{number:'3',name:''}};render();};
   $('demoPresentation').onclick=()=>{state.event={id:crypto.randomUUID(),kind:'presentation',at:Date.now(),players:[p,q],out:[],in:[]};render();};
   $('demoSub').onclick=()=>{state.event={id:crypto.randomUUID(),kind:'substitution',at:Date.now(),players:[],out:[p],in:[q]};render();};render();
 }else{void poll();setInterval(poll,1000);}
 setInterval(render,150);
})();
