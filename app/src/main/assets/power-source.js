(() => {
  I18n.add({
    'Power supply':'Alimentation électrique',
    'STEG supplying the farm':'Ferme alimentée par la STEG',
    'Generator supplying the farm':'Ferme alimentée par le groupe électrogène',
    'No source confirmed':'Aucune source confirmée',
    'Both supply signals active':'Deux retours d’alimentation actifs',
    'Power feedback unavailable':'Retours d’alimentation indisponibles',
    'Generator':'Groupe électrogène','Supplying':'Alimente','Inactive':'Inactif',
    'Feedback unknown':'Retour indéterminé',
    'Supply confirmed by the input contact.':'Alimentation confirmée par le contact d’entrée.',
    'Neither I10 nor I11 confirms supply.':'Ni I10 ni I11 ne confirme l’alimentation.',
    'I10 and I11 are both active. Check the feedback contacts.':'I10 et I11 sont actifs. Vérifiez les contacts de retour.',
    'Power feedback needs OPTA firmware 4.3.0 or later.':'Le retour d’alimentation nécessite le firmware OPTA 4.3.0 ou une version ultérieure.',
    'Waiting for fresh supply feedback.':'En attente de retours d’alimentation récents.',
    'Expansion supply feedback is unavailable.':'Les retours d’alimentation de l’extension sont indisponibles.',
    'Supply measurement':'Mesure de l’alimentation',
  });
  const t=key=>I18n.text(key),svg=paths=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const icons={steg:svg('<path d="M8 2v5m8-5v5M5 7h14v3a7 7 0 0 1-7 7v5m-7-12h14"/>'),
    generator:svg('<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M7 6V3h8v3M7 22v-3m10 3v-3M6 10h4m-4 4h4m7-5-3 4h4l-3 4"/>'),
    unavailable:svg('<path d="m13 2-8 12h6l-1 8 9-13h-6l1-7M3 3l18 18"/>')};
  const card=document.createElement('section');card.id='powerSourceCard';card.className='power-source-card';
  card.setAttribute('aria-labelledby','powerSourceTitle');card.dataset.powerState='unavailable';
  card.innerHTML=`<div class="power-source-heading"><span class="power-main-icon">${icons.unavailable}</span><h3 id="powerSourceTitle"></h3></div>
    <p class="power-source-state" id="powerSourceState" role="status" aria-live="polite"></p>
    <div class="power-source-options"><div class="power-source-option" id="powerSteg">${icons.steg}<span><strong>STEG</strong><small></small></span></div><div class="power-source-option" id="powerGenerator">${icons.generator}<span><strong></strong><small></small></span></div></div>
    <p class="power-source-note" id="powerSourceNote"></p><time class="power-source-time" id="powerSourceTime"></time>`;
  document.querySelector('[data-screen="overview"] .hero').after(card);
  let latest=null,expiry;
  const labels={steg:'STEG supplying the farm',generator:'Generator supplying the farm',none:'No source confirmed',conflict:'Both supply signals active',unavailable:'Power feedback unavailable'};
  function text(node,value){if(node.textContent!==value)node.textContent=value;}
  function update(){
    clearTimeout(expiry);
    const value=PowerSourceData.reading(latest,Date.now(),state.cloud&&!e.app.classList.contains('hidden'));
    card.dataset.powerState=value.state;
    text(document.getElementById('powerSourceTitle'),t('Power supply'));
    text(document.getElementById('powerSourceState'),t(labels[value.state]));
    const chosen=icons[value.state]||icons.unavailable;
    if(card.querySelector('.power-main-icon').innerHTML!==chosen)card.querySelector('.power-main-icon').innerHTML=chosen;
    [value.steg,value.generator].forEach((bit,index)=>{const chip=document.getElementById(index?'powerGenerator':'powerSteg');chip.dataset.active=bit===null?'unknown':String(!!bit);text(chip.querySelector('small'),t(bit===null?'Feedback unknown':bit?'Supplying':'Inactive'));});
    text(document.querySelector('#powerGenerator strong'),t('Generator'));
    const note=value.state==='none'?'Neither I10 nor I11 confirms supply.':value.state==='conflict'?'I10 and I11 are both active. Check the feedback contacts.':value.state!=='unavailable'?'Supply confirmed by the input contact.':value.reason==='firmware'?'Power feedback needs OPTA firmware 4.3.0 or later.':value.reason==='missing'?'Expansion supply feedback is unavailable.':'Waiting for fresh supply feedback.';
    text(document.getElementById('powerSourceNote'),t(note));
    const time=document.getElementById('powerSourceTime');
    text(time,Number.isFinite(value.measuredAt)?t('Supply measurement')+' · '+new Date(value.measuredAt).toLocaleTimeString(I18n.locale(),{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'');
    if(Number.isFinite(value.measuredAt))time.dateTime=new Date(value.measuredAt).toISOString();else time.removeAttribute('datetime');
    if(value.expiresIn>0)expiry=setTimeout(update,value.expiresIn+1);
  }
  const previous=window.elMajdNativeEvent;
  window.elMajdNativeEvent=(type,data)=>{
    previous(type,data);
    if(type==='telemetry'){try{latest=JSON.parse(data);}catch{latest=null;}update();}
    else if(type==='device_status'&&['offline','Delayed','No telemetry'].includes(data)){latest=null;update();}
    else if(type==='cloud_connection'||type==='cloud_error'){if(!state.cloud)latest=null;update();}
  };
  new MutationObserver(()=>{if(e.app.classList.contains('hidden'))latest=null;update();}).observe(e.app,{attributes:true,attributeFilter:['class']});
  window.addEventListener('elmajd-language',update);document.addEventListener('visibilitychange',update);update();
})();
