/* Native-app refinements: combined feed receipts, live link indicator and a focused 3D view. */
(() => {
 function start(){
  const $=id=>document.getElementById(id),q=s=>document.querySelector(s),t=k=>I18n.text(k),api=window.ElMajdLive3D;
  const n=(value,d=2)=>typeof value==='number'&&Number.isFinite(value)?value.toLocaleString(I18n.locale(),{maximumFractionDigits:d}):'—';
  const icon=path=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const wifi=icon('<path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0m-9 4a5 5 0 0 1 6 0"/><circle cx="12" cy="20" r="1"/><path class="live-link-slash" d="m3 3 18 18"/>');
  I18n.add({'Cloud connected · live OPTA data':'Cloud connecté · données OPTA en direct','Cloud connected · waiting for fresh OPTA data':'Cloud connecté · en attente de données OPTA récentes','Cloud disconnected':'Cloud hors ligne','Live':'En direct','Waiting':'En attente','Front':'Avant','Top':'Dessus','Free':'Libre','Technical details':'Détails techniques','All equipment':'Tous les équipements','Legend':'Légende','Available capacity':'Capacité disponible','S1 first, then S2':'S1 d’abord, puis S2','Delivery exceeds available combined silo capacity':'La livraison dépasse la capacité disponible des deux silos.','Estimated allocation':'Répartition estimée','Cloud sign-in is required.':'La connexion au cloud est requise.'});
  document.documentElement.dataset.liveWorkspace='clean';
  const link=document.createElement('button');link.type='button';link.id='headerConnection';link.className='header-live-link';link.innerHTML=wifi+'<i aria-hidden="true"></i>';link.onclick=()=>q('[data-nav="connection"]').click();q('.flow-header-actions').insertBefore(link,q('[data-nav="configuration"]'));
  const source=$('powerSourceCard');
  function compactSource(){const state=source.dataset.powerState,text=state==='generator'?(I18n.locale().startsWith('fr')?'Groupe':'Gen.'):state==='steg'?'STEG':state==='conflict'?'!':state==='none'?'—':'?';$('compactPower').querySelector('span').textContent=text;}
  new MutationObserver(compactSource).observe(source,{attributes:true,attributeFilter:['data-power-state'],childList:true,subtree:true,characterData:true});
  // The current APK offers one delivery input. Individual RPCs remain for older clients.
  [1,2].forEach(silo=>{$('feedDelivery'+silo).closest('.field').hidden=true;q(`[data-feed-delivery="${silo}"]`).hidden=true;});
  const tonnes=$('compactTonnes');
  function deliveryPreview(){
   const inv=api.snapshot().feedInventory,cap=typeof inv?.capacity_per_silo_kg==='number'?inv.capacity_per_silo_kg:15000;
   tonnes.max=String(2*cap/1000);tonnes.setCustomValidity('');$('combinedDeliveryRule').textContent=t('S1 first, then S2')+' · 2 × '+n(cap/1000)+' t';
   if(!inv){$('combinedDeliveryPreview').textContent=state.cloud?t('Waiting'):t('Cloud sign-in is required.');return;}
   const s1=typeof inv.silos_kg?.[0]==='number'?inv.silos_kg[0]:0,s2=typeof inv.silos_kg?.[1]==='number'?inv.silos_kg[1]:0,available=Math.max(0,2*cap-s1-s2),qty=tonnes.value?Number(tonnes.value)*1000:null;
   if(qty===null||!Number.isFinite(qty)||qty<=0){$('combinedDeliveryPreview').textContent=t('Available capacity')+' · '+n(available/1000)+' t';return;}
   if(qty>available){tonnes.setCustomValidity(t('Delivery exceeds available combined silo capacity'));$('combinedDeliveryPreview').textContent=t('Delivery exceeds available combined silo capacity');return;}
   const add1=Math.min(qty,Math.max(0,cap-s1)),add2=qty-add1;$('combinedDeliveryPreview').textContent=t('Estimated allocation')+' · S1 + '+n(add1/1000)+' t · S2 + '+n(add2/1000)+' t';
  }
  // Run after the generic language handler clears old validation messages.
  document.addEventListener('input',event=>{if(event.target===tonnes)deliveryPreview();});
  $('compactDelivery').addEventListener('submit',event=>{deliveryPreview();if(!tonnes.checkValidity()){event.preventDefault();event.stopImmediatePropagation();tonnes.reportValidity();}},true);
  // Keep the model and selected-equipment chart primary; fold away repeated technical text.
  const screen=q('[data-screen="live3d"]'),scene=screen.querySelector('.wl-scene'),detail=$('live3dDetail'),heading=screen.querySelector('.live3d-heading');
  const liveBadge=document.createElement('span');liveBadge.id='live3dLinkBadge';liveBadge.className='live3d-link-badge';heading.append(liveBadge);
  const technical=document.createElement('details');technical.id='live3dTechnical';technical.innerHTML='<summary>'+t('Technical details')+'</summary>';detail.append(technical);
  ['live3dSelectedSource','wlSelectedNote'].forEach(id=>technical.append($(id)));technical.append(detail.querySelector('.wl-readings'));
  const matrices=document.createElement('details');matrices.id='live3dChains';matrices.innerHTML='<summary><span></span><b id="live3dChainBadge">— / 16</b></summary>';detail.after(matrices);matrices.append(scene.querySelector('.wl-matrix'));
  const legend=document.createElement('details');legend.id='live3dLegend';legend.innerHTML='<summary>'+t('Legend')+'</summary>';technical.append(legend);legend.append(detail.querySelector('.wl-legend'));
  const previousHeading=scene.querySelector('.wl-toolbar');previousHeading.setAttribute('aria-label',t('Camera view'));
  // Start with a clear illustration. The label button remains available to restore labels.
  if(scene.querySelector('[data-wl-labels]').getAttribute('aria-pressed')==='true')scene.querySelector('[data-wl-labels]').click();
  const metadata=screen.querySelector('.live3d-data');if(metadata){const details=document.createElement('details');details.id='live3dStreamDetails';details.innerHTML='<summary>'+t('Connection')+'</summary>';technical.append(details);details.append(metadata);}
  screen.querySelectorAll(':scope > .live3d-note').forEach(note=>technical.append(note));
  function tidyScene(){const model=$('wlBuilding'),drawing=model.querySelector('.wl-architecture');if(!drawing)return;drawing.setAttribute('viewBox','0 45 1190 930');drawing.setAttribute('preserveAspectRatio','none');model.querySelector('[data-wl-select="egg-depot"]>g')?.setAttribute('transform','translate(915 660) scale(1.3)');[0,1].forEach(n=>model.querySelector(`[data-wl-select="silo-${n}"]>g`)?.setAttribute('transform',`translate(${976+n*125} 400) scale(1.12)`));[[2,430,147],[3,500,147],[4,430,224],[5,500,224]].forEach(([n,x,y])=>model.querySelector(`[data-wl-select="fan-${n}"]>g`)?.setAttribute('transform',`translate(${x} ${y})`));}
  new MutationObserver(tidyScene).observe($('wlBuilding'),{childList:true});tidyScene();
  function labels(){
   heading.querySelector('h2').textContent='Vue 3D';heading.querySelector('p').hidden=true;
   screen.querySelector('.wl-temperature>span').textContent=t('Temperature');
   const names={front:'Front',top:'Top',free:'Free'};screen.querySelectorAll('[data-wl-view]').forEach(button=>{button.textContent=t(names[button.dataset.wlView]);button.title=t(names[button.dataset.wlView]);});
   const reset=screen.querySelector('[data-wl-reset]');reset.innerHTML=icon('<path d="M3 11a9 9 0 1 1 2 7M3 3v8h8"/>');reset.setAttribute('aria-label',t('Reset view'));reset.title=t('Reset view');
   const showLabels=screen.querySelector('[data-wl-labels]'),label=t(showLabels.getAttribute('aria-pressed')==='true'?'Hide labels':'Show labels');showLabels.innerHTML=icon('<path d="M3 4h7m4 0h7M6 4v16m12-16v16M3 20h7m4 0h7"/>');showLabels.setAttribute('aria-label',label);showLabels.title=label;
   technical.querySelector(':scope > summary').textContent=t('Technical details');legend.querySelector('summary').textContent=t('Legend');matrices.querySelector('summary span').textContent=t('Feed chains');screen.querySelector('.wl-equipment-lists>summary').textContent=t('All equipment');
  }
  scene.querySelector('[data-wl-labels]').addEventListener('click',labels);
  // After a selection on a small screen, bring its state and 12-hour chart into view.
  function selected(event){if(!event.target.closest('[data-wl-select]')||!screen.classList.contains('active')||innerWidth>700)return;if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;requestAnimationFrame(()=>detail.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));}
  scene.addEventListener('click',selected);scene.addEventListener('keydown',selected);matrices.addEventListener('click',selected);matrices.addEventListener('keydown',selected);
  function render(){
   const snap=api.snapshot(),connected=state.cloud&&!e.app.classList.contains('hidden'),fresh=!!snap.telemetry,status=connected?(fresh?'online':'waiting'):'offline',description=t(status==='online'?'Cloud connected · live OPTA data':status==='waiting'?'Cloud connected · waiting for fresh OPTA data':'Cloud disconnected');
   link.dataset.status=status;link.title=description;link.setAttribute('aria-label',description);liveBadge.dataset.status=status;liveBadge.textContent=t(status==='online'?'Live':status==='waiting'?'Waiting':'Offline');liveBadge.title=description;
   $('live3dChainBadge').textContent=Object.entries(snap.statuses).filter(([id,value])=>id.startsWith('feed-')&&value==='running').length+' / 16';
   const knownFeeds=Object.entries(snap.statuses).some(([id,value])=>id.startsWith('feed-')&&value!=='unavailable');if(!knownFeeds)$('live3dChainBadge').textContent='— / 16';
   screen.querySelector('.wl-matrix h3').textContent=t('Feed chains');compactSource();deliveryPreview();
  }
  const previous=window.elMajdNativeEvent;window.elMajdNativeEvent=(type,data)=>{previous(type,data);if(['telemetry','device_status','cloud_connection','cloud_error','phase5_data','phase5_error','phase5_saved'].includes(type)){if(type==='phase5_error'&&data.includes('Delivery exceeds available combined silo capacity'))$('feedStockMessage').textContent=t('Delivery exceeds available combined silo capacity');render();}};
  addEventListener('elmajd-live3d',render);addEventListener('elmajd-language',()=>{labels();render();});new MutationObserver(render).observe(e.app,{attributes:true,attributeFilter:['class']});
  labels();render();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
