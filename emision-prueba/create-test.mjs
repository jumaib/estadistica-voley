import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('youtube.js','utf8');
const {setupYouTube}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
class Elem {constructor(){this.value='';this.disabled=false;this.open=false;this.textContent='';this.children=[];}replaceChildren(...v){this.children=v;this.value=''}append(v){this.children.push(v)}}
const ids={};const $=id=>ids[id]??=new Elem();
globalThis.Option=class{constructor(text,value){this.text=text;this.value=value}};
globalThis.document={getElementById:$,createElement:()=>new Elem(),head:{append(s){s.onload()}}};
globalThis.localStorage={getItem:()=>null,setItem(){}};
globalThis.setInterval=()=>{};
let confirm=true,requests=[],prepared=null;
globalThis.window={confirm:()=>confirm,google:{accounts:{oauth2:{initTokenClient(o){return{requestAccessToken(){o.callback({access_token:'mock',expires_in:3600,scope:o.scope})}}}}}}};
const event=(id,title,privacy='private',bound=null)=>({id,snippet:{title,channelId:'club',scheduledStartTime:new Date(Date.now()+60000).toISOString()},status:{lifeCycleStatus:bound?'ready':'created',privacyStatus:privacy},contentDetails:{boundStreamId:bound,enableAutoStart:false,monitorStream:{enableMonitorStream:false}}});
let scheduled=[event('old','Partido existente','public')],stream;
globalThis.fetch=async (url,opts)=>{
 const u=new URL(url), resource=u.pathname.split('/youtube/v3/')[1],q=u.searchParams,method=opts.method||'GET',body=opts.body?JSON.parse(opts.body):null;
 requests.push({resource,method,body,params:Object.fromEntries(q)});
 let data;
 if(resource==='channels') data={items:[{id:'club',snippet:{title:'voleysonfe'}}]};
 else if(resource==='liveBroadcasts'&&method==='POST'){let b=event('new',body.snippet.title,body.status.privacyStatus);scheduled.push(b);data=b}
 else if(resource==='liveBroadcasts'&&q.has('id'))data={items:scheduled.filter(b=>b.id===q.get('id'))};
 else if(resource==='liveBroadcasts')data={items:q.get('broadcastStatus')==='upcoming'?scheduled:[]};
 else if(resource==='liveStreams'&&method==='POST'){stream={id:'streamnew',snippet:{channelId:'club'},cdn:{ingestionType:'hls',ingestionInfo:{ingestionAddress:'https://a.upload.youtube.com/http_upload_hls?cid=mock-key-12345678'}},status:{streamStatus:'ready'},contentDetails:{isReusable:false}};data=stream}
 else if(resource==='liveBroadcasts/bind'){let b=scheduled.find(x=>x.id===q.get('id'));b.contentDetails.boundStreamId=q.get('streamId');b.status.lifeCycleStatus='ready';data=b}
 else if(resource==='liveStreams')data={items:stream?[stream]:[]};
 else throw Error('Unexpected mocked call: '+resource);
 return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
};
const sleep=()=>new Promise(r=>setTimeout(r,25));
$('ytNewTitle').value='Prueba marcador';$('ytNewPrivacy').value='private';$('ytNewKids').value='';
setupYouTube({onPrepared(v){prepared=v},onClear(){prepared=null},onStop(){},isSending:()=>false,localReady:()=>true});
assert.equal($('ytCreate').disabled,true);
$('ytConnect').onclick();await sleep();
assert.match($('ytStatus').textContent,/conectado/);
assert.equal(requests.filter(r=>r.method==='POST').length,0);
assert.equal($('ytCreate').disabled,true);
$('ytNewKids').value='no';$('ytNewKids').onchange();assert.equal($('ytCreate').disabled,false);
confirm=false;$('ytCreate').onclick();await sleep();assert.equal(requests.filter(r=>r.method==='POST').length,0);
confirm=true;$('ytCreate').onclick();await sleep();await sleep();
const writes=requests.filter(r=>r.method==='POST');
assert.deepEqual(writes.map(r=>r.resource),['liveBroadcasts','liveStreams','liveBroadcasts/bind']);
assert.equal(writes[0].body.status.privacyStatus,'private');assert.equal(writes[0].body.status.selfDeclaredMadeForKids,false);assert.equal(writes[0].body.contentDetails.enableAutoStart,false);
assert.equal(writes[2].params.id,'new');assert.equal(scheduled.find(b=>b.id==='old').contentDetails.boundStreamId,null);
assert.equal(prepared.title,'Prueba marcador');assert.equal(prepared.privacy,'private');assert.equal($('ytCreate').disabled,true);
assert.equal($('ytEvent').value,'new');assert.equal($('ytPublish').disabled,true);
console.log('PASS: connect read-only; explicit audience, cancel no write; new private event bound exclusively; no publish; existing unchanged.');
