const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{webcrypto}=require('node:crypto');
let code=fs.readFileSync('public/obs-overlay.js','utf8');
const envNodes=new Map();
const mk=()=>{const set=new Set();return {style:{},hidden:false,children:[],textContent:'',src:'',setAttribute(){},classList:{add(...v){v.forEach(x=>set.add(x))},contains(x){return set.has(x)},toggle(x,y){if(y)set.add(x);else set.delete(x)}},append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a},querySelector(){return mk()},querySelectorAll(){return [mk()]},set innerHTML(x){this.html=x},get innerHTML(){return this.html||''}}};
const get=id=>{if(!envNodes.has(id))envNodes.set(id,mk());return envNodes.get(id)};
let count=0;const audio=[];
class A{setAttribute(){}load(){}play(){audio.push(this.src);return Promise.resolve()}pause(){}}
const env={document:{getElementById:get,createElement:mk,body:mk(),head:mk()},location:{hash:'#token='+'a'.repeat(64),search:''},window:{addEventListener(){}},setInterval:()=>{},Audio:A,URL:Object.assign(URL,{createObjectURL:()=>('blob:'+count++)}),URLSearchParams,crypto:webcrypto,Date,JSON,Number,Blob,atob,Uint8Array,AbortSignal,sessionStorage:{getItem(){return null},setItem(){}},fetch:async(url)=>({ok:true,status:200,json:async()=>url==='/obs/avatars'?{assets:[{asset_id:'01',pose:1,data:'AAAA'},{asset_id:'01',pose:2,data:'BBBB'}]}:{data:null,updatedAt:Date.now()}})};
code=code.replace(' setInterval(render,150);',' window._test={setState: s=>{state=s;updated=Date.now();lastContact=Date.now();render();},load:loadPrivateAvatars,avatarFor,render,variants:{blockOptions,killOptions,aceOptions}};setInterval(render,150);');
vm.runInNewContext(code,env);
(async()=>{await env.window._test.load();await new Promise(r=>setImmediate(r));const p={number:'1',name:'DEMO',avatar:'01'};assert(env.window._test.avatarFor(p,'abc').startsWith('data:image/webp;base64,'));const base={home:'H',away:'A',points:[1,0],sets:[0,0],set:1,finished:false,volume:25,event:null};
 const titles=new Set();const clips=new Set();
 for(const kind of ['block','kill','ace'])for(let i=0;i<3;i++){const id='11111111-1111-4111-8111-'+String(i).padStart(12,'0');env.window._test.setState({...base,highlight:{id:kind+id,kind,at:Date.now(),player:p}});const banner=get('highlight').children[0];titles.add(banner.children[1].children[0].textContent);assert(banner.children[0].children.some(c=>c.src?.startsWith('data:image/webp;base64,')));clips.add(audio.at(-1));env.window._test.setState({...base,highlight:null});}
 assert.equal(titles.size,9);assert.equal(clips.size,9);
 env.window._test.setState({...base,event:{id:'present',kind:'presentation',players:[p],out:[],in:[],at:Date.now()}});assert.equal(get('notice').hidden,false);const box=get('notice').children[0];assert(box.children[1].children[0].children[0].src.startsWith('data:image/webp;base64,'));
 env.window._test.setState({...base,event:{id:'swap',kind:'substitution',players:[],out:[p],in:[p],at:Date.now()}});assert(get('notice').children[0].children[1].children[0].children.some(c=>c.src?.startsWith('data:image/webp;base64,')));
 console.log('PASS 9 distinct celebrations and sounds, private figure in overlay, presentation and substitution');
})().catch(e=>{console.error(e);process.exit(1)});
