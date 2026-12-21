/* Android presentation only. Native handlers remain the sole source of reads/writes. */
(() => {
 function start(){
  const $=id=>document.getElementById(id),q=s=>document.querySelector(s),t=k=>I18n.text(k);
  const svg=body=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const icons={power:svg('<path d="M8 2v5m8-5v5M5 7h14v3a7 7 0 0 1-7 7v5"/>'),back:svg('<path d="m10 5-7 7 7 7M3 12h18"/>'),feed:svg('<path d="M12 21V5m0 9C3 15 3 9 3 9s8-1 9 5Zm0-4c9 1 9-5 9-5s-8-1-9 5Zm0 10c9 1 9-5 9-5s-8-1-9 5Z"/>'),fan:svg('<circle cx="12" cy="12" r="9"/><path d="M12 11c-7-8 6-11 2 0m-1 1c10-3 9 10 0 2m-2-1c-3 10-13 2-1-1"/>'),water:svg('<path d="M12 2C8 8 4 12 4 16a8 8 0 0 0 16 0c0-4-4-8-8-14Z"/>'),history:svg('<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>')};
  I18n.add({'Feed':'Aliment','Water':'Eau','Ventilation':'Ventilation','Delivery':'Livraison','Add':'Ajouter','More stock actions':'Autres actions de stock','Supply unknown':'Source inconnue','No supply':'Aucune source','Supply conflict':'Conflit sources','Estimated':'Estimée','Shared by level':'Signal partagé par étage','Unknown':'Indéterminé','Back to overview':'Retour à l’accueil','Stock details':'Détails du stock','Daily consumption':'Consommation quotidienne','Active':'Actif','Declare empty':'Déclarer vide'});
  document.documentElement.dataset.androidUi='compact';
  const overview=q('[data-screen="overview"]'),status=q('[data-screen="status"]'),configuration=q('[data-screen="configuration"]');
  // Accessible names stay available when the inactive bottom tabs display only an icon.
  q('[data-nav="alarms"] .nav-icon').innerHTML=icons.history;
  function navigationLabels(){document.querySelectorAll('[data-nav]').forEach(b=>b.setAttribute('aria-label',b.textContent.trim()));}
  navigationLabels();
  const power=document.createElement('button');power.id='compactPower';power.type='button';power.className='compact-power';power.innerHTML=icons.power+'<span></span>';
  q('.flow-header-actions').prepend(power);power.onclick=()=>q('[data-nav="connection"]').click();
  const supply=$('powerSourceCard');q('[data-screen="connection"]').append(supply);
  function powerState(){const value=supply.dataset.powerState;power.dataset.state=value;power.querySelector('span').textContent=t(({steg:'STEG',generator:'Generator',none:'No supply',conflict:'Supply conflict'})[value]||'Supply unknown');power.setAttribute('aria-label',$('powerSourceState').textContent);power.title=$('powerSourceState').textContent;}
  new MutationObserver(powerState).observe(supply,{attributes:true,attributeFilter:['data-power-state'],childList:true,subtree:true,characterData:true});powerState();
  // Preserve the connectivity details, but give the home screen room for the house and KPIs.
  const quick=$('deviceStatus').closest('.panel');q('[data-screen="connection"]').append(quick);
  const grid=overview.querySelector('.kpis'),flock=q('.flow-metric-flock'),eggs=q('.flow-metric-production'),rate=q('.flow-metric-rate'),feed=$('feedOverview');
  flock.append($('webFlockAge'));feed.classList.add('compact-feed-kpi');grid.append(flock,eggs,rate,feed,$('overviewCartons'));
  const explore=q('.flow-explore');explore.setAttribute('aria-label',t('Explore the 3D house'));
  // Compact equipment cards reuse the original history buttons and their sensor keys.
  const temp=$('tempCard').closest('.panel'),fans=$('fanGrid').closest('.panel'),water=$('cisternGrid').closest('.panel'),pads=$('coolingPad').closest('.panel'),silos=$('siloGrid').closest('.panel'),chains=$('feedChainPanel');
  temp.classList.add('compact-temperature');fans.classList.add('compact-fans');water.classList.add('compact-water');silos.classList.add('compact-silos');chains.classList.add('compact-chains');
  status.append(temp,fans,water,chains);$('cisternGrid').append($('coolingPad'),$('coolingPadRight'));pads.hidden=true;
  const chainBody=document.createElement('div');chainBody.className='compact-chain-body';chains.append(chainBody);
  const matrix=document.createElement('div');matrix.className='compact-chain-matrix';matrix.innerHTML='<div class="compact-levels"><span></span><b>E1</b><b>E2</b><b>E3</b><b>E4</b></div>';
  chains.querySelectorAll('.feed-chain-row').forEach(row=>matrix.append(row));chainBody.append(matrix,silos);silos.querySelector('.panel-head').hidden=true;
  const tiles=[...chains.querySelectorAll('.feed-chain-tile')];tiles.forEach((tile,i)=>{tile.tabIndex=0;tile.setAttribute('role','button');const select=()=>{q('[data-nav="live3d"]').click();window.ElMajdLive3D.select('feed-'+i);};tile.onclick=select;tile.onkeydown=event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();select();}};});
  const fanGraphic='<svg viewBox="0 0 72 72" aria-hidden="true"><rect x="3" y="3" width="66" height="66" rx="9" fill="#e2e7ec" stroke="#a8b3bc"/><circle cx="36" cy="36" r="28" fill="#34434c" stroke="#81949d"/><g class="compact-blades" fill="currentColor"><path d="M36 33C17 20 28 6 37 17c4 5 3 11-1 16Z"/><path d="M39 36c13-19 27-8 16 1-5 4-11 3-16-1Z"/><path d="M36 39c19 13 8 27-1 16-4-5-3-11 1-16Z"/><path d="M33 36C20 55 6 44 17 35c5-4 11-3 16 1Z"/></g><circle cx="36" cy="36" r="5" fill="#d2dde1"/><g class="compact-shutters" stroke="#8e9ba6" stroke-width="3"><path d="M17 19h38M13 26h46M11 33h50M11 40h50M13 47h46M17 54h38"/></g><text class="compact-unknown" x="36" y="45" text-anchor="middle" fill="#fff" font-size="28">?</text></svg>';
  document.querySelectorAll('.fan-card .fan').forEach(n=>n.innerHTML=fanGraphic);
  const caption=document.createElement('p');caption.className='compact-state-key';caption.setAttribute('data-compact-key','');fans.append(caption);
  const siloVisual=n=>`<svg class="compact-silo-illustration" viewBox="0 0 90 160" aria-hidden="true"><defs><linearGradient id="compactSteel${n}"><stop stop-color="#a3afb8"/><stop offset=".4" stop-color="#f7f9fa"/><stop offset="1" stop-color="#8e9da7"/></linearGradient><clipPath id="compactSiloClip${n}"><path d="M16 29h58v79l-29 27-29-27Z"/></clipPath></defs><path d="m13 29 32-22 32 22Z" fill="url(#compactSteel${n})" stroke="#7a8b96"/><path d="M16 29h58v79l-29 27-29-27Z" fill="url(#compactSteel${n})" stroke="#7a8b96"/><g clip-path="url(#compactSiloClip${n})"><path d="M17 35h56m-56 5h56m-56 5h56m-56 5h56m-56 5h56m-56 5h56m-56 5h56m-56 5h56m-56 5h56m-56 5h56m-56 5h56m-56 5h56m-56 5h56m-56 5h56" stroke="#8999a4" opacity=".35"/><rect class="compact-grain" data-silo-fill="${n}" x="29" y="108" width="32" height="0" rx="3" fill="#efa829" stroke="#c78a24"/></g><path d="M16 108v45m58-45v45m-58-3 58-38m-58 0 58 38M10 154h70" fill="none" stroke="#6a7c87" stroke-width="3"/><rect x="28" y="37" width="34" height="70" rx="4" fill="none" stroke="#718c9b" stroke-width="2"/></svg>`;
  // An Android feed subpage within Configuration preserves every existing route.
  const feedPanel=$('feedInventoryPanel'),back=document.createElement('button');back.type='button';back.id='compactFeedBack';back.className='compact-feed-back';back.innerHTML=icons.back+'<span>'+t('Feed')+'</span>';configuration.prepend(back);
  const openFeed=()=>{q('[data-nav="configuration"]').click();configuration.dataset.compactFeed='true';q('[data-nav="overview"]').classList.add('active');q('[data-nav="configuration"]').classList.remove('active');back.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});};
  back.onclick=()=>q('[data-nav="overview"]').click();feed.onclick=openFeed;
  document.addEventListener('click',event=>{if(event.target.closest('[data-nav]')){delete configuration.dataset.compactFeed;navigationLabels();}},true);
  const stockVisual=document.createElement('div');stockVisual.className='compact-stock-visual';stockVisual.innerHTML=[1,2].map(n=>`<div>${siloVisual(n)}<b>S${n}</b><strong id="compactSiloKg${n}">— t</strong></div>`).join('');feedPanel.querySelector('header').after(stockVisual);
  // One delivery form forwards to the existing idempotent, role-checked write handler.
  const delivery=document.createElement('form');delivery.id='compactDelivery';delivery.className='compact-delivery';delivery.innerHTML=`<div class="compact-delivery-heading"><h3>${icons.feed}<span>${t('Delivery')}</span></h3><details><summary aria-label="${t('More stock actions')}">•••</summary><div id="compactStockActions"></div></details></div><fieldset><legend class="compact-sr">Silo</legend>${[1,2].map(n=>`<label><input type="radio" name="compactSilo" value="${n}" ${n===1?'checked':''}><span>S${n}</span></label>`).join('')}</fieldset><div class="compact-delivery-entry"><label><span class="compact-sr">${t('Delivery')} (t)</span><input id="compactTonnes" type="number" min="0.001" max="12.5" step="0.001" required inputmode="decimal" placeholder="2,5"><span>t</span></label><button id="compactFeedAdd" type="submit" class="primary">${t('Add')}</button></div>`;
  feedPanel.querySelector('.feed-silo-pair').after(delivery);
  [1,2].forEach(n=>{const empty=feedPanel.querySelector(`[data-feed-silo="${n}"]`);$('compactStockActions').append(empty);});
  delivery.addEventListener('submit',event=>{event.preventDefault();const n=delivery.elements.compactSilo.value,original=feedPanel.querySelector(`[data-feed-delivery="${n}"]`);if(original.disabled||!delivery.reportValidity())return;$('feedDelivery'+n).value=$('compactTonnes').value;original.click();});
  const advanced=document.createElement('details');advanced.className='compact-stock-details';advanced.innerHTML='<summary>'+t('Stock details')+'</summary>';feedPanel.append(advanced);advanced.append(feedPanel.querySelector('.feed-silo-pair'),$('feedStockNote'));
  const sourceButton=feedPanel.querySelector('[data-feed-delivery="1"]');
  function deliveryAccess(){const disabled=sourceButton.disabled;delivery.querySelectorAll('input,button').forEach(el=>el.disabled=disabled);}
  new MutationObserver(deliveryAccess).observe(sourceButton,{attributes:true,attributeFilter:['disabled']});deliveryAccess();
  function labels(){
   navigationLabels();fans.querySelector('h3').innerHTML=icons.fan+t('Ventilation');water.querySelector('h3').innerHTML=icons.water+t('Water');$('feedChainTitle').innerHTML=icons.feed+t('Feed chains');
   document.querySelectorAll('.fan-card strong').forEach((n,i)=>n.textContent='V'+(i+1));
   ['I2','I3','I4','C4'].forEach((key,i)=>$('asset-'+key).querySelector('.equipment-name').textContent='C'+(i+1));
   [1,2].forEach(n=>$('asset-I'+(n+4)).querySelector('.equipment-name').textContent='S'+n);
   [0,1].forEach(i=>$(i?'coolingPadRight':'coolingPad').querySelector('.cooling-copy strong').textContent=I18n.locale().startsWith('fr')?(i?'D':'G'):(i?'R':'L'));
   chains.querySelectorAll('.feed-chain-row h4').forEach((n,i)=>n.textContent='R'+(i+1));
   caption.textContent=I18n.locale().startsWith('fr')?'● Marche   ▤ Arrêt   ? Sans données':'● Running   ▤ Off   ? No data';
   back.querySelector('span').textContent=t('Feed');delivery.querySelector('h3 span').textContent=t('Delivery');$('compactFeedAdd').textContent=t('Add');
   feed.querySelector('h3').textContent=t('Feed');[1,2].forEach(n=>feedPanel.querySelector(`[data-feed-silo="${n}"]`).textContent='S'+n+' · '+t('Declare empty'));
   flock.querySelector(':scope > span').textContent=I18n.locale().startsWith('fr')?'Effectif':'Flock';eggs.querySelector(':scope > span').textContent=t('Eggs');rate.querySelector(':scope > span').textContent=I18n.locale().startsWith('fr')?'Ponte':'Laying rate';
  }
  function render(){
   const snapshot=window.ElMajdLive3D.snapshot();
   const connection=q('[data-nav="connection"]');connection.dataset.online=String(state.cloud);connection.title=q('.connection').textContent.trim();connection.setAttribute('aria-label',t('Connection')+' · '+connection.title);
   const percent=Number($('latestProductionRate').textContent.match(/\d+(?:[.,]\d+)?/)?.[0]?.replace(',','.'));rate.style.setProperty('--compact-rate',Number.isFinite(percent)?Math.min(100,Math.max(0,percent))+'%':'0%');
   tiles.forEach((tile,i)=>{const description=t(tile.querySelector('.feed-chain-state').textContent);tile.setAttribute('aria-label','R'+(Math.floor(i/4)+1)+' · E'+(i%4+1)+' · '+description);tile.title=tile.getAttribute('aria-label');});
   document.querySelectorAll('.fan-card').forEach((button,i)=>button.setAttribute('aria-label','V'+(i+1)+' · '+t(({running:'Running confirmed',stopped:'Stopped'})[snapshot.statuses['fan-'+i]]||'No recent data')+' · '+t('Last 12 hours')));
   ['I2','I3','I4','C4'].forEach((key,i)=>{const button=$('asset-'+key),value=snapshot.statuses['cistern-'+i],description=t(value==='running'?'Full':value==='stopped'?'Empty':'No recent data');button.querySelector('.equipment-state').textContent=value==='unavailable'?'?':description;button.setAttribute('aria-label','C'+(i+1)+' · '+description+' · '+t('Last 12 hours'));});
   [0,1].forEach(i=>{const button=$(i?'coolingPadRight':'coolingPad'),value=snapshot.statuses['pad-'+i];$(i?'coolingPadStateRight':'coolingPadState').textContent=t(value==='running'?'Active':value==='stopped'?'Stopped':'Unknown');button.title=t(value==='running'?'Cooling active':value==='stopped'?'Stopped':'No recent data');});
   const inventory=snapshot.feedInventory;
   [1,2].forEach(n=>{const kg=inventory?.silos_kg?.[n-1],known=typeof kg==='number'&&Number.isFinite(kg),capacity=inventory?.capacity_per_silo_kg,ratio=known&&capacity>0?Math.min(1,Math.max(0,kg/capacity)):0;
    $('compactSiloKg'+n).textContent=known?(kg/1000).toLocaleString(I18n.locale(),{maximumFractionDigits:1})+' t':'— t';
    const fill=q(`[data-silo-fill="${n}"]`);fill.setAttribute('height',String(70*ratio));fill.setAttribute('y',String(107-70*ratio));
    const button=$('asset-I'+(n+4));button.style.setProperty('--compact-silo-fill',(ratio*100)+'%');button.dataset.stockKnown=String(known);button.title=$('compactSiloKg'+n).textContent+' · '+t('Estimated');if(known)button.querySelector('.equipment-state').textContent=$('compactSiloKg'+n).textContent;
   });
   // Keep full explanations available to accessibility tools and in Communication/details.
   const estimated=snapshot.telemetry?.temperature_source==='fan_estimate';temp.dataset.estimated=String(estimated);temp.title=$('temperatureStatus').textContent;
   deliveryAccess();
  }
  const previous=window.elMajdNativeEvent;window.elMajdNativeEvent=(type,data)=>{previous(type,data);if(type==='phase5_saved'&&data==='feed_delivery')$('compactTonnes').value='';if(type==='phase5_data'||type==='cloud_connection'||type==='phase5_saved'||type==='phase5_error')render();};
  window.addEventListener('elmajd-live3d',render);window.addEventListener('elmajd-flow-records',render);window.addEventListener('elmajd-language',()=>{labels();powerState();render();});
  new MutationObserver(()=>{if(e.app.classList.contains('hidden')){$('compactTonnes').value='';delivery.reset();delete configuration.dataset.compactFeed;render();}}).observe(e.app,{attributes:true,attributeFilter:['class']});
  labels();render();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
