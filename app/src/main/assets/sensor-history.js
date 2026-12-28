/* One sampled-history model for the equipment dialog and live workspace. No network calls. */
(function(root){
  const WINDOW=43200000,MIN_WINDOW=900000,GAP=450000;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  class HistoryModel {
    constructor(){this.id=null;this.rows=[];this.points=[];this.changes=[];this.selected=null;}
    set({id,sensor,rows,end}){
      const reset=this.id!==id,following=this.end==null||Math.abs(this.to-this.end)<1000,span=this.to-this.from;
      this.id=id;this.sensor=sensor;this.end=end;this.start=end-WINDOW;
      if(reset||!Number.isFinite(span)){this.from=this.start;this.to=end;this.selected=null;}
      else if(following)this.range(end-span,end);else this.range(this.from,this.to);
      const unique=new Map();for(const r of rows||[])if(Number.isFinite(r.t)&&r.t>=this.start&&r.t<=end)unique.set(r.t,{t:r.t,v:typeof r[sensor]==='number'&&Number.isFinite(r[sensor])&&(sensor==='temp'||r[sensor]===0||r[sensor]===1)?r[sensor]:null});
      this.rows=[...unique.values()].sort((a,b)=>a.t-b.t);this.points=this.rows.filter(r=>r.v!==null);this.changes=[];
      let prior=null;for(const r of this.rows){if(r.v!==null&&prior&&r.t-prior.t<=GAP&&sensor!=='temp'&&r.v!==prior.v)this.changes.push({...r,previous:prior.t});prior=r.v===null?null:r;}
      if(!this.points.some(p=>p.t===this.selected))this.selected=null;
    }
    range(from,to){const span=clamp(to-from,MIN_WINDOW,WINDOW);this.from=clamp(from,this.start,this.end-span);this.to=this.from+span;}
    zoom(factor,anchor=(this.from+this.to)/2){const span=this.to-this.from,ratio=clamp((anchor-this.from)/span,0,1),next=clamp(span*factor,MIN_WINDOW,WINDOW);this.range(anchor-ratio*next,anchor+(1-ratio)*next);}
    pan(delta){this.range(this.from+delta,this.to+delta);}
    reset(){this.from=this.start;this.to=this.end;}
    pick(time){const visible=this.points.filter(p=>p.t>=this.from&&p.t<=this.to);if(!visible.length)return;this.selected=visible.reduce((best,p)=>Math.abs(p.t-time)<Math.abs(best.t-time)?p:best).t;return this.current();}
    current(){return this.points.find(p=>p.t===this.selected);}
    step(direction){if(!this.points.length)return;let i=this.points.findIndex(p=>p.t===this.selected);i=i<0?(direction>0?-1:this.points.length):i;this.selected=this.points[clamp(i+direction,0,this.points.length-1)].t;this.reveal();}
    reveal(){if(this.selected==null||this.selected>=this.from&&this.selected<=this.to)return;const span=this.to-this.from;this.range(this.selected-span/2,this.selected+span/2);}
    change(direction){const at=this.selected??(direction<0?Infinity:-Infinity);return direction<0?this.changes.filter(p=>p.t<at).at(-1):this.changes.find(p=>p.t>at);}
    jump(direction){const point=this.change(direction);if(point){this.selected=point.t;this.reveal();}}
  }
  const api={HistoryModel,WINDOW,MIN_WINDOW,GAP};root.SensorHistory=api;
  if(typeof document==='undefined')return;
  const t=k=>I18n.text(k),esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=(time,full=false)=>new Date(time+3600000).toLocaleString(I18n.locale(),{timeZone:'UTC',...(full?{day:'2-digit',month:'short'}:{}),hour:'2-digit',minute:'2-digit'});
  I18n.add({'Zoom in':'Agrandir','Zoom out':'Réduire','Reset · 12 h':'Réinitialiser · 12 h','Earlier':'Plus tôt','Later':'Plus tard','Previous change':'Changement précédent','Next change':'Changement suivant','Previous sample':'Mesure précédente','Next sample':'Mesure suivante','Tap a point; drag to pan; pinch to zoom.':'Touchez une mesure ; glissez pour parcourir ; pincez pour zoomer.','Changes are observed between five-minute samples, not timed to the second.':'Les changements sont observés entre deux mesures de cinq minutes, sans précision à la seconde.','Observed change between':'Changement observé entre','and':'et','No observed change at this sample':'Aucun changement observé à cette mesure','No valid samples in this view. Zoom out or reset.':'Aucune mesure valide dans cette vue. Réduisez le zoom ou réinitialisez.','History sample':'Mesure historique','Stock':'Stock','Latest saved stock':'Dernier stock enregistré'});
  api.kind=sensor=>sensor==='temp'?'temperature':/^I[234]$|^C4$/.test(sensor)?'cistern':/^I[56]$/.test(sensor)?'silo':/^F\d+$/.test(sensor)?'feed':/^P\d+$/.test(sensor)?'pad':'fan';
  api.create=({chart,status,output})=>{
    const model=new HistoryModel();let config={},gesture=null;const pointers=new Map();
    chart.classList.add('sensor-history-chart');chart.dataset.historyChart='';
    const tools=document.createElement('div');tools.className='sensor-history-tools';tools.setAttribute('role','group');tools.setAttribute('aria-label',t('12-hour history'));chart.before(tools);
    const definitions=[['zoom-in','+','Zoom in'],['zoom-out','−','Zoom out'],['reset','12 h','Reset · 12 h'],['earlier','←','Earlier'],['later','→','Later'],['prev-change','↤','Previous change'],['next-change','↦','Next change']];
    const buttons=new Map();for(const [action,text,label] of definitions){const b=document.createElement('button');b.type='button';b.dataset.historyAction=action;b.textContent=text;b.title=t(label);b.setAttribute('aria-label',t(label));tools.append(b);buttons.set(action,b);}
    const range=document.createElement('p');range.className='sensor-history-range';tools.after(range);
    const samples=document.createElement('div');samples.className='sensor-history-samples';output.after(samples);
    for(const [direction,label] of [[-1,'Previous sample'],[1,'Next sample']]){const b=document.createElement('button');b.type='button';b.dataset.historyStep=direction;b.textContent=t(label);b.onclick=()=>{model.step(direction);render();};samples.append(b);}
    const help=document.createElement('p');help.className='sensor-history-help';help.textContent=t('Tap a point; drag to pan; pinch to zoom.')+' '+t('Changes are observed between five-minute samples, not timed to the second.');samples.after(help);
    const label=v=>config.kind==='temperature'?v.toLocaleString(I18n.locale(),{maximumFractionDigits:1})+' °C':['cistern','silo'].includes(config.kind)?t(v?'Full':'Empty'):(v?'ON':'OFF');
    const px=event=>{const b=chart.getBoundingClientRect();return clamp(((event.clientX-b.left)/b.width*480-83)/381,0,1);};
    const timestamp=event=>model.from+px(event)*(model.to-model.from);
    const cursorId=()=>chart.id+'Cursor';
    function inspect(){
      const p=model.current(),cursor=chart.querySelector('[data-history-cursor]'),hit=chart.querySelector('.wl-chart-hit');
      if(!p){output.textContent='';return;}
      const x=83+(p.t-model.from)/(model.to-model.from)*381;if(cursor){cursor.toggleAttribute('hidden',x<83||x>464);cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);}
      const change=model.changes.find(c=>c.t===p.t),text=date(p.t,true)+' · '+label(p.v)+(change?' · '+t('Observed change between')+' '+date(change.previous)+' '+t('and')+' '+date(change.t):config.kind==='temperature'?'':' · '+t('No observed change at this sample'));
      output.textContent=text;if(hit){hit.setAttribute('aria-valuenow',model.points.indexOf(p));hit.setAttribute('aria-valuetext',text);}
      chart.querySelectorAll('.wl-history-dot').forEach(n=>n.classList.toggle('is-selected',Number(n.dataset.time)===p.t));
      buttons.get('prev-change').disabled=!model.change(-1);buttons.get('next-change').disabled=!model.change(1);
    }
    function render(){
      definitions.forEach(([a,,title])=>{buttons.get(a).title=t(title);buttons.get(a).setAttribute('aria-label',t(title));});samples.querySelectorAll('button').forEach((b,i)=>{b.textContent=t(i?'Next sample':'Previous sample');b.disabled=!model.points.length;});help.textContent=t('Tap a point; drag to pan; pinch to zoom.')+' '+t('Changes are observed between five-minute samples, not timed to the second.');
      range.textContent=date(model.from,true)+' — '+date(model.to,true)+' · GMT+1';chart.dataset.from=model.from;chart.dataset.to=model.to;
      const empty=!model.points.length;for(const b of buttons.values())b.disabled=empty;buttons.get('zoom-in').disabled=empty||model.to-model.from<=MIN_WINDOW;buttons.get('zoom-out').disabled=empty||model.to-model.from>=WINDOW;buttons.get('earlier').disabled=empty||model.from<=model.start;buttons.get('later').disabled=empty||model.to>=model.end;buttons.get('prev-change').disabled=!model.change(-1);buttons.get('next-change').disabled=!model.change(1);
      tools.hidden=range.hidden=samples.hidden=help.hidden=!config.sensor;
      const visible=model.points.filter(p=>p.t>=model.from&&p.t<=model.to);
      status.textContent=config.error?t('History could not be refreshed. Showing previously loaded samples.'):!config.sensor?t('No stored history for this equipment.'):empty?t('No valid samples in the last 12 hours.'):!visible.length?t('No valid samples in this view. Zoom out or reset.'):'';
      if(empty){chart.innerHTML='';output.textContent='';return;}
      const vals=(visible.length?visible:model.points).map(p=>p.v),min=Math.min(...vals),max=Math.max(...vals),pad=config.sensor==='temp'?Math.max(.5,(max-min)*.12):.15,lo=config.sensor==='temp'?min-pad:-.15,hi=config.sensor==='temp'?max+pad:1.15;
      const X=tm=>83+(tm-model.from)/(model.to-model.from)*381,Y=v=>154-(v-lo)/(hi-lo)*126,axis=config.sensor==='temp'?[lo,(lo+hi)/2,hi]:[0,1];
      let path='',prior=null;for(const p of model.rows){if(p.v===null){prior=null;continue;}path+=(!prior||p.t-prior.t>GAP?'M':config.sensor==='temp'?'L':'H')+X(p.t).toFixed(2)+(!prior||p.t-prior.t>GAP||config.sensor==='temp'?' '+Y(p.v).toFixed(2):'V'+Y(p.v).toFixed(2));prior=p;}
      chart.innerHTML=`<svg viewBox="0 0 480 204" role="img" aria-label="${esc(config.title+' · '+t('12-hour history')+'. '+t('Measurements')+': '+model.points.length+'. '+t('Minimum')+': '+label(Math.min(...model.points.map(p=>p.v)))+'. '+t('Maximum')+': '+label(Math.max(...model.points.map(p=>p.v)))+'.')}"><defs><clipPath id="${chart.id}Clip"><rect x="83" y="15" width="381" height="154"/></clipPath></defs>${axis.map(v=>`<path d="M83 ${Y(v)}H464" stroke="#dce2e8" stroke-dasharray="3 4"/><text data-user-content x="74" y="${Y(v)+4}" text-anchor="end">${esc(config.sensor==='temp'?Number(v.toFixed(1)).toLocaleString(I18n.locale()):label(v))}</text>`).join('')}${[0,1,2,3].map(n=>{const tm=model.from+(model.to-model.from)*n/3;return `<text x="${X(tm)}" y="192" text-anchor="${n===0?'start':n===3?'end':'middle'}">${esc(date(tm))}</text>`;}).join('')}<g clip-path="url(#${chart.id}Clip)"><path class="wl-history-line ${config.sensor==='temp'?'is-temperature':['fan','pad','feed'].includes(config.kind)?'is-cooling':''}" d="${path}"/>${visible.map(p=>`<circle class="wl-history-dot" data-time="${p.t}" cx="${X(p.t)}" cy="${Y(p.v)}" r="3"><title>${esc(date(p.t,true)+' · '+label(p.v))}</title></circle>`).join('')}</g><line id="${cursorId()}" data-history-cursor x1="83" x2="83" y1="15" y2="168" hidden/><rect class="wl-chart-hit" x="83" y="15" width="381" height="154" fill="transparent" tabindex="0" role="slider" aria-label="${esc(t('History sample'))}" aria-valuemin="0" aria-valuemax="${model.points.length-1}" aria-valuenow="0"/></svg>`;inspect();
    }
    tools.addEventListener('click',event=>{const a=event.target.closest('button')?.dataset.historyAction;if(!a)return;const span=model.to-model.from;if(a==='zoom-in')model.zoom(.5,model.selected??undefined);if(a==='zoom-out')model.zoom(2,model.selected??undefined);if(a==='reset')model.reset();if(a==='earlier'||a==='later')model.pan(span*(a==='earlier'?-.5:.5));if(a==='prev-change'||a==='next-change')model.jump(a==='prev-change'?-1:1);render();});
    chart.addEventListener('wheel',event=>{if(!model.points.length)return;event.preventDefault();model.zoom(event.deltaY>0?1.25:.8,timestamp(event));render();},{passive:false});
    chart.addEventListener('keydown',event=>{if(!event.target.matches('.wl-chart-hit'))return;const key=event.key;if(!['ArrowLeft','ArrowRight','Home','End','+','=','-','0'].includes(key))return;event.preventDefault();if(key==='+'||key==='=')model.zoom(.5);else if(key==='-')model.zoom(2);else if(key==='0')model.reset();else if(key==='Home'||key==='End'){model.selected=model.points[key==='Home'?0:model.points.length-1]?.t;model.reveal();}else model.step(key==='ArrowRight'?1:-1);render();chart.querySelector('.wl-chart-hit')?.focus({preventScroll:true});});
    chart.addEventListener('focusin',event=>{if(event.target.matches('.wl-chart-hit')&&!model.current()){model.pick(model.from);inspect();}});
    const begin=()=>{const p=[...pointers.values()];gesture=p.length>1?{from:model.from,to:model.to,distance:Math.max(1,Math.abs(p[0].x-p[1].x)),anchor:(p[0].fraction+p[1].fraction)/2}:{from:model.from,to:model.to,x:p[0].x,moved:false};};
    chart.addEventListener('pointerdown',event=>{if(!model.points.length)return;pointers.set(event.pointerId,{x:event.clientX,fraction:px(event)});chart.setPointerCapture(event.pointerId);begin();model.pick(timestamp(event));inspect();});
    chart.addEventListener('pointermove',event=>{if(!pointers.has(event.pointerId)){if(event.pointerType==='mouse'&&model.points.length){model.pick(timestamp(event));inspect();}return;}pointers.set(event.pointerId,{x:event.clientX,fraction:px(event)});const p=[...pointers.values()],span=gesture.to-gesture.from;if(p.length>1&&gesture.distance){const next=span*gesture.distance/Math.max(1,Math.abs(p[0].x-p[1].x)),anchor=gesture.from+span*gesture.anchor,ratio=(p[0].fraction+p[1].fraction)/2;model.range(anchor-next*ratio,anchor+next*(1-ratio));render();}else if(p.length===1&&gesture.x!==undefined){const delta=event.clientX-gesture.x;if(Math.abs(delta)>5||gesture.moved){gesture.moved=true;model.range(gesture.from-delta/chart.getBoundingClientRect().width*480/381*span,gesture.to-delta/chart.getBoundingClientRect().width*480/381*span);render();}else{model.pick(timestamp(event));inspect();}}});
    const endPointer=event=>{pointers.delete(event.pointerId);if(pointers.size)begin();else gesture=null;};chart.addEventListener('pointerup',endPointer);chart.addEventListener('pointercancel',endPointer);
    return {set(data){config=data;model.set(data);render();},model};
  };
  // Upgrade the existing dialog without adding a second history request or write handler.
  const boot=()=>{if(typeof e==='undefined'||!e.dialog)return;const canvas=e.chart,box=canvas.closest('.dialog-chart'),chart=document.createElement('div');chart.id='sensorHistoryChart';box.after(chart);canvas.hidden=true;e.chartEmpty.hidden=true;box.hidden=true;const status=document.createElement('p'),output=document.createElement('output');status.id='sensorHistoryStatus';status.setAttribute('role','status');output.id='sensorHistoryReading';output.setAttribute('aria-live','polite');chart.after(status,output);const plot=api.create({chart,status,output});
    window.openSensorHistory=sensor=>{e.dialog.dataset.sensor=sensor;e.dialog.showModal();loadHistory();drawChart(sensor);};
    drawChart=sensor=>{if(e.dialog.open)sensor=e.dialog.dataset.sensor||sensor;e.chartTitle.textContent=t(NAMES[sensor]||sensor)+' · '+t('Last 12 hours');plot.set({id:sensor,sensor,kind:api.kind(sensor),title:t(NAMES[sensor]||sensor),rows:state.cloud?state.history:[],end:Date.now(),error:false});};
    const prior=window.elMajdNativeEvent;window.elMajdNativeEvent=(type,data)=>{prior(type,data);if(e.dialog.open&&['history','history_error','cloud_connection','cloud_error'].includes(type)){drawChart(e.dialog.dataset.sensor);if(type==='history_error')status.textContent=t('History could not be refreshed. Showing previously loaded samples.');}};
    addEventListener('elmajd-language',()=>{if(e.dialog.open)drawChart(e.dialog.dataset.sensor);});
    new MutationObserver(()=>{if(e.dialog.open&&e.dialog.dataset.sensor)drawChart(e.dialog.dataset.sensor);}).observe(e.dialog,{attributes:true,attributeFilter:['open','data-sensor']});
    const previous=window.openSensorHistory;api.open=sensor=>previous(sensor);
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(typeof window==='undefined'?globalThis:window);
