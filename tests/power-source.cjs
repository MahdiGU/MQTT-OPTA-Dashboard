const assert=require('node:assert/strict'),{reading}=require('../app/src/main/assets/power-source-data.js');
const now=Date.parse('2026-12-19T12:00:00Z'),base={captured_at:new Date(now).toISOString(),mqtt_status:'online',firmware:'4.3.0-power-sources'};
for(const [mask,state,steg,generator] of [[0,'none',0,0],[1,'steg',1,0],[2,'generator',0,1],[3,'conflict',1,1]]){
 const value=reading({...base,power_sources:mask},now,true);
 assert.equal(value.state,state);assert.equal(value.steg,steg);assert.equal(value.generator,generator);
}
for(const invalid of [undefined,null,true,false,'1',-1,4,1.5,Infinity]){
 const value=reading({...base,power_sources:invalid},now,true);
 assert.equal(value.state,'unavailable');assert.equal(value.steg,null);assert.equal(value.generator,null);
}
assert.equal(reading({...base,power_sources:1},now,false).state,'unavailable');
assert.equal(reading({...base,power_sources:1,mqtt_status:'offline'},now,true).state,'unavailable');
assert.equal(reading({...base,power_sources:1},now+20_000,true).state,'unavailable');
assert.equal(reading({...base,power_sources:2,captured_at:new Date(now+61_000).toISOString()},now,true).state,'unavailable');
assert.equal(reading({...base,power_sources:1,captured_at:null,received_at:new Date(now).toISOString()},now,true).state,'steg');
assert.equal(reading({...base,firmware:'4.2.0-fans-pads'},now,true).reason,'firmware');
assert.equal(reading({...base,power_sources:null},now,true).reason,'missing');
console.log('PASS: STEG/generator truth table, simultaneous/neither states, invalid masks, stale/offline/future feedback and firmware compatibility');
