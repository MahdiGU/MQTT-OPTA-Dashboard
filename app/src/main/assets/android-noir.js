/* Noir & Orange presentation. Original native forms, permissions and transport stay authoritative. */
(() => {
 function start(){
  if(document.documentElement.dataset.platform!=='android')return;
  const $=id=>document.getElementById(id),q=s=>document.querySelector(s),t=k=>I18n.text(k),root=document.documentElement,cfg=q('[data-screen="configuration"]'),header=q('.appbar');
  const icon=paths=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
  const icons={flock:icon('<path d="m5 18-2 3m13-3 2 3M6 8c-4-1-5 5-2 8 3 4 12 4 15-1l1-4 3-2-4-2V4l-2 1-1-2-2 2c-2 0-3 2-3 5L6 8Z"/>'),ventilation:icon('<path d="M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Zm3-6v10"/>'),feed:icon('<path d="M2 5h13v12H2ZM15 9h4l3 4v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>'),cartons:icon('<path d="M3 9h18v11H3ZM3 14h18M7 9V5m5 4V4m5 5V5M7 14v6m5-6v6m5-6v6"/>'),language:icon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 4-5 14 0 18m0-18c5 4 5 14 0 18"/>'),password:icon('<path d="M5 10h14v11H5Zm3 0V6a4 4 0 0 1 8 0v4m-4 5v2"/>'),connection:icon('<path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0m-9 4a5 5 0 0 1 6 0m-3 4h.01"/>'),stock:icon('<path d="m3 6 9-4 9 4v13l-9 4-9-4Zm0 0 9 4 9-4M12 10v13M8 4l9 4"/>'),mortality:icon('<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>'),right:icon('<path d="m9 5 7 7-7 7"/>')};
  I18n.add({'Language':'Langue','Sign out':'Se déconnecter','Entry':'Saisie','Home':'Accueil','Status':'État','Cartons':'Alvéoles','Farm settings':'Réglages','Flock and age':'Effectif et âge','Feed and deliveries':'Aliment et livraisons','Application':'Application','Farm':'Élevage','Connected account':'Compte connecté','Administrator':'Administrateur','Manager':'Gestionnaire','Read only':'Lecture seule','Closing stock':'Stock final','Eggs in the depot':'Œufs au dépôt','Sales and transfers':'Ventes et transferts','Birds lost':'Poules perdues','Understand the calculation':'Comprendre le calcul','Previous stock':'Stock précédent','Close settings':'Fermer les réglages','Back to settings':'Retour aux réglages','Save the day':'Enregistrer la journée','Choose a category':'Choisir une rubrique','Account':'Compte','History':'Historique','Current flock':'Effectif','Laying':'Ponte'});
  root.dataset.noir='true';q('meta[name="theme-color"]').content='#18191d';q('.identity img').src='elmajd-mobile-logo-white.svg';
  const title=document.createElement('h2');title.id='noirHeaderTitle';header.insertBefore(title,q('.identity'));
  const meta=document.createElement('div');meta.id='noirHeaderMeta';meta.innerHTML='<time id="noirToday"></time><span id="noirLiveBadge"></span>';header.append(meta);
  const pages={flock:'Flock and age',ventilation:'Ventilation',feed:'Feed and deliveries',cartons:'Cartons',language:'Language',password:'Password',connection:'Communication'};
  const menu=document.createElement('section');menu.id='noirSettingsMenu';
  menu.innerHTML='<div class="noir-account"><span id="noirAvatar">EA</span><div><strong id="noirAccountName"></strong><small>ElMAJD Automation</small></div><span id="noirRole"></span><button type="button" id="noirCloseSettings">×</button></div>'+[['Farm',['flock','ventilation','feed','cartons']],['Application',['language','password','connection']]].map(([label,keys])=>'<h3 data-noir-group="'+label+'"></h3><div class="noir-settings-group">'+keys.map(key=>'<button type="button" data-noir-setting="'+key+'"><span class="noir-setting-icon noir-kind-'+key+'">'+icons[key]+'</span><span><strong></strong><small id="noirHint-'+key+'"></small></span><span class="noir-chevron">'+icons.right+'</span></button>').join('')+'</div>').join('')+'<div class="noir-settings-footer"><button type="button" id="noirSignOut"></button><small>ElMAJD · 1.27.0</small></div><div id="noirSharedStatus"></div>';
  cfg.prepend(menu);cfg.dataset.noirPage='menu';
  const assign=(node,page)=>{if(node)node.dataset.noirPage=page;};
  assign(e.configForm,'flock');assign(q('.config-info')?.closest('.panel'),'flock');assign(cfg.querySelector('.web-age-reference'),'flock');
  assign($('monitoringPanel'),'ventilation');assign($('feedInventoryPanel'),'feed');assign($('packagingPanel'),'cartons');assign($('accountPanel'),'password');assign(cfg.querySelector('[data-language]')?.closest('.panel'),'language');
  $('noirSharedStatus').append($('phase5Refresh').closest('.panel'));cfg.append($('noirSharedStatus'));
  let role='viewer',feedFromMenu=false;
  function setPage(page){
   if(page==='connection'){q('[data-nav="connection"]').click();return;}
   cfg.dataset.noirPage=page;
   if(page==='feed')cfg.dataset.compactFeed='true';else delete cfg.dataset.compactFeed;
   route();scrollTo({top:0,behavior:'instant'});
  }
  function open(page){if(!cfg.classList.contains('active'))q('[data-nav="configuration"]').click();feedFromMenu=true;setPage(page);}
  menu.addEventListener('click',event=>{const button=event.target.closest('[data-noir-setting]');if(button)open(button.dataset.noirSetting);});
  $('noirCloseSettings').onclick=()=>q('[data-nav="overview"]').click();
  $('noirSignOut').onclick=()=>$('logoutButton').click();
  const settings=q('[data-nav="configuration"]'),oldSettings=settings.onclick;
  settings.onclick=event=>{oldSettings.call(settings,event);feedFromMenu=true;setPage('menu');};
  $('webConfigureFlock').onclick=()=>open('flock');$('overviewCartons').onclick=()=>open('cartons');
  const oldFeed=$('feedOverview').onclick;$('feedOverview').onclick=event=>{oldFeed.call($('feedOverview'),event);feedFromMenu=false;setPage('feed');};
  $('compactFeedBack').onclick=()=>feedFromMenu?setPage('menu'):q('[data-nav="overview"]').click();
  $('mockupHeaderBack').onclick=()=>cfg.dataset.noirPage==='feed'?$('compactFeedBack').click():setPage('menu');
  const navNames={overview:'Home',status:'Status',live3d:'3D',production:'Entry',alarms:'History'};
  function labels(){
   document.querySelectorAll('.app>.nav [data-nav]').forEach(button=>{const name=navNames[button.dataset.nav];if(!name)return;if(button.dataset.nav==='production')button.querySelector('.nav-icon').innerHTML=icon('<path d="m4 17 12-12 4 4L8 21H3Zm10-10 4 4"/>');for(const node of [...button.childNodes])if(node.nodeType===Node.TEXT_NODE)node.remove();let label=button.querySelector('.noir-nav-label');if(!label){label=document.createElement('span');label.className='noir-nav-label';button.append(label);}label.textContent=t(name);button.setAttribute('aria-label',t(name));});
   menu.querySelectorAll('[data-noir-setting]').forEach(button=>button.querySelector('strong').textContent=t(pages[button.dataset.noirSetting]));
   menu.querySelectorAll('[data-noir-group]').forEach(node=>node.textContent=t(node.dataset.noirGroup));
   $('noirCloseSettings').title=t('Close settings');$('noirCloseSettings').setAttribute('aria-label',t('Close settings'));$('noirSignOut').textContent=t('Sign out');
   q('.flow-metric-flock>span:not(.mockup-age-chip)').textContent=t('Current flock');q('.flow-metric-production>span:not(.mockup-date-chip)').textContent=t('Stock');q('.flow-metric-rate>span').textContent=t('Laying');
   const short=[['eggStock','Closing stock','Eggs in the depot','stock'],['eggSortie','Dispatches','Sales and transfers','feed'],['mortality','Mortality','Birds lost','mortality']];
   short.forEach(([id,name,help,kind])=>{const field=$(id).closest('.field');field.querySelector(':scope > span:not(.noir-quantity-icon)').textContent=t(name);field.querySelector('small').textContent=t(help);if(!field.querySelector('.noir-quantity-icon')){const symbol=document.createElement('span');symbol.className='noir-quantity-icon noir-kind-'+kind;symbol.innerHTML=icons[kind];symbol.setAttribute('aria-hidden','true');field.prepend(symbol);}});
   $('noirCalculationDetails').querySelector('summary').textContent=t('Understand the calculation');
  }
  // Preserve the server-validated calculation and its full explanation behind a disclosure.
  const calc=q('.web-calculation'),details=document.createElement('details');details.id='noirCalculationDetails';details.innerHTML='<summary></summary>';calc.append(details);details.append(calc.querySelector('.web-production-equation'),calc.querySelector('.web-calculation-note'));
  const previous=document.createElement('p');previous.id='noirPreviousStock';calc.after(previous);
  let queued=false;
  const amount=(v,d=0)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString(I18n.locale(),{maximumFractionDigits:d}):'—';
  function render(){
   const signedIn=!e.app.classList.contains('hidden'),snap=ElMajdLive3D.snapshot(),inv=snap.feedInventory,email=signedIn?e.email.value:'',person=email?email.split('@')[0].replace(/[._-]+/g,' '):t('Connected account');
   $('noirAccountName').textContent=person;$('noirAvatar').textContent=email?person.split(' ').slice(0,2).map(p=>p[0]?.toUpperCase()||'').join(''):'EA';$('noirRole').textContent=t(role==='owner'||role==='admin'?'Administrator':role==='manager'?'Manager':'Read only');
   $('noirHint-flock').textContent=amount(signedIn?state.flock:null)+' · '+t('Age week')+' '+(FlockAge.at()?.week??'—');
   $('noirHint-ventilation').textContent=(I18n.locale().startsWith('fr')?'Seuil initial : ':'First stage: ')+($('fanFirstThreshold').value||'—')+' °C';
   $('noirHint-feed').textContent='S1 + S2 · '+amount(inv?.total_kg==null?null:inv.total_kg/1000,1)+' t';$('noirHint-cartons').textContent=$('overviewCartonCount').textContent+' · '+t('Available');
   $('noirHint-language').textContent=I18n.locale().startsWith('fr')?'Français':'English';$('noirHint-password').textContent=t('My account');
   const status=$('headerConnection').dataset.status;$('noirLiveBadge').dataset.status=status;$('noirLiveBadge').textContent=t(status==='online'?'Live':status==='waiting'?'Waiting':'Offline');$('noirHint-connection').textContent=$('headerConnection').title;
   $('noirToday').textContent=new Date(Date.now()+3600000).toLocaleDateString(I18n.locale(),{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
   const stock=$('webEquationPrevious').textContent,date=$('webPreviousStockDate').textContent;previous.textContent=t('Previous stock')+' : '+stock+(date?' · '+date:'');
   e.prodForm.dataset.noirEditing=String(e.date.disabled);route();
  }
  function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;render();});}
  function route(){
   const active=q('.screen.active')?.dataset.screen||'overview';if(root.dataset.noirRoute!==active)root.dataset.noirRoute=active;
   const page=cfg.dataset.compactFeed==='true'?'feed':cfg.dataset.noirPage||'menu';if(root.dataset.noirSettings!==page)root.dataset.noirSettings=page;
   title.textContent=t(active==='configuration'?(page==='menu'?'Farm settings':pages[page]||'Farm settings'):({status:'Status',live3d:'Live 3D',production:'Production',alarms:'History',connection:'Communication'})[active]||'Home');
   const back=$('mockupHeaderBack');back.title=t('Back to settings');back.setAttribute('aria-label',page==='feed'&&!feedFromMenu?t('Back to overview'):t('Back to settings'));
  }
  document.querySelectorAll('.screen').forEach(screen=>new MutationObserver(route).observe(screen,{attributes:true,attributeFilter:['class']}));
  new MutationObserver(()=>{if(cfg.dataset.compactFeed==='true'&&cfg.dataset.noirPage!=='feed')cfg.dataset.noirPage='feed';route();}).observe(cfg,{attributes:true,attributeFilter:['data-compact-feed','data-noir-page']});
  new MutationObserver(schedule).observe(calc,{childList:true,subtree:true,attributes:true,attributeFilter:['data-state','hidden']});
  const oldNative=window.elMajdNativeEvent;window.elMajdNativeEvent=(type,data)=>{oldNative(type,data);if(type==='phase5_data'){try{role=JSON.parse(data).role||'viewer';}catch{role='viewer';}}if(['phase5_data','configuration','telemetry','cloud_connection','cloud_error','production_history','production_preview','production_saved','phase5_saved','production_error'].includes(type))render();};
  addEventListener('elmajd-live3d',schedule);addEventListener('elmajd-language',()=>{labels();render();});
  new MutationObserver(()=>{if(e.app.classList.contains('hidden')){role='viewer';setPage('menu');}schedule();}).observe(e.app,{attributes:true,attributeFilter:['class']});
  labels();render();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
