const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let now=Date.parse('2026-12-19T09:00:00Z'),calls=0,tick;
const observers=new Map(),events={},documentEvents={},created=[];
const element=(name,classes=[])=>({name,hidden:false,textContent:'',classes:new Set(classes),setAttribute(){},before(){},
 classList:{contains(key){return classes.includes(key);}},querySelector(){return{before(){}};}});
const app=element('app'),screen=element('screen'),dialog={open:false};
const document={hidden:false,createElement(){const n=element('notice');created.push(n);return n;},
 querySelector(){return screen;},getElementById(){return{before(){}};},addEventListener(name,fn){documentEvents[name]=fn;}};
const state={cloud:false,history:[]};
const window={ElMajdNative:{requestCloudHistory(){calls++;}},addEventListener(name,fn){events[name]=fn;},
 elMajdNativeEvent(type,data){if(type==='cloud_connection')state.cloud=data==='online';if(type==='history')state.history=JSON.parse(data);}};
const context={window,document,state,e:{app,dialog},native:true,I18n:{add(){},text:x=>x},loadHistory(){throw Error('Unexpected local history');},
 Date:class extends Date{static now(){return now;}},MutationObserver:class{constructor(fn){this.fn=fn;}observe(target){observers.set(target,this.fn);}},setInterval(fn){tick=fn;}};
vm.runInNewContext(fs.readFileSync('app/src/main/assets/equipment-feedback.js','utf8'),context);
context.OptaFeedback=window.OptaFeedback;
vm.runInNewContext(fs.readFileSync('app/src/main/assets/sensor-history-refresh.js','utf8'),context);
const emit=(type,data)=>window.elMajdNativeEvent(type,data);
emit('cloud_connection','online');assert.equal(calls,0,'no history polling on an unrelated screen');
screen.classList.contains=key=>key==='active';observers.get(screen)();assert.equal(calls,1,'entering 3D requests history without opening a popup');
observers.get(screen)();context.loadHistory();events.pageshow();assert.equal(calls,1,'coalesce popup, route and resume requests');
emit('history','[]');now+=60_000;tick();assert.equal(calls,1,'do not reload fresh five-minute history');
now+=240_000;tick();assert.equal(calls,2,'visible history automatically refreshes');
document.hidden=true;now+=600_000;tick();assert.equal(calls,2,'background history polling stops');
document.hidden=false;documentEvents.visibilitychange();assert.equal(calls,3,'resume reloads stale history');
emit('history_error','Network error');now+=60_000;tick();assert.equal(calls,4,'failed loads can retry after one minute');
app.classList.contains=()=>true;state.history=[{t:1}];observers.get(app)();assert.equal(state.history.length,0,'logout clears account history');
now+=300_000;tick();assert.equal(calls,4,'signed-out app does not poll');
emit('telemetry','{"firmware":"4.1.0-feed-chains"}');assert.equal(created[0].hidden,false);assert.match(created[1].textContent,/4.2.0.*4.1.0/);
emit('telemetry','{"firmware":"4.2.0-fans-pads","fan_feedback":null}');assert.equal(created[0].hidden,true,'current firmware bus failure does not ask for a firmware upgrade');
console.log('PASS: 3D history auto-load, request coalescing, five-minute refresh, background pause/resume, retry, logout and firmware notice');
