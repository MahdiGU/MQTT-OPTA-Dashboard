const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),root=path.resolve('app/src/main/assets');
const mime={'.js':'application/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{const file=path.resolve(root,new URL(req.url,'http://localhost').pathname.slice(1)||'index.html');if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',mime[path.extname(file)]||'image/png');res.end(fs.readFileSync(file));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date('2026-11-12T12:00:00Z')});
  await page.addInitScript(()=>{window.calls=[];window.ElMajdNative={hasSavedLogin:()=>false,phase5Action:(a,p)=>calls.push([a,JSON.parse(p)]),requestCloudHistory:s=>calls.push(['history',s])};});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const shared={role:'manager',house_id:'test-house',settings:[{fan_first_threshold_c:20}],feed_inventory:{capacity_per_silo_kg:15000,silos_kg:[5000,6250],total_kg:11250,daily_demand_kg:1200,days_remaining:9.375,configured:true,flock:10000,recent_usage:[],recent_deliveries:[]}};
  await page.evaluate(data=>{showApp();elMajdNativeEvent('cloud_connection','online');elMajdNativeEvent('phase5_data',JSON.stringify(data));},shared);
  assert.equal(await page.locator('[data-screen="overview"]>.hero').isVisible(),false);
  assert.equal(await page.locator('html').getAttribute('data-mockup'),'matched');
  assert.equal(await page.locator('.identity img').getAttribute('src'),'elmajd-mobile-logo-white.svg');
  assert.equal(await page.locator('#wlOverviewBuilding [data-wl-preview="fan-2"]>g').getAttribute('transform'),'translate(430 147)','Overview V3 is above V5, matching the Status wall');
  await page.evaluate(()=>elMajdNativeEvent('production_history',JSON.stringify([
   {id:1,production_date:'2026-11-11',production_rate:90,eggs:900,mortality:3,chicken_count:1000},
   {id:2,production_date:'2026-11-09',production_rate:80,eggs:800,mortality:2,chicken_count:1000},
   {id:3,production_date:'2026-11-08',production_rate:60,eggs:600,mortality:1,chicken_count:1000}
  ])));
  assert.equal(await page.locator('.mockup-rate-point').count(),3,'combined chart preserves missing calendar days');
  assert.equal(await page.locator('.mockup-mortality-bar').count(),3);
  const box=selector=>page.locator(selector).boundingBox();
  const [flockBox,eggsBox,rateBox,plotBox,navBox]=await Promise.all(['.flow-metric-flock','.flow-metric-production','.flow-metric-rate','#mockupPerformance','.app>.nav'].map(box));
  assert.equal(flockBox.y,eggsBox.y,'flock and eggs share the first compact row');assert.ok(rateBox.y>flockBox.y);assert.ok(plotBox.y>rateBox.y+rateBox.height-1);assert.ok(plotBox.y+plotBox.height<navBox.y,'combined chart is above the navigation on a 390x844 phone');
  await page.click('[data-mockup-period="weekly"]');assert.equal(await page.locator('.mockup-rate-point').count(),1);assert.equal(await page.locator('[data-mortality-period="weekly"]').getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('.mockup-mortality-bar').getAttribute('aria-label'),/6.*Mortalité/,'weekly mortality is a total, not an average or percent');
  await page.locator('.mockup-rate-point').focus();await page.keyboard.press('Enter');assert.match(await page.locator('#mockupChartReading').textContent(),/76,7.*6/);
  await page.click('[data-mockup-period="daily"]');
  for(const name of ['overview','status','live3d','production','alarms'])assert.ok(await page.locator(`[data-nav="${name}"]`).getAttribute('aria-label'));
  const send=()=>page.evaluate(()=>elMajdNativeEvent('telemetry',JSON.stringify({...sample,firmware:'4.5.0-four-cisterns',io_profile:'field-io-v3',mqtt_status:'online',captured_at:new Date().toISOString(),received_at:new Date().toISOString(),fan_feedback:39,cooling_pads:1,cistern_feedback:7,cistern4:0,feed_chains:4369,feed_chains_mode:'shared_levels',power_sources:1,temperature_source:'fan_estimate',i1:{temp_c:21.6,volts:null,fault:0},temperature_estimate:{active_stages:3,first_threshold_c:20,step_c:.8,below_threshold:false,saturated:false},inputs:{I2:1,I3:1,I4:1,C4:0}})));
  await send();assert.equal(await page.locator('#compactPower').getAttribute('data-state'),'steg');
  await page.click('[data-nav="status"]');
  assert.equal(await page.locator('#cisternGrid>.sensor-button').count(),6);
  assert.equal(await page.locator('.compact-fans .fan-card').count(),8);
  const statusEnd=await box('#feedChainPanel');assert.ok(statusEnd.y+statusEnd.height<(await box('.app>.nav')).y,'all three Status illustration panels fit above navigation');
  assert.equal(await page.locator('#fan-3 .compact-shutters').evaluate(n=>getComputedStyle(n).display),'block');
  assert.equal(await page.locator('#fan-0 .compact-blades').evaluate(n=>getComputedStyle(n).display),'inline');
  await page.click('#asset-C4');assert.equal(await page.locator('#historyDialog').getAttribute('data-sensor'),'C4');await page.click('#closeChart');
  await page.locator('.feed-chain-tile').first().focus();await page.keyboard.press('Enter');
  assert.equal(await page.locator('[data-screen="live3d"]').isVisible(),true);assert.equal(await page.evaluate(()=>ElMajdLive3D.snapshot().selected),'feed-0');
  await page.click('[data-nav="overview"]');await page.click('#feedOverview');
  assert.equal(await page.locator('#monitoringPanel').isVisible(),false,'feed subpage keeps unrelated settings out of the delivery workflow');
  const [visual,total,daily,days]=await Promise.all(['.compact-stock-visual','.mockup-stock-total','#feedDaily','#feedDays'].map(box));assert.ok(visual.x<total.x,'silos sit to the left of the stock total');assert.equal(Math.round(daily.y),Math.round(days.y),'consumption and cover share a horizontal footer');
  assert.equal(await page.locator('#compactDelivery input[type="radio"]').count(),0,'one combined delivery replaces silo selection');
  await page.fill('#compactTonnes','2.5');await page.click('#compactFeedAdd');
  let writes=await page.evaluate(()=>calls.filter(([a])=>a==='feed_delivery_combined'));assert.equal(writes.length,1);assert.equal('silo' in writes[0][1],false);assert.equal(writes[0][1].delivered_kg,2500);assert.equal(writes[0][1].house_id,'test-house');assert.ok(writes[0][1].request_id);
  assert.equal(await page.locator('#compactFeedAdd').isDisabled(),true,'pending request cannot be double-submitted');
  await page.evaluate(()=>elMajdNativeEvent('phase5_error','network test failure'));await page.click('#compactFeedAdd');
  writes=await page.evaluate(()=>calls.filter(([a])=>a==='feed_delivery_combined'));assert.equal(writes.length,2);assert.equal(writes[0][1].request_id,writes[1][1].request_id,'retry preserves existing cloud idempotency key');
  await page.evaluate(()=>elMajdNativeEvent('phase5_saved','feed_delivery_combined'));assert.equal(await page.locator('#compactTonnes').inputValue(),'');
  await page.fill('#compactTonnes','31');await page.click('#compactFeedAdd');assert.equal(await page.evaluate(()=>calls.filter(([a])=>a==='feed_delivery_combined').length),2,'invalid quantity never invokes a write');
  await page.fill('#compactTonnes','20');assert.equal(await page.locator('#compactTonnes').evaluate(input=>input.checkValidity()),false);await page.click('#compactFeedAdd');assert.equal(await page.evaluate(()=>calls.filter(([a])=>a==='feed_delivery_combined').length),2,'remaining capacity is validated before submitting');
  await page.evaluate(data=>elMajdNativeEvent('phase5_data',JSON.stringify({...data,role:'viewer'})),shared);assert.equal(await page.locator('#compactFeedAdd').isDisabled(),true);
  await page.evaluate(()=>elMajdNativeEvent('cloud_connection','offline'));assert.equal(await page.locator('#compactFeedAdd').isDisabled(),true);assert.equal(await page.locator('#compactPower').getAttribute('data-state'),'unavailable');
  await page.click('[data-nav="configuration"]');assert.equal(await page.locator('#noirSettingsMenu').isVisible(),true,'gear restores the settings category menu');await page.click('[data-noir-setting="ventilation"]');assert.equal(await page.locator('#monitoringPanel').isVisible(),true);
  await page.click('[data-nav="status"]');assert.equal(await page.locator('#fan-0 .compact-unknown').evaluate(n=>getComputedStyle(n).display),'block');assert.equal(await page.locator('#fan-0 .compact-shutters').evaluate(n=>getComputedStyle(n).display),'none');
  for(const width of [320,390,768,1100]){await page.setViewportSize({width,height:844});for(const route of ['overview','status','configuration','connection','production','alarms']){await page.click(route==='connection'?'#compactPower':`[data-nav="${route}"]`);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,route+' fits '+width);const box=await page.locator('.app>.nav').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1,'navigation remains on screen');}}
  await page.setViewportSize({width:390,height:844});await page.click('[data-nav="overview"]');await page.click('#feedOverview');await page.click('#mockupHeaderBack');assert.equal(await page.locator('[data-screen="overview"]').isVisible(),true);
  await page.evaluate(()=>{e.app.classList.add('hidden');e.login.classList.remove('hidden');});assert.equal(await page.locator('#compactSiloKg1').textContent(),'— t');assert.equal(await page.locator('.mockup-rate-point').count(),0,'logout clears the new combined chart');
  assert.deepEqual(errors,[]);console.log('PASS: compact Android navigation, sensor/chain history, known versus unknown states, single delivery form, roles, offline protection, idempotent retry, logout clearing and 320–1100px layouts');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
