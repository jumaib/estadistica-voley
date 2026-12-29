const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{webcrypto}=require('node:crypto');
let now=1000000,tick,calls=[];
class FakeDate extends Date{static now(){return now}}
const ui=new Map();const get=id=>{if(!ui.has(id))ui.set(id,{value:'',checked:false,hidden:false,disabled:false,textContent:'',focus(){},select(){}});return ui.get(id)};
const players=Array.from({length:7},(_,i)=>({pid:'p'+i,number:String(i+1),name:'PRIVATE'+i}));
const a={id:'a',category:'Cadete Azul',rival:'RIVAL',activeSet:0,sets:[[0,0],[0,0],[0,0]],players,court:players.slice(0,6).map(p=>p.pid),status:'En preparación'};
const c={document:{getElementById:get},location:{origin:'https://test'},navigator:{clipboard:{writeText:async()=>{}}},current:a,result:()=>[0,0],setInterval:f=>{tick=f},confirm:()=>true,crypto:webcrypto,Date:FakeDate,AbortSignal,fetch:async(url,opt)=>{const body=JSON.parse(opt.body);calls.push({url,body});return {ok:true,json:async()=>({token:'a'.repeat(64),controller:'c'.repeat(36)})}}};
vm.createContext(c);vm.runInContext(fs.readFileSync('public/obs-controller.js','utf8'),c);
const settle=async()=>{await new Promise(r=>setImmediate(r));};
const step=async(d=0)=>{now+=d;tick();await settle()};
const last=()=>calls.at(-1)?.body.data;
(async()=>{
await get('obsActivate').onclick();assert.equal(last().home,'LORACAR CV SON FERRER');
assert.equal(last().event,null);
a.status='En juego';a.sets[0]=[1,0];await step(450);assert.deepEqual(last().points,[1,0]);
a.court.splice(0,1);await step(450);assert.equal(last().event,null);
a.court.push('p6');await step(450);await step(1300);assert.equal(last().event.kind,'substitution');assert.equal(last().event.out[0].number,'1');assert.equal(last().event.in[0].number,'7');assert.equal(last().event.out[0].name,'');
get('obsPresent').onclick();await step(450);assert.equal(last().event.kind,'presentation');assert.equal(last().event.players.length,7);assert(last().event.players.every(p=>!p.name));
get('obsCancelPresentation').onclick();await step(450);assert.equal(last().event,null);
get('obsHome').value='EDITADO';get('obsHome').oninput();await step(450);assert.equal(last().home,'EDITADO');
const old=calls.length;c.current={...a,id:'b',rival:'OTHER'};await step(1500);assert.equal(calls.length,old);
c.current=a;await step(1500);assert.equal(get('obsHome').value,'EDITADO');assert.equal(last().away,'RIVAL');
await get('obsStop').onclick();assert.equal(calls.at(-1).url,'/api/obs/stop');console.log('PASS: match pinning, score, paired substitution, first-name consent off, presentation, labels, stop');
})().catch(e=>{console.error(e);process.exit(1)});
