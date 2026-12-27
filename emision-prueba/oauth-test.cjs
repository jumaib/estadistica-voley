const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),assert=require('node:assert/strict');
const server=http.createServer((req,res)=>{if(req.url==='/api/score'){res.setHeader('content-type','application/json');return res.end(JSON.stringify({matches:[{id:'m1',date:'2026-12-27',category:'Cadete',rival:'Las Flores',home:7,away:4,setsHome:0,setsAway:0,set:1,status:'En juego'}]}))}const f=req.url==='/'?'index.html':req.url.slice(1);if(!fs.existsSync(f)){res.statusCode=404;return res.end('not found')}res.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(8922,r));const sc=(await import('@sparticuz/chromium')).default,browser=await chromium.launch({executablePath:await sc.executablePath(),headless:true,args:[...sc.args,'--no-sandbox']});const page=await browser.newPage({viewport:{width:390,height:844}});
const writes=[],chan='channel-son-ferrer',b={id:'scheduled-id',snippet:{title:'Son Ferrer vs Las Flores',channelId:chan,scheduledStartTime:'2026-12-27T10:30:00Z'},status:{lifeCycleStatus:'ready',privacyStatus:'private'},contentDetails:{boundStreamId:'old-rtmp',enableAutoStart:false}},active={id:'active-id',snippet:{title:'Otro directo',channelId:chan,scheduledStartTime:'2026-12-27T09:30:00Z',actualStartTime:'2026-12-27T09:30:00Z'},status:{lifeCycleStatus:'live',privacyStatus:'public'},contentDetails:{boundStreamId:'active-stream'}},newStream={id:'new-hls',snippet:{channelId:chan},status:{streamStatus:'ready'},cdn:{ingestionType:'hls',ingestionInfo:{ingestionAddress:'https://a.upload.youtube.com/http_upload_hls?cid=test-key-123456&copy=0&file='}},contentDetails:{isReusable:false}};
await page.route('https://accounts.google.com/gsi/client',route=>route.fulfill({contentType:'text/javascript',body:'window.google={accounts:{oauth2:{initTokenClient(o){return{requestAccessToken(){o.callback({access_token:"test-only",expires_in:3600,scope:o.scope})}}}}}}'}));
await page.route('https://youtube.googleapis.com/youtube/v3/**',async route=>{
 const req=route.request(),u=new URL(req.url()),op=u.pathname.split('/v3/')[1],p=u.searchParams;let data={items:[]};
 if(op==='channels')data={items:[{id:chan,snippet:{title:'Son Ferrer',customUrl:'@voleysonfe'}}]};
 if(op==='liveBroadcasts'&&req.method()==='GET')data={items:p.get('id')?[b]:p.get('broadcastStatus')==='upcoming'?[b]:[active]};
 if(op==='liveStreams'&&req.method()==='GET')data={items:p.get('id')==='old-rtmp'?[{id:'old-rtmp',snippet:{channelId:chan},status:{streamStatus:'ready'},cdn:{ingestionType:'rtmp'},contentDetails:{isReusable:true}}]:[newStream]};
 if(op==='liveStreams'&&req.method()==='POST'){writes.push(op);data=newStream;}
 if(op==='liveBroadcasts/bind'){writes.push(op+':'+p.get('id')+':'+p.get('streamId'));assert.equal(p.get('id'),b.id);b.contentDetails.boundStreamId=p.get('streamId')||null;data=b;}
 return route.fulfill({contentType:'application/json',body:JSON.stringify(data),headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}});
});
page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
page.on('dialog',d=>d.accept());
await page.goto('http://localhost:8922/#acceso=demo');
await page.fill('#ytClient','123456-test.apps.googleusercontent.com');
await page.click('#ytSave');
await page.click('#ytConnect');await page.waitForFunction(()=>document.querySelector('#ytStatus').textContent.includes('2 directos'));
assert.equal(writes.length,0);
await page.selectOption('#ytEvent','active-id');assert.equal(await page.isDisabled('#ytPrepare'),true);
await page.selectOption('#ytEvent','scheduled-id');assert.equal(await page.isDisabled('#ytPrepare'),false);
await page.click('#ytPrepare');await page.waitForFunction(()=>document.querySelector('#ytStatus').textContent.includes('Directo preparado'));
assert.deepEqual(writes,['liveStreams','liveBroadcasts/bind:scheduled-id:new-hls']);assert.equal(await page.isDisabled('#key'),true);assert.equal(await page.isChecked('#confirm'),false);assert.equal(await page.isDisabled('#go'),true);
await page.screenshot({path:'oauth-ui-test.png',fullPage:true});
await page.click('#ytRestore');await page.waitForFunction(()=>document.querySelector('#ytStatus').textContent.includes('directos encontrados'));assert.equal(b.contentDetails.boundStreamId,'old-rtmp');
console.log('PASS mock OAuth, verifies channel, lists upcoming and active; no writes on connection; active blocked; writes selected only; key hidden and no auto send; restore verified.');await browser.close();server.close()})().catch(e=>{console.error(e);server.close();process.exit(1)});
