/* Fetch shared history when it is visible; coalesce requests and pause in background. */
(() => {
  I18n.add({
    'Fan feedback requires OPTA firmware 4.2.0 or later.': 'Le retour des ventilateurs nécessite le firmware OPTA 4.2.0 ou une version ultérieure.',
  });
  const screen=document.querySelector('[data-screen="live3d"]');
  const notices=[document.createElement('p'),document.createElement('p')];
  notices.forEach(node=>{node.className='message';node.setAttribute('role','status');node.hidden=true;});
  notices[0].id='fanFirmwareNotice';notices[1].id='live3dFirmwareNotice';
  document.getElementById('fanGrid').before(notices[0]);
  screen.querySelector('.live3d-summary').before(notices[1]);
  let lastAttempt=0,lastSuccess=0,pending=false,latest=null;
  const visible=()=>!document.hidden&&!e.app.classList.contains('hidden')&&state.cloud
    &&(screen.classList.contains('active')||e.dialog.open);
  function request(force=false){
    if(!native||!visible())return;
    const now=Date.now();
    if(pending&&now-lastAttempt<30_000)return;
    if(now-lastAttempt<60_000||(!force&&lastSuccess&&now-lastSuccess<300_000))return;
    lastAttempt=now;pending=true;
    try{window.ElMajdNative.requestCloudHistory();}
    catch{pending=false;}
  }
  const originalLoad=loadHistory;
  loadHistory=()=>{if(native&&state.cloud)request(true);else originalLoad();};
  function firmwareNotice(){
    const missing=OptaFeedback.needsFirmwareUpdate(latest);
    notices.forEach(node=>{node.hidden=!missing;node.textContent=missing
      ?I18n.text('Fan feedback requires OPTA firmware 4.2.0 or later.')+' ('+latest.firmware+')':'';});
  }
  const previous=window.elMajdNativeEvent;
  window.elMajdNativeEvent=(type,data)=>{
    previous(type,data);
    if(type==='history'){
      pending=false;
      try{if(Array.isArray(JSON.parse(data)))lastAttempt=lastSuccess=Date.now();}catch{}
    }else if(type==='history_error'){pending=false;lastSuccess=0;}
    else if(type==='telemetry'){try{latest=JSON.parse(data);}catch{latest=null;}firmwareNotice();}
    else if(type==='cloud_connection'){if(!state.cloud)pending=false;else request();}
    else if(type==='cloud_error')pending=false;
  };
  new MutationObserver(()=>request(true)).observe(screen,{attributes:true,attributeFilter:['class']});
  new MutationObserver(()=>{
    if(e.app.classList.contains('hidden')){
      pending=false;lastAttempt=lastSuccess=0;latest=null;state.history=[];firmwareNotice();
    }
  }).observe(e.app,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',()=>request(true));
  window.addEventListener('pageshow',()=>request(true));
  window.addEventListener('elmajd-language',firmwareNotice);
  setInterval(()=>request(),60_000);
})();
