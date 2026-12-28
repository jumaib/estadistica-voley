import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('youtube.js','utf8');
const {setupYouTube}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
class Elem {constructor(){this.value='';this.disabled=false;this.open=false;this.textContent='';this.children=[];}replaceChildren(...v){this.children=v;this.value=''}append(v){this.children.push(v)}}
const ids={};const $=id=>ids[id]??=new Elem();
globalThis.Option=class{constructor(text,value){this.text=text;this.value=value}};
globalThis.document={getElementById:$,createElement:()=>new Elem(),head:{append(s){s.onload()}}};
globalThis.localStorage={getItem:()=>null,setItem(){}};globalThis.sessionStorage={getItem:()=>null,setItem(){}};
let tick;globalThis.setInterval=cb=>{tick=cb};
let confirm=true,requests=[],prepared=null,sending=false,stopCalls=0;
globalThis.window={confirm:()=>confirm,google:{accounts:{oauth2:{initTokenClient(o){return{requestAccessToken(){o.callback({access_token:'mock',expires_in:3600,scope:o.scope})}}}}}}};
const event=(id,title,privacy='private',bound=null)=>({id,snippet:{title,channelId:'club',scheduledStartTime:new Date(Date.now()+60000).toISOString()},status:{lifeCycleStatus:bound?'ready':'created',privacyStatus:privacy},contentDetails:{boundStreamId:bound,enableAutoStart:false,monitorStream:{enableMonitorStream:false}}});
const ownScheduled=event('compatible','Partido creado aquí','public');ownScheduled.snippet.description='Emisión con marcador del CV Son Ferrer · Creada desde Estadísticas Son Ferrer.';let scheduled=[event('old','Partido existente','public'),ownScheduled],stream,failPublish=false;
globalThis.fetch=async (url,opts)=>{
 const u=new URL(url), resource=u.pathname.split('/youtube/v3/')[1],q=u.searchParams,method=opts.method||'GET',body=opts.body?JSON.parse(opts.body):null;
 requests.push({resource,method,body,params:Object.fromEntries(q)});
 let data;
 if(resource==='channels') data={items:[{id:'club',snippet:{title:'voleysonfe'}}]};
 else if(resource==='liveBroadcasts'&&method==='DELETE'){scheduled=scheduled.filter(b=>b.id!==q.get('id'));data={}}
 else if(resource==='videos')data={items:[]};
 else if(resource==='liveBroadcasts'&&method==='POST'){let b=event('new',body.snippet.title,body.status.privacyStatus);b.snippet.scheduledStartTime=body.snippet.scheduledStartTime;b.snippet.description=body.snippet.description;scheduled.push(b);data=b}
 else if(resource==='liveBroadcasts'&&q.has('id'))data={items:scheduled.filter(b=>b.id===q.get('id'))};
 else if(resource==='liveBroadcasts')data={items:q.get('broadcastStatus')==='upcoming'?scheduled.filter(b=>['created','ready'].includes(b.status.lifeCycleStatus)):q.get('broadcastStatus')==='completed'?scheduled.filter(b=>b.status.lifeCycleStatus==='complete'):scheduled.filter(b=>['live','testing'].includes(b.status.lifeCycleStatus))};
 else if(resource==='liveStreams'&&method==='POST'){stream={id:'streamnew',snippet:{channelId:'club'},cdn:{ingestionType:'hls',ingestionInfo:{ingestionAddress:'https://a.upload.youtube.com/http_upload_hls?cid=mock-key-12345678'}},status:{streamStatus:'ready'},contentDetails:{isReusable:false}};data=stream}
 else if(resource==='liveBroadcasts/bind'){let b=scheduled.find(x=>x.id===q.get('id'));b.contentDetails.boundStreamId=q.get('streamId');b.status.lifeCycleStatus='ready';data=b}
 else if(resource==='liveStreams')data={items:stream?[stream]:[]};
 else if(resource==='liveBroadcasts/transition'){if(failPublish&&q.get('broadcastStatus')==='live')return new Response(JSON.stringify({error:{errors:[{reason:'invalidTransition'}]}}),{status:403});let b=scheduled.find(x=>x.id===q.get('id'));b.status.lifeCycleStatus=q.get('broadcastStatus');data=b;}
 else throw Error('Unexpected mocked call: '+resource);
 return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
};
const sleep=()=>new Promise(r=>setTimeout(r,25));
$('ytNewTitle').value='Prueba marcador';$('ytNewPrivacy').value='private';$('ytNewKids').value='';
const control=setupYouTube({onPrepared(v){prepared=v},onClear(){prepared=null},onStop(){stopCalls++;sending=false},isSending:()=>sending,localReady:()=>true});
assert.equal($('ytCreate').disabled,true);
$('ytConnect').onclick();await sleep();
assert.match($('ytStatus').textContent,/conectado/);assert.ok(!$('ytEvent').children.some(o=>o.value==='old'));assert.ok($('ytEvent').children.some(o=>o.value==='compatible'));
assert.equal(requests.filter(r=>r.method==='POST').length,0);
assert.equal($('ytCreate').disabled,true);
$('ytNewKids').value='no';$('ytSchedule').checked=true;$('ytSchedule').onchange();assert.equal($('ytDateBox').hidden,false);assert.equal($('ytCreate').disabled,true);$('ytNewDate').value=new Date(Date.now()+2*3600000).toISOString().slice(0,16);$('ytNewKids').onchange();assert.equal($('ytCreate').disabled,false);
confirm=false;$('ytCreate').onclick();await sleep();assert.equal(requests.filter(r=>r.method==='POST').length,0);
confirm=true;$('ytCreate').onclick();await sleep();await sleep();
const writes=requests.filter(r=>r.method==='POST');
assert.deepEqual(writes.map(r=>r.resource),['liveBroadcasts','liveStreams','liveBroadcasts/bind']);
assert.equal(writes[0].body.snippet.scheduledStartTime,new Date($('ytNewDate').value).toISOString());assert.equal(writes[0].body.snippet.categoryId,'17');assert.equal(writes[0].body.snippet.description,ownScheduled.snippet.description);assert.equal(writes[0].body.status.privacyStatus,'private');assert.equal(writes[0].body.status.selfDeclaredMadeForKids,false);assert.equal(writes[0].body.contentDetails.enableAutoStart,false);
assert.equal(writes[2].params.id,'new');assert.equal(scheduled.find(b=>b.id==='old').contentDetails.boundStreamId,null);
assert.equal(prepared.title,'Prueba marcador');assert.equal(prepared.privacy,'private');assert.equal($('ytCreate').disabled,true);
assert.equal($('ytEvent').value,'new');assert.equal($('ytPublish').disabled,true);
console.log('PASS: connect read-only; explicit audience, cancel no write; new private event bound exclusively; no publish; existing unchanged.');


// Failed publishing feedback survives polling and remains readable.
sending=true;control.markSending();stream.status.streamStatus='active';tick();await sleep();
failPublish=true;await $('ytPublish').onclick();await $('ytPublish').onclick();assert.match($('ytPublishError').textContent,/invalidTransition/);assert.equal($('ytPublishError').hidden,false);tick();await sleep();assert.match($('ytStatus').textContent,/invalidTransition/);assert.equal(sending,true);assert.equal(stopCalls,0);failPublish=false;
console.log('PASS: scheduled start preserved; failed publishing remains visible after refresh, no video stop.');
// An already-started event must keep sending after the control token expires.
sending=true;control.markSending();scheduled.find(b=>b.id==='new').status.lifeCycleStatus='live';stream.status.streamStatus='active';tick();await sleep();
const originalNow=Date.now;Date.now=()=>originalNow()+61*60*1000;tick();await sleep();
assert.equal(sending,true);assert.equal(stopCalls,0);assert.match($('ytAuthStatus').textContent,/vídeo continúa/);assert.equal($('ytConnect').disabled,true);assert.equal($('ytFinish').disabled,false);
await $('ytFinish').onclick();assert.equal(sending,true);await $('ytFinish').onclick();assert.equal(sending,false);assert.equal(stopCalls,1);assert.equal($('ytConnect').textContent,'Reconectar y finalizar');assert.equal($('ytConnect').disabled,false);
$('ytConnect').onclick();await sleep();await sleep();assert.equal(scheduled.find(b=>b.id==='new').status.lifeCycleStatus,'complete');assert.equal(scheduled.find(b=>b.id==='old').status.lifeCycleStatus,'created');assert.equal(prepared,null);
assert.equal(requests.filter(r=>r.resource==='liveBroadcasts/transition'&&r.params.broadcastStatus==='complete').length,1);Date.now=originalNow;
console.log('PASS: expiration never interrupts video; explicit finish stops local; reauthorization finishes exact selected event without recreating.');


// Prepare a scheduled broadcast created by this application; never create a duplicate or bind an incompatible event.
const beforeScheduled=requests.filter(r=>r.method==='POST'&&r.resource==='liveBroadcasts').length;$('ytEvent').value='compatible';$('ytEvent').onchange();assert.equal($('ytUseCompatible').disabled,false);$('ytUseCompatible').onclick();await sleep();await sleep();assert.equal(prepared.title,'Partido creado aquí');assert.equal(requests.filter(r=>r.method==='POST'&&r.resource==='liveBroadcasts').length,beforeScheduled);assert.equal(scheduled.find(b=>b.id==='old').contentDetails.boundStreamId,null);const keptBinding=scheduled.find(b=>b.id==='compatible').contentDetails.boundStreamId;await $('ytRestore').onclick();assert.equal(prepared,null);assert.equal(scheduled.find(b=>b.id==='compatible').contentDetails.boundStreamId,keptBinding);console.log('PASS: compatible scheduled event loads; mobile/foreign fixture hidden and unchanged.');
// Recover existing dedicated HLS broadcast without modifying any YouTube resource.
const recoverId='abcdefghijk';const old=event(recoverId,'Prueba anterior','private','streamnew');old.status.lifeCycleStatus='live';scheduled.push(old);
stream.snippet.title='Son Ferrer · Emisión web · Prueba anterior';
let opened='';window.open=u=>{opened=u};
await $('ytReload').onclick();$('ytEvent').value=recoverId;$('ytEvent').onchange();assert.equal($('ytWatch').disabled,false);$('ytWatch').onclick();assert.equal(opened,'https://www.youtube.com/watch?v='+recoverId);assert.equal($('ytRecover').hidden,false);
const priorWrites=requests.filter(r=>r.method==='POST').length;
stream.status.streamStatus='active';$('ytRecover').onclick();await sleep();assert.equal(prepared,null);assert.equal(requests.filter(r=>r.method==='POST').length,priorWrites);
stream.status.streamStatus='inactive';$('ytRecover').onclick();await sleep();await sleep();assert.equal(prepared.title,'Prueba anterior');assert.equal(requests.filter(r=>r.method==='POST').length,priorWrites);
await control.verifyPreparedForSend();stream.status.streamStatus='active';await assert.rejects(control.verifyPreparedForSend());
console.log('PASS: exact video link; active ingest blocked; recovery on dedicated inactive HLS stream with no YouTube mutation.');



// Cleanup only explicitly named private tests created during this particular afternoon.
const candidates=[
  ['deleteTest1','Prueba marcador','private','2026-12-27T15:00:00Z','complete'],
  ['deleteTest2','Prueba marcador','private','2026-12-27T15:01:00Z','created'],
  ['keepTest01','Prueba marcador','public','2026-12-27T15:02:00Z','created'],
  ['keepTest02','Prueba marcador','private','2026-12-26T15:02:00Z','complete'],
  ['keepMatch01','Son Ferrer vs Madrid','private','2026-12-27T15:03:00Z','created']
];
for(const [id,title,privacy,date,state] of candidates){const e=event(id,title,privacy);e.snippet.publishedAt=date;e.status.lifeCycleStatus=state;scheduled.push(e)}
const sentBefore=requests.filter(r=>r.method==='DELETE').length;
confirm=false;$('ytCleanup').onclick();await sleep();assert.equal(requests.filter(r=>r.method==='DELETE').length,sentBefore);
confirm=true;$('ytCleanup').onclick();await sleep();await sleep();
assert.deepEqual(requests.filter(r=>r.method==='DELETE').map(r=>r.params.id).sort(),['deleteTest1','deleteTest2']);
assert.ok(scheduled.some(b=>b.id==='keepMatch01')&&scheduled.some(b=>b.id==='keepTest01')&&scheduled.some(b=>b.id==='keepTest02'));
assert.match($('ytCleanupStatus').textContent,/2 pruebas privadas eliminadas/);
console.log('PASS: cleanup cancelled no writes; deletes exactly today’s private named tests, preserves other dates, public tests and matches.');

