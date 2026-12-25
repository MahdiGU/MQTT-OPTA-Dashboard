/* Feed stock is saved and charged daily in Supabase, never in phone storage. */
(() => {
 I18n.add({'power to steg':'Passage du groupe électrogène à la STEG','power to generator':'Passage de la STEG au groupe électrogène'});
 const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const icon='<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m5 10 8-6 8 6v18l-8 6-8-6Zm18 3 7-5 7 5v15l-7 5-7-5M5 12h16M5 27h16M23 15h14M23 27h14M8 31v7m10-7v7m7-7v7m9-7v7"/></svg>';
 const link=document.createElement('link');link.rel='stylesheet';link.href='feed-inventory.css';document.head.append(link);
 let data=null,role='viewer',house='',pending=null,lastShared=null;const requests=new Map();
 const number=(n,d=1)=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString(I18n.locale(),{maximumFractionDigits:d}):'—';
 const numeric=v=>v===null||v===undefined?null:Number.isFinite(Number(v))?Number(v):null;
 const summary=prefix=>`<div class="feed-stock-summary"><div><span>Stock estimé</span><strong id="${prefix}Total">— t</strong><small>Deux silos</small></div><div><span>Consommation</span><strong id="${prefix}Daily">— kg/j</strong><small>120 g / poule / jour</small></div><div><span>Autonomie</span><strong id="${prefix}Days">— j</strong><small>Au rythme actuel</small></div></div>`;
 const panel=document.createElement('section');panel.className='panel feed-inventory';panel.id='feedInventoryPanel';
 panel.innerHTML=`<header>${icon}<div><h3>Réserve d’aliment</h3><p>Stock partagé · estimation quotidienne</p></div></header>${summary('feed')}
 <div class="feed-silo-pair">${[1,2].map(n=>`<article class="feed-silo-card"><div class="feed-silo-meter" aria-hidden="true"><i id="feedFill${n}"></i></div><div><h4>Silo ${n}</h4><strong id="feedKg${n}">— t</strong><small id="feedPercent${n}">Référence à définir</small></div><div class="feed-silo-actions"><label class="field"><span>Livraison (tonnes)</span><input id="feedDelivery${n}" type="number" min="0.001" max="15" step="0.001" inputmode="decimal" placeholder="Ex. 5" aria-label="Tonnes livrées au silo ${n}"></label><button type="button" data-feed-delivery="${n}">Ajouter la livraison</button><button type="button" data-feed-silo="${n}" data-feed-full="false">Déclarer vide</button></div></article>`).join('')}</div>
 <div hidden id="feedCombinedControls"><input id="feedCombinedDelivery" type="number" min="0.001" max="30" step="0.001"><button type="button" data-feed-combined>Enregistrer la livraison combinée</button></div>
 <p class="feed-stock-note" id="feedStockNote"></p><p class="feed-stock-message" id="feedStockMessage" role="status"></p><details><summary>Consommation enregistrée</summary><div class="feed-usage-scroll" id="feedUsage"></div></details>`;
 $('monitoringPanel').after(panel);
 const overview=document.createElement('button');overview.type='button';overview.id='feedOverview';overview.className='feed-inventory feed-overview-link';overview.innerHTML=`<header>${icon}<div><h3>Aliment disponible</h3><p>Voir les silos et la consommation</p></div></header>${summary('feedOverview')}`;
 document.querySelector('[data-screen="overview"] .kpis').after(overview);overview.onclick=()=>{document.querySelector('[data-nav="configuration"]').click();panel.scrollIntoView({behavior:'smooth',block:'start'});};
 [1,2].forEach(n=>$('manualSilo'+n).closest('label').hidden=true);
 $('monitoringPanel').querySelector('h3').textContent='Estimation de température';
 const threshold=$('thresholdForm').closest('.panel');threshold.hidden=true;$('thresholdSave').disabled=true;
 document.querySelector('[data-screen="alarms"] .p5-section-note').textContent='Seuls les changements confirmés STEG ↔ groupe électrogène génèrent une notification. Les anciennes alertes restent dans l’historique.';
 function render(){
  for(const prefix of ['feed','feedOverview']){$(prefix+'Total').textContent=number(numeric(data?.total_kg)===null?null:Number(data.total_kg)/1000)+' t';$(prefix+'Daily').textContent=number(numeric(data?.daily_demand_kg))+' kg/j';$(prefix+'Days').textContent=number(numeric(data?.days_remaining))+' j';}
  const capacity=numeric(data?.capacity_per_silo_kg);
  [1,2].forEach(n=>$('feedDelivery'+n).max=String((capacity??15000)/1000));$('feedCombinedDelivery').max=String((capacity??15000)*2/1000);
  [1,2].forEach(n=>{const kg=numeric(data?.silos_kg?.[n-1]),pct=kg!==null&&capacity>0?Math.min(100,kg/capacity*100):null;$('feedKg'+n).textContent=number(kg===null?null:kg/1000)+' t';$('feedPercent'+n).textContent=pct===null?'Référence à définir':number(pct,0)+' % · estimé';$('feedFill'+n).style.height=(pct??0)+'%';});
  $('feedStockNote').textContent=(!state.cloud?'Hors ligne · dernières données synchronisées. ':'')+(data?.configured?`Calcul arrêté au ${data.accounted_through||'—'} (GMT+1). Capacité ${number(capacity===null?null:capacity/1000)} t par silo. ${number(numeric(data.flock),0)} poules. Aucun niveau n’est mesuré. Décompte à 00h02 GMT+1, sans prorata intrajournalier.`:'La première livraison initialise les stocks manquants à zéro, puis remplit S1 avant S2. Les stocks restent des estimations.');
  const rows=Array.isArray(data?.recent_usage)?data.recent_usage:[];
  $('feedUsage').innerHTML=rows.length?'<table><thead><tr><th>Jour</th><th>Effectif</th><th>Consommé</th><th>Stock restant</th></tr></thead><tbody>'+rows.map(r=>`<tr><td>${esc(r.usage_date)}</td><td>${number(numeric(r.flock_count),0)}</td><td>${number(numeric(r.consumed_kg))} kg</td><td>${number((Number(r.silo1_after_kg)+Number(r.silo2_after_kg))/1000)} t</td></tr>`).join('')+'</tbody></table>':'<p>Le premier décompte apparaît après la clôture d’une journée.</p>';
  panel.querySelectorAll('button').forEach(b=>b.disabled=!!pending||!state.cloud||!['owner','admin','manager'].includes(role));
  panel.querySelectorAll('input').forEach(input=>input.disabled=!!pending||!state.cloud||!['owner','admin','manager'].includes(role));
  $('thresholdSave').disabled=true;e.alert.classList.remove('show');
 }
 panel.onclick=event=>{const button=event.target.closest('[data-feed-silo],[data-feed-delivery],[data-feed-combined]');if(!button||button.disabled)return;
  const combined=button.hasAttribute('data-feed-combined'),delivery=combined||button.hasAttribute('data-feed-delivery'),silo=combined?null:Number(delivery?button.dataset.feedDelivery:button.dataset.feedSilo);let kg;
  if(delivery){const input=$(combined?'feedCombinedDelivery':'feedDelivery'+silo),tonnes=Number(input.value);if(!input.value||!input.checkValidity()||!Number.isFinite(tonnes)||tonnes<=0){$('feedStockMessage').textContent='Saisissez une livraison valide en tonnes (maximum '+input.max+' t).';return;}kg=Math.round(tonnes*1000);}
  else if(!confirm('Silo '+silo+' : enregistrer un stock nul ?'))return;
  const key=(combined?'combined':silo)+':'+(delivery?'delivery:'+kg:'empty');if(!requests.has(key))requests.set(key,crypto.randomUUID());pending=key;render();
  window.ElMajdNative.phase5Action(combined?'feed_delivery_combined':delivery?'feed_delivery':'feed_reference',JSON.stringify({house_id:house,...(combined?{}:{silo}),delivered_kg:kg,full:false,request_id:requests.get(key)}));
 };
 const previous=window.elMajdNativeEvent;window.elMajdNativeEvent=(type,text)=>{previous(type,text);
  if(type==='phase5_data'){try{const shared=JSON.parse(text);lastShared=shared;role=shared.role;house=shared.house_id;data=shared.feed_inventory??null;}catch{data=null;}}
  if(type==='phase5_saved'&&['feed_reference','feed_delivery','feed_delivery_combined'].includes(text)){requests.delete(pending);if(text==='feed_delivery_combined')$('feedCombinedDelivery').value='';if(text==='feed_delivery'){const silo=pending?.split(':')[0];if(silo)$('feedDelivery'+silo).value='';}pending=null;$('feedStockMessage').textContent=text==='feed_reference'?'Référence de stock enregistrée dans le cloud.':'Livraison enregistrée dans le cloud.';}
  if(type==='phase5_error'&&pending){pending=null;$('feedStockMessage').textContent=text;}
  if(type==='cloud_connection'&&!state.cloud)pending=null;
  if(['phase5_data','phase5_saved','phase5_error','cloud_connection','cloud_error','telemetry'].includes(type))render();
 };
 new MutationObserver(()=>{if(e.app.classList.contains('hidden')){data=null;lastShared=null;requests.clear();pending=null;render();}}).observe(e.app,{attributes:true,attributeFilter:['class']});
 addEventListener('elmajd-language',render);render();
})();
