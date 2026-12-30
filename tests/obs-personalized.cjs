const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{webcrypto}=require('node:crypto');
let now=1000000,tick,calls=[];
class FakeDate extends Date{static now(){return now}}
const ui=new Map(),root={id:'root'};let nonce=0;const get=id=>{if(!ui.has(id)){const classes=new Set(),attrs=new Map(),events={};const node={id,parentNode:root,value:'',checked:false,hidden:false,disabled:false,textContent:'',focus(){},select(){},classList:{add(x){classes.add(x)},remove(x){classes.delete(x)},contains(x){return classes.has(x)}},setAttribute(k,v){attrs.set(k,v)},getAttribute(k){return attrs.get(k)},removeAttribute(k){attrs.delete(k)},children:[],append(...children){for(const child of children){child.parentNode=node;node.children.push(child);}},replaceChildren(...children){node.children=[];node.append(...children)},after(child){child.parentNode=node.parentNode},addEventListener(k,fn){events[k]=fn},events};ui.set(id,node)}return ui.get(id)};
const players=Array.from({length:7},(_,i)=>({pid:'p'+i,number:String(i+1),name:'PRIVATE'+i}));
const a={id:'a',category:'Cadete Azul',rival:'Rival mixto',courtEvents:[],activeSet:0,sets:[[0,0],[0,0],[0,0]],players,court:players.slice(0,6).map(p=>p.pid),status:'En preparación'};
const c={document:{getElementById:get,createElement:()=>get('created'+(++nonce))},location:{origin:'https://test'},navigator:{clipboard:{writeText:async()=>{}}},current:a,result:()=>[0,0],setInterval:f=>{tick=f},confirm:()=>true,crypto:webcrypto,Date:FakeDate,AbortSignal,URL,localStorage:{getItem(){return null},setItem(){},removeItem(){}},sessionStorage:{getItem(){return null},setItem(){}},fetch:async(url,opt)=>{const body=JSON.parse(opt.body);calls.push({url,body});return {ok:true,json:async()=>({token:'a'.repeat(64),controller:'c'.repeat(36),roster:[{id:'01',number:'1',name:'PRIVATE0',available:true},{id:'02',number:'2',name:'PRIVATE1',available:true,guest:true},{id:'07',number:'7',name:'PRIVATE6',available:false},{id:'coach',name:'COACH DEMO',number:'',coach:true,available:true}]})}}};
c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync('public/obs-controller.js','utf8'),c);
const settle=async()=>{await new Promise(r=>setImmediate(r));};
const step=async(d=0)=>{now+=d;tick();await settle()};
const last=()=>calls.at(-1)?.body.data;

(async()=>{
await get('obsActivate').onclick(); await step(450);assert.match(get('obsConvocationSummary').textContent,/5 jugadoras \+ entrenador/);const list=get('obsConvocationList').children;assert.equal(list.length,8);assert.equal(list[1].children[0].checked,false);assert.equal(list[6].children[0].checked,false);
get('obsPresent').onclick();await step(450);const present=last().event;assert.equal(present.players.length,6);assert.equal(present.players[0].avatar,'01');assert.equal(present.players.at(-1).avatar,'coach');assert(!present.players.some(p=>p.name==='PRIVATE1'));
get('obsCancelPresentation').onclick();await step(450);list[1].children[0].checked=true;list[1].children[0].onchange();get('obsPresent').onclick();await step(450);assert(last().event.players.some(p=>p.avatar==='02'));get('obsCancelPresentation').onclick();await step(450);
const original=JSON.stringify(a);await get('obsTestStart').onclick();assert(!get('obsTestControls').hidden);assert.equal(last().home,'PRUEBA · LORACAR CV SON FERRER');
get('obsTestAce').onclick();await step(450);assert.equal(last().highlight.kind,'ace');assert.equal(last().highlight.player.avatar,'01');assert.deepEqual(last().points,[1,0]);
get('obsTestKill').onclick();await step(450);assert.equal(last().highlight.kind,'kill');
get('obsTestBlock').onclick();await step(450);assert.equal(last().highlight.kind,'block');
get('obsTestSwap').onclick();await step(450);assert.equal(last().event.kind,'substitution');assert.equal(last().event.out[0].avatar,'01');assert.equal(last().event.in[0].avatar,'02');
get('obsTestPresent').onclick();await step(450);assert.equal(last().event.kind,'presentation');
await get('obsTestStop').onclick();assert.equal(calls.at(-1).url,'/api/obs/stop');assert(get('obsTestControls').hidden);assert.equal(JSON.stringify(a),original);
assert(calls.every(x=>x.url.startsWith('/api/obs/')));console.log('PASS convocadas, guest optional, coach, actual avatar, test isolated from statistics, stop');
})().catch(e=>{console.error(e);process.exit(1)});
