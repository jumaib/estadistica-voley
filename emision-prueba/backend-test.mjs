import worker from './worker.mjs';
import fs from 'node:fs/promises';import assert from 'node:assert/strict';
const token=(await fs.readFile('access.token','utf8')).trim(),r=(p,auth=true,opts={})=>new Request('https://preview.example'+p,{...opts,headers:{...(auth?{Authorization:'Bearer '+token}:{}),...opts.headers}});
const env={DB:{prepare(q){assert(q.startsWith('SELECT'));return {bind(){return {all:async()=>({results:[{id:'m1',date:'2026-12-27',rival:'Las Flores',category:'Cadete',status:'En juego',sets:'[["25","19"],["10","8"],["",""]]',bestOf:3,deciding:15,activeSet:1,players:'private'}]})}}}}}};
assert.equal((await worker.fetch(r('/api/score',false),env)).status,401);
const score=await(await worker.fetch(r('/api/score'),env)).json();assert.deepEqual(score.matches[0],{id:'m1',date:'2026-12-27',rival:'Las Flores',category:'Cadete',status:'En juego',home:10,away:8,setsHome:1,setsAway:0,set:2});
assert.equal((await worker.fetch(r('/api/ingest/m123.ts',false,{method:'POST',body:'x'}),env)).status,401);
assert.equal((await worker.fetch(r('/api/ingest/m123.ts',true,{method:'POST',body:'x',headers:{Origin:'https://preview.example','X-YouTube-Key':'invalid'}}),env)).status,400);
console.log('PASS auth, projection, set calculation, ingest validation; no network, no writes');
