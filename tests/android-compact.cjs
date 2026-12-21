const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),root=path.resolve('app/src/main/assets');
const mime={'.js':'application/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{const file=path.resolve(root,new URL(req.url,'http://localhost').pathname.slice(1)||'index.html');if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',mime[path.extname(file)]||'image/png');res.end(fs.readFileSync(file));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.clock.install();
  await page.addInitScript(()=>{window.calls=[];window.ElMajdNative={hasSavedLogin:()=>false,phase5Action:(a,p)=>calls.push([a,JSON.parse(p)]),requestCloudHistory:s=>calls.push(['history',s])};});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const shared={role:'manager',house_id:'test-house',settings:[{fan_first_threshold_c:20}],feed_inventory:{capacity_per_silo_kg:12500,silos_kg:[5000,6250],total_kg:11250,daily_demand_kg:1200,days_remaining:9.375,configured:true,flock:10000,recent_usage:[]}};
  await page.evaluate(data=>{showApp();elMajdNativeEvent('cloud_connection','online');elMajdNativeEvent('phase5_data',JSON.stringify(data));},shared);
  assert.equal(await page.locator('[data-screen="overview"]>.hero').isVisible(),false);
  for(const name of ['overview','status','live3d','production','alarms'])assert.ok(await page.locator(`[data-nav="${name}"]`).getAttribute('aria-label'));
  const send=()=>page.evaluate(()=>elMajdNativeEvent('telemetry',JSON.stringify({...sample,firmware:'4.5.0-four-cisterns',io_profile:'field-io-v3',mqtt_status:'online',captured_at:new Date().toISOString(),received_at:new Date().toISOString(),fan_feedback:39,cooling_pads:1,cistern_feedback:7,cistern4:0,feed_chains:4369,feed_chains_mode:'shared_levels',power_sources:1,temperature_source:'fan_estimate',i1:{temp_c:21.6,volts:null,fault:0},temperature_estimate:{active_stages:3,first_threshold_c:20,step_c:.8,below_threshold:false,saturated:false},inputs:{I2:1,I3:1,I4:1,C4:0}})));
  await send();assert.equal(await page.locator('#compactPower').getAttribute('data-state'),'steg');
  await page.click('[data-nav="status"]');
  assert.equal(await page.locator('#cisternGrid>.sensor-button').count(),6);
  assert.equal(await page.locator('.compact-fans .fan-card').count(),8);
  assert.equal(await page.locator('#fan-3 .compact-shutters').evaluate(n=>getComputedStyle(n).display),'block');
  assert.equal(await page.locator('#fan-0 .compact-blades').evaluate(n=>getComputedStyle(n).display),'inline');
  await page.click('#asset-C4');assert.equal(await page.locator('#historyDialog').getAttribute('data-sensor'),'C4');await page.click('#closeChart');
  await page.locator('.feed-chain-tile').first().focus();await page.keyboard.press('Enter');
  assert.equal(await page.locator('[data-screen="live3d"]').isVisible(),true);assert.equal(await page.evaluate(()=>ElMajdLive3D.snapshot().selected),'feed-0');
  await page.click('[data-nav="overview"]');await page.click('#feedOverview');
  assert.equal(await page.locator('#monitoringPanel').isVisible(),false,'feed subpage keeps unrelated settings out of the delivery workflow');
  await page.check('#compactDelivery input[value="2"]');await page.fill('#compactTonnes','2.5');await page.click('#compactFeedAdd');
  let writes=await page.evaluate(()=>calls.filter(([a])=>a==='feed_delivery'));assert.equal(writes.length,1);assert.equal(writes[0][1].silo,2);assert.equal(writes[0][1].delivered_kg,2500);assert.equal(writes[0][1].house_id,'test-house');assert.ok(writes[0][1].request_id);
  assert.equal(await page.locator('#compactFeedAdd').isDisabled(),true,'pending request cannot be double-submitted');
  await page.evaluate(()=>elMajdNativeEvent('phase5_error','network test failure'));await page.click('#compactFeedAdd');
  writes=await page.evaluate(()=>calls.filter(([a])=>a==='feed_delivery'));assert.equal(writes.length,2);assert.equal(writes[0][1].request_id,writes[1][1].request_id,'retry preserves existing cloud idempotency key');
  await page.evaluate(()=>elMajdNativeEvent('phase5_saved','feed_delivery'));assert.equal(await page.locator('#compactTonnes').inputValue(),'');
  await page.fill('#compactTonnes','13');await page.click('#compactFeedAdd');assert.equal(await page.evaluate(()=>calls.filter(([a])=>a==='feed_delivery').length),2,'invalid quantity never invokes a write');
  await page.evaluate(data=>elMajdNativeEvent('phase5_data',JSON.stringify({...data,role:'viewer'})),shared);assert.equal(await page.locator('#compactFeedAdd').isDisabled(),true);
  await page.evaluate(()=>elMajdNativeEvent('cloud_connection','offline'));assert.equal(await page.locator('#compactFeedAdd').isDisabled(),true);assert.equal(await page.locator('#compactPower').getAttribute('data-state'),'unavailable');
  await page.click('[data-nav="configuration"]');assert.equal(await page.locator('#monitoringPanel').isVisible(),true,'gear always restores complete settings');
  await page.click('[data-nav="status"]');assert.equal(await page.locator('#fan-0 .compact-unknown').evaluate(n=>getComputedStyle(n).display),'block');assert.equal(await page.locator('#fan-0 .compact-shutters').evaluate(n=>getComputedStyle(n).display),'none');
  for(const width of [320,390,768,1100]){await page.setViewportSize({width,height:844});for(const route of ['overview','status','configuration','connection','production','alarms']){await page.click(`[data-nav="${route}"]`);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,route+' fits '+width);const box=await page.locator('.app>.nav').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1,'navigation remains on screen');}}
  await page.setViewportSize({width:390,height:844});await page.click('[data-nav="overview"]');await page.click('#feedOverview');await page.click('#compactFeedBack');assert.equal(await page.locator('[data-screen="overview"]').isVisible(),true);
  await page.evaluate(()=>{e.app.classList.add('hidden');e.login.classList.remove('hidden');});assert.equal(await page.locator('#compactSiloKg1').textContent(),'— t');
  assert.deepEqual(errors,[]);console.log('PASS: compact Android navigation, sensor/chain history, known versus unknown states, single delivery form, roles, offline protection, idempotent retry, logout clearing and 320–1100px layouts');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
