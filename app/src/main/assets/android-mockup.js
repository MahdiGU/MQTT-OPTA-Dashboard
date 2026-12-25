/* Match the approved phone composition; all values still come from native/cloud state. */
(() => {
 function start(){
  const $=id=>document.getElementById(id),q=s=>document.querySelector(s),art=window.ElMajdMockupArt,t=k=>I18n.text(k);
  const num=(v,d=1)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString(I18n.locale(),{maximumFractionDigits:d}):'—';
  const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const svg=paths=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${paths}</svg>`;
  const icons={thermo:svg('<path d="M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Z"/><path d="M12 8v10"/><circle cx="12" cy="18" r="1"/>'),gear:svg('<path d="m9 3 1-2h4l1 2 3 2 2-.2 2 3.4-1.2 1.8v4l1.2 1.8-2 3.4-2-.2-3 2-1 2h-4l-1-2-3-2-2 .2-2-3.4L3.2 14v-4L2 8.2l2-3.4L6 5Z"/><circle cx="12" cy="12" r="4"/>'),truck:svg('<path d="M2 5h13v12H2ZM15 9h4l3 4v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>'),calendar:svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M7 1v6m10-6v6M3 10h18m-13 5h1m6 0h1m-8 4h1m6 0h1"/>'),feed:svg('<path d="M5 22 17 3M9 16C0 16 3 9 3 9s8 0 6 7Zm3-5C4 9 9 3 9 3s7 4 3 8Zm1 3c7-6 10 1 10 1s-5 6-10-1ZM6 21c7-6 11 1 11 1"/>'),silo:svg('<path d="m4 6 8-5 8 5v12l-8 4-8-4Zm0 1h16M4 17h16M7 20v4m10-4v4"/>'),clock:svg('<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>')};
  I18n.add({'Days':'Jours','Weeks':'Semaines','Detailed analysis':'Analyse détaillée','Consumption history':'Historique de consommation','No daily consumption yet':'Aucun décompte enregistré','Feed delivery':'Livraison d’aliment','Estimated stock':'Stock estimé','No recent reading':'Sans données','birds':'poules','Laying rate':'Ponte','Feeding':'Alimentation','Delivery history':'Dernières livraisons','No deliveries yet':'Aucune livraison enregistrée'});
  document.documentElement.dataset.mockup='matched';document.querySelector('meta[name="theme-color"]').content='#f8f9fc';
  q('.identity img').src='elmajd-mobile-logo.svg';q('.identity img').alt='ElMAJD Automation';
  const settings=q('[data-nav="configuration"]');settings.querySelector('.nav-icon').innerHTML=icons.gear;
  // The supply chip opens Communication. The header follows the mockup's two actions.
  q('[data-nav="connection"]').hidden=true;
  const headerBack=document.createElement('button');headerBack.id='mockupHeaderBack';headerBack.type='button';headerBack.innerHTML=svg('<path d="m10 5-7 7 7 7M3 12h18"/>')+'<span>'+t('Feed')+'</span>';headerBack.onclick=()=>$('compactFeedBack').click();q('.appbar').prepend(headerBack);
  const tempButton=q('.flow-temperature'),statusTemp=$('tempCard');
  for(const [node,id] of [[tempButton,'mockupOverviewTemp'],[statusTemp,'mockupStatusTemp']]){const face=document.createElement('span');face.className='mockup-temperature';face.innerHTML=icons.thermo+`<strong id="${id}">—</strong><small></small>`;node.append(face);}
  // Replace flat symbols with shaded, individually driven equipment illustrations.
  document.querySelectorAll('.fan-card .fan').forEach(node=>node.innerHTML=art.fan());
  ['I2','I3','I4','C4'].forEach(key=>$('asset-'+key).querySelector('.tank').innerHTML=art.tank());
  [$('coolingPad'),$('coolingPadRight')].forEach(node=>node.querySelector('.cooling-pad').innerHTML=art.pad());
  [1,2].forEach(n=>$('asset-I'+(n+4)).querySelector('.silo').innerHTML=art.silo(n));
  const fanWall=document.createElementNS('http://www.w3.org/2000/svg','svg');fanWall.setAttribute('viewBox','0 0 620 280');fanWall.setAttribute('preserveAspectRatio','none');fanWall.classList.add('mockup-fan-wall');fanWall.setAttribute('aria-hidden','true');
  fanWall.innerHTML=`<defs><linearGradient id="mockupWall"><stop stop-color="#d2d7dd"/><stop offset=".5" stop-color="#fafbfc"/><stop offset="1" stop-color="#d4d9df"/></linearGradient><pattern id="mockupCladding" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 0v12" stroke="#c0c8d0" stroke-width="1"/></pattern></defs><path d="M5 87 310 8 615 87V264H5Z" fill="url(#mockupWall)" stroke="#c1c9d1" stroke-width="2"/><path d="M5 87 310 8 615 87V264H5Z" fill="url(#mockupCladding)"/><path d="M1 86 310 3 619 86" stroke="#c3cbd4" stroke-width="9" fill="none"/><path d="M8 268h604" stroke="#cbd2da" stroke-width="15"/>`;
  $('fanGrid').prepend(fanWall);
  // Compact metrics: the original values stay in the accessible tree.
  const overview=q('[data-screen="overview"]'),grid=overview.querySelector('.kpis'),eggs=q('.flow-metric-production'),flock=q('.flow-metric-flock'),rate=q('.flow-metric-rate');
  eggs.insertAdjacentHTML('beforeend','<strong class="mockup-egg-value" aria-hidden="true">—</strong><span class="mockup-date-chip" aria-hidden="true"></span>');
  flock.insertAdjacentHTML('beforeend','<span class="mockup-age-chip" aria-hidden="true"></span>');
  rate.querySelector('.kpi-icon').insertAdjacentHTML('beforeend','<b class="mockup-ring-value" aria-hidden="true">—</b>');
  $('feedOverview').querySelector('header>svg').outerHTML=icons.silo;
  // The mockup shows production and mortality together. Expanded original charts remain available.
  const performance=document.createElement('section');performance.id='mockupPerformance';performance.className='mockup-performance';performance.innerHTML='<div class="mockup-chart-toolbar"><div class="mockup-period" role="group"></div><div class="mockup-chart-legend"><span><i></i>Ponte</span><span><i></i>Mortalité</span></div></div><div id="mockupCombinedChart"></div><output id="mockupChartReading" aria-live="polite"></output>';
  grid.after(performance);const detailed=document.createElement('details');detailed.id='mockupDetailedAnalysis';detailed.innerHTML='<summary>'+t('Detailed analysis')+'</summary>';performance.after($('overviewCartons'),detailed);detailed.append(overview.querySelector('.weekly'));
  const scrollChart=()=>{q('[data-nav="overview"]').click();performance.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});};rate.onclick=scrollChart;q('.flow-performance-link').onclick=scrollChart;
  let lastChartKey='',points=[];
  function drawCombined(){
   const period=state.performance==='weekly'?'weekly':'daily',visibleRows=e.app.classList.contains('hidden')?[]:state.rows,normalized=FlowData.normalize(visibleRows),through=normalized.at(-1)?.date||FlockAge.today();
   const rows=period==='weekly'?FlockAge.weekly(normalized):FlowData.series(visibleRows,'daily',through).slice(-7),key=JSON.stringify([period,rows,I18n.locale(),state.cloud]);if(key===lastChartKey)return;lastChartKey=key;points=rows;
   performance.querySelector('.mockup-period').innerHTML=['daily','weekly'].map(p=>`<button type="button" data-mockup-period="${p}" aria-pressed="${p===period}">${t(p==='daily'?'Days':'Weeks')}</button>`).join('');
   performance.querySelector('.mockup-chart-legend').innerHTML='<span><i></i>'+t('Laying rate')+'</span><span title="'+t('birds')+'"><i></i>'+t('Mortality')+'</span>';
   const rateValues=rows.map(r=>r.rate).filter(v=>v!==null),mortValues=rows.map(r=>r.mortality).filter(v=>v!==null),host=$('mockupCombinedChart');
   if(!rateValues.length&&!mortValues.length){host.innerHTML='<p class="mockup-chart-empty">'+t('No production data for this period.')+'</p>';$('mockupChartReading').textContent='';return;}
   const lo=rateValues.length?Math.max(0,Math.floor((Math.min(...rateValues)-2)/2)*2):0,hi=rateValues.length?Math.min(100,Math.ceil((Math.max(...rateValues)+2)/2)*2):100,top=14,bottom=124,left=36,right=324,step=(right-left)/Math.max(1,rows.length-1),x=n=>left+step*n,y=v=>bottom-(v-lo)/Math.max(1,hi-lo)*(bottom-top),mortMax=Math.max(1,...mortValues),my=v=>bottom-v/mortMax*(bottom-top);
   let line='',connected=false;rows.forEach((r,n)=>{if(r.rate===null){connected=false;return;}line+=(connected?'L':'M')+x(n)+' '+y(r.rate);connected=true;});
   const label=r=>period==='weekly'?'S'+r.ageWeek:new Date(r.date+'T12:00:00Z').toLocaleDateString(I18n.locale(),{day:'2-digit',timeZone:'UTC'});
   const context=r=>(period==='weekly'?t('Age week')+' '+r.ageWeek:r.date)+' · '+num(r.rate)+' % · '+num(r.mortality,0)+' '+t('Mortality')+' ('+t('birds')+')';
   host.innerHTML=`<svg viewBox="0 0 360 151" role="img" aria-label="${safe(t('Production performance')+' · '+t(period==='daily'?'Daily':'Weekly')+' · '+t('Mortality')+' ('+t('birds')+')')}"><g class="mockup-chart-grid">${[0,1,2,3,4].map(i=>`<path d="M${left} ${top+(bottom-top)*i/4}H${right}"/><text x="29" y="${top+(bottom-top)*i/4+3}" text-anchor="end">${num(hi-(hi-lo)*i/4)} %</text>`).join('')}</g><g class="mockup-chart-axis">${[0,.5,1].map(r=>`<text x="330" y="${my(mortMax*r)+3}">${num(mortMax*r,0)}</text>`).join('')}${rows.map((r,n)=>`<text x="${x(n)}" y="143" text-anchor="middle">${label(r)}</text>`).join('')}</g>${rows.map((r,n)=>r.mortality===null?'':`<rect class="mockup-mortality-bar" data-mockup-point="${n}" x="${x(n)-7}" y="${my(r.mortality)}" width="14" height="${Math.max(1,bottom-my(r.mortality))}" rx="1.5" tabindex="0" role="button" aria-label="${safe(context(r))}"><title>${safe(context(r))}</title></rect>`).join('')}<path class="mockup-rate-line" d="${line}"/>${rows.map((r,n)=>r.rate===null?'':`<circle class="mockup-rate-point" data-mockup-point="${n}" cx="${x(n)}" cy="${y(r.rate)}" r="3.7" tabindex="0" role="button" aria-label="${safe(context(r))}"><title>${safe(context(r))}</title></circle>`).join('')}</svg>`;
   $('mockupChartReading').textContent=state.cloud?'':t('Offline · last loaded records');
  }
  performance.onclick=event=>{const control=event.target.closest('[data-mockup-period],[data-mockup-point]');if(!control)return;if(control.dataset.mockupPeriod){q(`[data-flow-period="${control.dataset.mockupPeriod}"]`).click();drawCombined();}else{const row=points[Number(control.dataset.mockupPoint)];$('mockupChartReading').textContent=(state.performance==='weekly'?t('Age week')+' '+row.ageWeek:row.date)+' · '+num(row.rate)+' % · '+num(row.mortality,0)+' '+t('Mortality')+' ('+t('birds')+')';}};
  performance.onkeydown=event=>{if(event.target.matches('[data-mockup-point]')&&['Enter',' '].includes(event.key)){event.preventDefault();event.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}};
  new MutationObserver(drawCombined).observe($('flowPerformance'),{childList:true});
  // Feed is a split illustration/total card, a separate delivery card, and actual consumption history.
  const feedPanel=$('feedInventoryPanel'),stockVisual=feedPanel.querySelector('.compact-stock-visual');stockVisual.innerHTML=[1,2].map(n=>`<div>${art.silo(n,true)}<b>S${n}</b><strong id="compactSiloKg${n}">— t</strong></div>`).join('');
  const stockCard=document.createElement('section');stockCard.className='mockup-stock-card';const stockTop=document.createElement('div');stockTop.className='mockup-stock-top';const stockSummary=feedPanel.querySelector(':scope > .feed-stock-summary'),total=stockSummary.firstElementChild;
  total.className='mockup-stock-total';total.insertAdjacentHTML('beforeend','<small>120 g / poule / jour</small>');feedPanel.prepend(stockCard);stockCard.append(stockTop,stockSummary);stockTop.append(stockVisual,total);
  stockSummary.children[0].insertAdjacentHTML('afterbegin',icons.feed);stockSummary.children[1].insertAdjacentHTML('afterbegin',icons.calendar);
  $('compactDelivery').querySelector('h3 svg').outerHTML=icons.truck;
  const history=document.createElement('section');history.id='mockupFeedHistory';history.className='mockup-feed-history';$('compactDelivery').after(history);
  const usage=feedPanel.querySelector(':scope > details:not(.compact-stock-details)');if(usage)feedPanel.querySelector('.compact-stock-details').append(usage);
  function sceneLayout(){const scene=$('wlOverviewBuilding'),drawing=scene.querySelector('svg');drawing?.setAttribute('viewBox','0 65 1190 845');drawing?.setAttribute('preserveAspectRatio','none');scene.querySelector('[data-wl-preview="egg-depot"]>g')?.setAttribute('transform','translate(915 660) scale(1.3)');[0,1].forEach((n)=>scene.querySelector(`[data-wl-preview="silo-${n}"]>g`)?.setAttribute('transform',`translate(${976+n*125} 400) scale(1.12)`));[[2,430,147],[3,500,147],[4,430,224],[5,500,224]].forEach(([n,x,y])=>scene.querySelector(`[data-wl-preview="fan-${n}"]>g`)?.setAttribute('transform',`translate(${x} ${y})`));}
  const sceneObserver=new MutationObserver(sceneLayout);sceneObserver.observe($('wlOverviewBuilding'),{childList:true});sceneLayout();
  function render(){
   const snap=ElMajdLive3D.snapshot(),telemetry=snap.telemetry,estimate=telemetry?.temperature_estimate,value=telemetry?.i1?.fault===0?telemetry.i1.temp_c:null,estimated=telemetry?.temperature_source==='fan_estimate';
   $('feedChainTitle').innerHTML=icons.feed+t('Feeding');
   const temperature=estimate?.below_threshold?'< '+num(estimate.first_threshold_c)+' °C':typeof value==='number'&&Number.isFinite(value)?(estimate?.saturated?'≥ ':estimated?'≈ ':'')+num(value)+' °C':'—';
   ['mockupOverviewTemp','mockupStatusTemp'].forEach(id=>{$(id).textContent=temperature;$(id).nextElementSibling.textContent=temperature==='—'?t('No recent reading'):estimated?t('Estimated').toLocaleLowerCase():t('Temperature');});
   const records=FlowData.normalize(e.app.classList.contains('hidden')?[]:state.rows),latest=records.at(-1);eggs.querySelector('.mockup-egg-value').textContent=num(latest?.eggs,0);eggs.querySelector('.mockup-date-chip').textContent=latest?new Date(latest.date+'T12:00:00Z').toLocaleDateString(I18n.locale(),{day:'2-digit',month:'short',timeZone:'UTC'}):'—';flock.querySelector('.mockup-age-chip').textContent=(FlockAge.at()?.week??'—')+(I18n.locale().startsWith('fr')?' sem.':' wk');rate.querySelector('.mockup-ring-value').textContent=latest?.rate===null||latest?.rate===undefined?'—':num(latest.rate,0)+'%';
   const inv=snap.feedInventory,capacity=inv?.capacity_per_silo_kg;[1,2].forEach(n=>{const kg=inv?.silos_kg?.[n-1],known=typeof kg==='number'&&Number.isFinite(kg),ratio=known&&capacity>0?Math.max(0,Math.min(1,kg/capacity)):0;document.querySelectorAll(`[data-mock-silo-fill="${n}"]`).forEach(fill=>{fill.setAttribute('height',String(61*ratio));fill.setAttribute('y',String(104-61*ratio));fill.closest('svg').dataset.stockKnown=String(known);});});
   const daily=inv?.daily_demand_kg;if(typeof daily==='number')$('feedDaily').textContent=daily>=1000?num(daily/1000)+' t/j':num(daily)+' kg/j';
   const rows=Array.isArray(inv?.recent_deliveries)?inv.recent_deliveries.slice(0,3):[];history.innerHTML='<h3>'+icons.clock+t('Delivery history')+'</h3>'+(rows.length?rows.map(r=>{const stamp=Date.parse(r.created_at),date=Number.isFinite(stamp)?new Date(stamp+3600000).toLocaleDateString(I18n.locale(),{day:'2-digit',month:'short',timeZone:'UTC'}):'—';return '<div><span>'+safe(date)+'<small>S1 + '+num(r.silo1_added_kg/1000,2)+' t · S2 + '+num(r.silo2_added_kg/1000,2)+' t</small></span><strong>+ '+num(r.total_kg/1000,2)+' t</strong></div>';}).join(''):'<p>'+t('No deliveries yet')+'</p>');
   const summary=$('feedChainSummary');summary.title=summary.textContent;const simulated=/simul/i.test(q('.feed-chain-state').textContent);overview.querySelector('.wl-simulation-note').hidden=!simulated;
   $('compactPower').querySelector('span').textContent=t(({steg:'STEG',generator:'Generator',none:'No supply',conflict:'Supply conflict'})[$('compactPower').dataset.state]||'Supply unknown');
   drawCombined();
  }
  const previous=window.elMajdNativeEvent;window.elMajdNativeEvent=(type,data)=>{previous(type,data);if(['telemetry','phase5_data','phase5_saved','phase5_error','cloud_connection','cloud_error','configuration','production_history','production_saved','production_deleted','production_page'].includes(type))render();};
  addEventListener('elmajd-live3d',render);addEventListener('elmajd-flow-records',render);addEventListener('elmajd-language',()=>{lastChartKey='';detailed.querySelector('summary').textContent=t('Detailed analysis');headerBack.querySelector('span').textContent=t('Feed');sceneLayout();render();});
  new MutationObserver(()=>{if(e.app.classList.contains('hidden'))render();}).observe(e.app,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});render();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
