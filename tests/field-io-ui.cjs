const http=require('http'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),root=path.resolve('app/src/main/assets');
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',file=path.resolve(root,name);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.ttf')?'font/ttf':'image/png');res.end(fs.readFileSync(file));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.stack));await page.clock.install();
  await page.addInitScript(()=>{window.calls=[];window.ElMajdNative={hasSavedLogin:()=>false,phase5Action:(a,p)=>calls.push([a,JSON.parse(p)]),requestCloudHistory:()=>{}};});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const settings={role:'manager',house_id:'house',settings:[{warning_c:30,critical_c:33,fan_first_threshold_c:20,silo1_full:true,silo2_full:false}]};
  await page.evaluate(data=>{showApp();elMajdNativeEvent('cloud_connection','online');elMajdNativeEvent('phase5_data',JSON.stringify(data));},settings);
  const send=(fan=39,stages=3,temp=21.6,profile='field-io-v3')=>page.evaluate(({fan,stages,temp,profile})=>elMajdNativeEvent('telemetry',JSON.stringify({
   ...sample,io_profile:profile,firmware:profile==='field-io-v4'?'4.6.0-fan-remap':'4.5.0-four-cisterns',received_at:new Date().toISOString(),captured_at:new Date().toISOString(),mqtt_status:'online',
   fan_feedback:fan,cooling_pads:1,power_sources:2,cistern_feedback:7,cistern4:0,feed_chains:4369,feed_chains_mode:'shared_levels',
   temperature_source:'fan_estimate',temperature_estimate:{active_stages:stages,first_threshold_c:20,step_c:.8,below_threshold:stages===0,saturated:stages===7},
   i1:{volts:null,temp_c:temp,fault:0},inputs:{I2:1,I3:1,I4:1,I5:1,I6:0,I7:0,I8:null,C4:0}
  })),{fan,stages,temp,profile});
  await send();await page.click('[data-nav="live3d"]');
  assert.equal(await page.locator('.wl-matrix-grid button').count(),16);
  for(const i of [0,1,2,5])assert.equal(await page.locator('[data-live3d-item="fan-'+i+'"]').getAttribute('data-state'),'running');
  for(const i of [3,4,6,7])assert.equal(await page.locator('[data-live3d-item="fan-'+i+'"]').getAttribute('data-state'),'stopped');
  for(let row=0;row<4;row++)for(let level=0;level<4;level++)assert.equal(await page.locator('[data-live3d-item="feed-'+(row*4+level)+'"]').getAttribute('data-state'),level===0?'running':'stopped');
  assert.equal(await page.locator('[data-live3d-item="cistern-0"]').getAttribute('data-state'),'running');
  assert.equal(await page.locator('[data-live3d-item="cistern-1"]').getAttribute('data-state'),'running');
  assert.equal(await page.locator('[data-live3d-item="cistern-2"]').getAttribute('data-state'),'running');
  assert.equal(await page.locator('[data-live3d-item="cistern-3"]').getAttribute('data-state'),'stopped');
  assert.equal(await page.locator('[data-live3d-item^="cistern-"]').count(),4);
  assert.equal(await page.locator('[data-live3d-item="pad-0"]').getAttribute('data-state'),'running');
  assert.equal(await page.locator('[data-live3d-item="pad-1"]').getAttribute('data-state'),'stopped');
  assert.equal(await page.locator('#powerSourceCard').getAttribute('data-power-state'),'generator');
  await page.waitForFunction(()=>document.getElementById('wlTemperature').textContent.includes('21,6'));
  await send(18,1,20,'field-io-v4');
  for(let fan=0;fan<8;fan++)assert.equal(await page.locator('[data-live3d-item="fan-'+fan+'"]').getAttribute('data-state'),[1,4].includes(fan)?'running':'stopped');
  for(const [fan,input] of [2,7,4,1,7,5,6,3].entries())assert.equal(await page.locator('[data-live3d-item="fan-'+fan+'"] small').textContent(),'EXT I'+input);
  assert.match(await page.locator('#fanSharedNote').textContent(),/V2\/V5/);
  assert.match(await page.locator('#monitoringFanNote').textContent(),/V2\/V5/);
  await page.evaluate(()=>ElMajdLive3D.select('fan-4'));
  await page.waitForFunction(()=>document.getElementById('wlSelectedNote').textContent.includes('V2/V5'));
  assert.match(await page.locator('#live3dSelectedSource').textContent(),/EXT I7/);
  assert.match(await page.locator('#wlSelectedNote').textContent(),/V2\/V5/);
  await send(4,1,20,'field-io-v4');assert.equal(await page.locator('[data-live3d-item="fan-2"]').getAttribute('data-state'),'running');assert.equal(await page.locator('[data-live3d-item="fan-4"]').getAttribute('data-state'),'stopped');
  await send();assert.match(await page.locator('#fanSharedNote').textContent(),/V2\/V3/);
  await page.waitForFunction(()=>document.getElementById('wlSelectedNote').textContent.includes('V2/V3'));
  assert.match(await page.locator('#live3dSelectedSource').textContent(),/EXT I1/);
  assert.match(await page.locator('#wlSelectedNote').textContent(),/V2\/V3/);
  await send(0,0,null);await page.waitForFunction(()=>document.getElementById('wlTemperature').textContent.includes('< 20'));
  await send(255,7,24.8);await page.waitForFunction(()=>document.getElementById('wlTemperature').textContent.includes('≥ 24,8'));
  await page.click('[data-nav="overview"]');assert.match(await page.evaluate(()=>e.otemp.textContent),/≥ 24.8/);
  await page.clock.fastForward(21000);await page.waitForFunction(()=>document.querySelector('[data-live3d-item="fan-0"]').dataset.state==='unavailable');
  assert.equal(await page.locator('[data-live3d-item="silo-0"]').getAttribute('data-state'),'running','manual silo state does not expire with sensor telemetry');
  await page.click('[data-nav="configuration"]');await page.click('[data-noir-setting="ventilation"]');await page.fill('#fanFirstThreshold','22');await page.click('#monitoringSave');
  assert.equal(await page.evaluate(()=>calls.some(([a,p])=>a==='monitoring'&&p.first_threshold===22&&p.silo1===true&&p.silo2===false)),true);
  await page.evaluate(()=>elMajdNativeEvent('phase5_saved','monitoring'));
  const stock={capacity_per_silo_kg:15000,silos_kg:[15000,7500],total_kg:22500,daily_demand_kg:120,flock:1000,days_remaining:187.5,configured:true,accounted_through:'2026-12-20',recent_usage:[],recent_deliveries:[]};
  await page.evaluate(({settings,stock})=>elMajdNativeEvent('phase5_data',JSON.stringify({...settings,feed_inventory:stock})),{settings,stock});
  assert.match(await page.locator('#feedTotal').textContent(),/22,5/);
  assert.match(await page.locator('#feedDaily').textContent(),/120/);
  await page.click('[data-nav="configuration"]');await page.click('[data-noir-setting="feed"]');await page.fill('#compactTonnes','2.5');await page.click('#compactFeedAdd');
  assert.equal(await page.evaluate(()=>calls.some(([a,p])=>a==='feed_delivery_combined'&&p.delivered_kg===2500&&p.request_id)),true);
  await page.evaluate(()=>elMajdNativeEvent('phase5_saved','feed_delivery_combined'));
  const deliveries=await page.evaluate(()=>calls.filter(([a])=>a==='feed_delivery_combined').length);
  await page.fill('#compactTonnes','31');await page.click('#compactFeedAdd');
  assert.equal(await page.evaluate(()=>calls.filter(([a])=>a==='feed_delivery_combined').length),deliveries,'over-capacity input never sends a write');
  await page.click('[data-nav="live3d"]');await page.waitForFunction(()=>document.querySelector('#wlBuilding [data-wl-select="silo-1"] .wl-grain').getAttribute('height')==='37');
  assert.equal(await page.locator('#wlOverviewBuilding [data-wl-preview="silo-1"] .wl-grain').getAttribute('height'),'37');
  await page.click('[data-nav="status"]');await page.click('#asset-C4');assert.equal(await page.locator('#historyDialog').getAttribute('data-sensor'),'C4');await page.click('#closeChart');
  await page.click('[data-nav="configuration"]');
  await page.evaluate(data=>elMajdNativeEvent('phase5_data',JSON.stringify({...data,role:'viewer'})),settings);
  assert.equal(await page.locator('#monitoringSave').isDisabled(),true);
  assert.equal(await page.locator('[data-feed-delivery="1"]').isDisabled(),true);
  await page.evaluate(()=>elMajdNativeEvent('cloud_connection','offline'));
  assert.equal(await page.locator('[data-live3d-item="silo-0"]').getAttribute('data-state'),'unavailable');
  assert.deepEqual(errors,[]);console.log('PASS: field I/O UI, V2/V3 stage, four shared levels, pads, cisterns, manual cloud silos, estimated lower/upper limits, expiry and role-protected settings');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
