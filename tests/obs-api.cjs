const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{webcrypto}=require('node:crypto');
const auth=fs.readFileSync('worker/independent-auth.js','utf8');const source=auth.slice(auth.indexOf('/* Owner-only OBS control.'),auth.indexOf('export default {'));
let row=null;
const DB={prepare(sql){return {bind(...v){return {async first(){if(sql.includes('FROM obs_avatar_roster'))return {payload:JSON.stringify([{id:'01',number:'1',name:'DEMO',available:true}])};if(sql.includes('SELECT 1 AS allowed'))return row&&row.token===v[1]?{allowed:1}:null;if(sql.includes('SELECT token'))return row&&{token:row.token};if(sql.includes('SELECT payload'))return row&&row.token===v[1]?{payload:row.payload,updated_at:row.updated_at}:null;throw Error(sql)},async all(){if(sql.includes('FROM obs_avatar_assets'))return {results:[{asset_id:'01',pose:1,data:'AAAA'}]};throw Error(sql)},async run(){
if(sql.includes('INSERT OR IGNORE')){if(!row)row={token:v[1],controller:'',payload:null,updated_at:0};return {meta:{changes:1}};}
if(sql.includes('SET controller=?1')){Object.assign(row,{controller:v[0],payload:v[1],updated_at:v[2]});return {meta:{changes:1}};}
if(sql.includes('SET payload=?1')){if(row.controller!==v[3])return {meta:{changes:0}};Object.assign(row,{payload:v[0],updated_at:v[1]});return {meta:{changes:1}};}
if(sql.includes("SET controller=''")){if(row.controller!==v[2])return {meta:{changes:0}};Object.assign(row,{controller:'',payload:null,updated_at:v[0]});return {meta:{changes:1}};}
throw Error(sql);}};}}}};
const context={crypto:webcrypto,Date,JSON,Number,Response,Request,URL,hex:b=>Buffer.from(b).toString('hex'),json:(d,s=200)=>Response.json(d,{status:s}),boundedJSON:r=>r.json(),env:{DB}};
vm.createContext(context);vm.runInContext(source+'\nthis.control=obsControl;this.read=obsRead;this.valid=obsValidData;this.avatars=obsReadAvatars;',context);
const base='https://example.test',headers={'Origin':base,'Content-Type':'application/json','X-SonFerrer-Request':'1'};
const req=(path,method,body={},h=headers)=>new Request(base+path,{method,headers:h,body:method==='GET'?undefined:JSON.stringify(body)});
const post=(path,b={},method='POST',user='owner',h=headers)=>context.control(req('/api/obs/'+path,method,b,h),context.env,'/api/obs/'+path,user);
(async()=>{
const data={home:'CV SON FERRER',away:'RIVAL',points:[12,10],sets:[1,0],set:2,finished:false,event:null};
assert(context.valid(data));assert(context.valid({...data,highlight:{id:webcrypto.randomUUID(),kind:'ace',at:Date.now(),player:{number:'1',name:''}}}));assert(!context.valid({...data,highlight:{id:webcrypto.randomUUID(),kind:'arbitrary',at:Date.now(),player:null}}));assert(context.valid({...data,size:75}));assert(context.valid({...data,volume:0}));assert(context.valid({...data,volume:25}));assert(context.valid({...data,volume:100}));assert(!context.valid({...data,volume:101}));assert(!context.valid({...data,volume:-1}));assert(!context.valid({...data,volume:25.5}));assert(!context.valid({...data,size:125}));assert(!context.valid({...data,size:50}));assert(!context.valid({...data,statistics:[1]}));assert(!context.valid({...data,points:[-1,2]}));
assert.equal((await post('config',{},'POST','other')).status,403);
assert.equal((await post('config',{},'POST','owner',{'Content-Type':'application/json'})).status,403);
const a=await (await post('activate',{data})).json();assert.match(a.token,/^[a-f0-9]{64}$/);assert(a.controller);
const b=await (await post('config')).json();assert.equal(a.token,b.token);assert.equal(b.roster[0].name,'DEMO');assert.equal((await context.avatars(req('/obs/avatars','GET',{},{}),context.env)).status,401);assert.equal((await context.avatars(req('/obs/avatars','GET',{}, {Authorization:'Bearer '+'b'.repeat(64)}),context.env)).status,401);const av=await (await context.avatars(req('/obs/avatars','GET',{}, {Authorization:'Bearer '+a.token}),context.env)).json();assert.equal(av.assets.length,1);assert(context.valid({...data,highlight:{id:webcrypto.randomUUID(),kind:'kill',at:Date.now(),player:{number:'1',name:'DEMO',avatar:'01'}}}));assert(!context.valid({...data,highlight:{id:webcrypto.randomUUID(),kind:'kill',at:Date.now(),player:{number:'1',name:'DEMO',avatar:'https://bad'}}}));
assert.equal((await context.read(req('/obs/state','GET',{},{}),context.env)).status,401);
const read=()=>context.read(req('/obs/state','GET',{}, {Authorization:'Bearer '+a.token}),context.env);
assert.deepEqual((await (await read()).json()).data,data);
const change={...data,points:[13,10],event:{id:webcrypto.randomUUID(),kind:'substitution',at:Date.now(),players:[],out:[{number:'3',name:''}],in:[{number:'5',name:''}]}};
assert(context.valid({...change,event:{...change.event,kind:'libero'}}));assert(context.valid({...change,event:{...change.event,out:[{number:'1',name:'DEMO',avatar:'01',pose:2}]}}));assert(!context.valid({...change,event:{...change.event,out:[{number:'1',name:'DEMO',avatar:'01',pose:3}]}}));assert(context.valid({...data,event:{id:webcrypto.randomUUID(),kind:'victory',at:Date.now(),players:[{number:'1',name:'DEMO',avatar:'01'}],out:[],in:[]}}));assert.equal((await post('state',{controller:a.controller,data:change},'PUT')).status,200);
assert.deepEqual((await (await read()).json()).data,change);
const replacement=await (await post('activate',{data})).json();assert.equal(replacement.token,a.token);assert.notEqual(replacement.controller,a.controller);
assert.equal((await post('state',{controller:a.controller,data:change},'PUT')).status,409);
assert.equal((await post('stop',{controller:replacement.controller})).status,200);assert.equal((await (await read()).json()).data,null);
assert.equal((await context.read(req('/obs/state','POST',{}, {Authorization:'Bearer '+a.token}),context.env)).status,405);
console.log('PASS: owner, CSRF, read link, data minimization, points and swaps, single controller, stop, no public writes');
})().catch(e=>{console.error(e);process.exit(1)});
