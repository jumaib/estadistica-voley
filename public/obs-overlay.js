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
 // Lightweight original SVG player animation; no video, downloads, or personal images.
 const moves={
   ace:{
     jump:'0 0;0 2;0 0;0 -8;0 -4;0 0;0 0',
     front:['M75 53 Q89 64 105 53','M75 53 Q91 55 95 35','M75 53 Q91 44 89 27','M75 53 Q92 41 91 30','M75 53 Q84 66 94 73','M75 53 Q83 70 87 78','M75 53 Q89 64 105 53'],
     hit:['M52 53 Q40 66 55 72','M52 53 Q31 42 46 27','M52 53 Q32 27 49 15','M52 53 Q62 22 91 13','M52 53 Q78 63 102 78','M52 53 Q43 67 62 77','M52 53 Q40 66 55 72'],
     ball:'105 48;96 4;93 1;100 5;139 25;168 52;178 76'
   },
   kill:{
     jump:'0 0;0 3;7 -13;9 -24;9 -20;5 -6;0 0',
     front:['M75 53 Q93 57 99 40','M75 53 Q88 67 98 76','M75 53 Q91 39 100 19','M75 53 Q86 42 89 39','M75 53 Q79 67 90 76','M75 53 Q86 66 96 76','M75 53 Q93 57 99 40'],
     hit:['M52 53 Q41 66 53 73','M52 53 Q38 65 23 73','M52 53 Q30 44 43 23','M52 53 Q51 22 87 26','M52 53 Q75 51 108 70','M52 53 Q45 69 60 79','M52 53 Q41 66 53 73'],
     ball:'33 8;56 -4;83 -7;100 3;143 13;165 111;172 94;177 111',impact:165
   },
   block:{
     jump:'0 0;0 4;3 -12;5 -23;5 -23;0 -4;0 0',
     front:['M75 53 Q89 51 93 38','M75 53 Q87 59 92 52','M75 53 Q92 33 104 18','M75 53 Q96 30 110 24','M75 53 Q96 30 109 24','M75 53 Q86 49 94 42','M75 53 Q89 51 93 38'],
     hit:['M52 53 Q63 41 69 29','M52 53 Q65 62 68 55','M52 53 Q64 32 78 18','M52 53 Q71 30 93 24','M52 53 Q71 30 93 24','M52 53 Q63 44 69 31','M52 53 Q63 41 69 29'],
     ball:'174 29;151 10;127 -4;119 0;143 16;165 111;172 95;177 111',impact:165
   }
 };
 function playerMotion(kind){
   const m=moves[kind],times='0;.18;.39;.51;.64;.83;1',duration='1.65s';
   const anim=(attr,values,type='')=>'<animate'+type+' attributeName="'+attr+'" values="'+values+'" keyTimes="'+times+'" dur="'+duration+'" repeatCount="indefinite" calcMode="linear"/>';
   const limb=(paths,color,w)=>'<path d="'+paths[0]+'" fill="none" stroke="'+color+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round">'+anim('d',paths.join(';'))+'</path>';
   const transform=(values,keys=times)=>'<animateTransform attributeName="transform" type="translate" values="'+values+'" keyTimes="'+keys+'" dur="'+duration+'" repeatCount="indefinite" calcMode="linear"/>';
   const shinLeft=['M56 77 Q47 90 44 108','M56 77 Q43 89 49 108','M56 77 Q45 94 50 106','M56 77 Q44 92 40 104','M56 77 Q43 91 44 108','M56 77 Q47 90 44 108','M56 77 Q47 90 44 108'];
   const shinRight=['M69 77 Q80 91 85 108','M69 77 Q84 90 82 108','M69 77 Q84 93 89 102','M69 77 Q86 89 94 101','M69 77 Q87 91 89 107','M69 77 Q80 91 85 108','M69 77 Q80 91 85 108'];
   const feetLeft='44 108;49 108;50 106;40 104;44 108;44 108;44 108',feetRight='85 108;82 108;89 102;94 101;89 107;85 108;85 108';
   const shoe=values=>'<g transform="translate('+values.split(';')[0]+')">'+transform(values)+'<path d="M-5 -3 Q-2 -5 3 -2 L10 3 Q12 6 8 7 L-7 7 Q-9 5 -7 0Z" fill="#f3f5ff" stroke="#092449" stroke-width="1.5"/><path d="M-5 5 H9" stroke="#ffd83d" stroke-width="2"/></g>';
   // A diagonal net and a visible court make serve, spike and block easy to distinguish.
   const net=kind!=='ace'?'<g stroke="#d7e8ff" stroke-width="1" opacity=".92"><path d="M114 25L136 12V75L114 88Z" fill="#163456" fill-opacity=".26"/><path d="M114 36L136 23 M114 47L136 34 M114 58L136 45 M114 69L136 56 M114 80L136 67 M121 21V84 M128 17V80"/><path d="M136 12V103" stroke="#ffd83d" stroke-width="3"/><path d="M114 25V119" stroke="#ffd83d" stroke-width="4"/><path d="M114 25L136 12" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M114 119L136 103" stroke="#fff" stroke-width="1.5" opacity=".65"/></g>':'';
   const impact=m.impact?'<g transform="translate('+m.impact+' 118)" opacity="0"><animate attributeName="opacity" values="0;0;1;.65;0;0" keyTimes="0;.75;.78;.83;.92;1" dur="'+duration+'" repeatCount="indefinite"/><ellipse rx="17" ry="3" fill="#ffe85f"/><path d="M-18 -9L-9 -3 M-9 -16L-4 -5 M3 -17L4 -5 M15 -13L9 -4 M20 -5L12 -2" stroke="#ffffc2" stroke-width="2.6" stroke-linecap="round"/></g>':'';
   const svg='<svg class="playerMotion" xmlns="http://www.w3.org/2000/svg" viewBox="0 -15 184 139" aria-hidden="true" focusable="false"><defs><linearGradient id="kit" x2="1" y2="1"><stop stop-color="#4f9bef"/><stop offset="1" stop-color="#1048a0"/></linearGradient><radialGradient id="courtGlow"><stop stop-color="#ffdf4c" stop-opacity=".22"/><stop offset="1" stop-color="#ffdf4c" stop-opacity="0"/></radialGradient></defs><ellipse cx="92" cy="70" rx="88" ry="50" fill="url(#courtGlow)"/><path d="M9 119H176" stroke="#e1edfd" stroke-opacity=".4" stroke-width="2"/><ellipse cx="66" cy="116" rx="31" ry="4" fill="#001027" opacity=".5"/>'+net+
     '<g>'+transform(m.jump)+
     limb(shinLeft,'#da9a71',10)+limb(shinRight,'#f3bf98',10)+shoe(feetLeft)+shoe(feetRight)+
     '<path d="M48 72 H77 L73 87 L63 84 L51 87Z" fill="#111e3d" stroke="#071a39" stroke-width="1.5"/>'+
     limb(m.hit,'#e1a17a',8)+
     '<path d="M49 48 Q61 42 76 48 L84 57 L74 62 L75 77 H49 L47 61 L38 57Z" fill="url(#kit)" stroke="#0a2b67" stroke-width="2"/><path d="M48 72H75" stroke="#ffda3a" stroke-width="4"/><path d="M54 48L62 53 70 48" stroke="#ffda3a" stroke-width="2" fill="none"/>'+
     '<g><path d="M48 29 Q29 23 29 42 Q30 48 22 52 Q39 57 43 43 L50 39Z" fill="#542d21" stroke="#321c1b" stroke-width="1.4"/><rect x="57" y="40" width="10" height="10" rx="4" fill="#e4a77b"/><circle cx="62" cy="30" r="16" fill="#f4c29d" stroke="#633729" stroke-width="1.5"/><path d="M46 30 Q43 11 61 11 Q78 11 79 24 L72 21 Q63 26 53 22 L50 33Z" fill="#543022"/><path d="M48 21Q59 7 72 16" stroke="#9e6843" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="68" cy="29" r="2" fill="#122745"/><circle cx="76" cy="29" r="1.7" fill="#122745"/><path d="M69 37 Q73 39 75 35" stroke="#9b4b42" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="50" cy="33" r="2.8" fill="#e7a980"/></g>'+
     limb(m.front,'#f4c29d',8)+
     '</g><g transform="translate('+m.ball.split(';')[0]+')">'+transform(m.ball,m.impact?'0;.18;.39;.51;.64;.78;.88;1':times)+'<g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur=".8s" repeatCount="indefinite"/><circle r="8" fill="#fffdf3" stroke="#11295d" stroke-width="1.1"/><path d="M-6 -5Q0 -7 7 1M-7 4Q-4 -1 0 -7M-2 7Q5 5 7 -1" stroke="#1758b6" stroke-width="2.5" fill="none"/><path d="M-6 -3Q0 -2 5 5" stroke="#ffcf31" stroke-width="2.6" fill="none"/></g></g>'+impact+'</svg>';
   const art=create('div','highlightArt');art.innerHTML=svg;return art;
 }
 function renderHighlight(fresh){const box=$('highlight'),h=state?.highlight,t=highlightTitles[h?.kind];const visible=!!(h&&t&&fresh&&Date.now()-h.at>=-3000&&Date.now()-h.at<3500&&!(state.event?.kind==='presentation'&&Date.now()-state.event.at<state.event.players.length*4300));box.hidden=!visible;if(!visible){renderedHighlight='';return;}if(renderedHighlight===h.id)return;renderedHighlight=h.id;const banner=create('div','highlightBanner highlight-'+h.kind);const copy=create('div','highlightCopy');copy.append(create('span','highlightTitle',t[1]));if(h.player?.number||h.player?.name)copy.append(create('span','highlightPlayer',[h.player.number?'#'+h.player.number:'',h.player.name||''].filter(Boolean).join(' · ')));banner.append(playerMotion(h.kind),copy);box.replaceChildren(banner);}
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
