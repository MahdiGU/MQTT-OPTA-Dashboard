const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={};vm.runInNewContext(fs.readFileSync('app/src/main/assets/equipment-feedback.js','utf8'),{window,I18n:{add(){}}});
const f=window.OptaFeedback;
for(let input=0;input<7;input++)for(let fan=0;fan<8;fan++)
 assert.equal(f.fan({fan_feedback:1<<input},fan),Math.min(fan,6)===input?1:0);
assert.equal(f.pad({cooling_pads:1},0),1);assert.equal(f.pad({cooling_pads:1},1),0);
assert.equal(f.pad({cooling_pads:2},0),0);assert.equal(f.pad({cooling_pads:2},1),1);
for(const bad of [undefined,null,true,false,'1',-1,256,1.5,Infinity])assert.equal(f.fan({fan_feedback:bad},0),null);
for(const bad of [undefined,null,true,'1',-1,4,1.5])assert.equal(f.pad({cooling_pads:bad},0),null);
assert.equal(f.fan({outputs:{D0:1},leds:{L0:1}},0),null,'commands are never physical feedback');
assert.equal(f.pad({inputs:{I7:1}},0),null,'main I7 never substitutes for either pad');
assert.equal(f.simulated({feed_chains_mode:'simulation'}),true);
assert.equal(f.simulated({feed_chains:4095}),false,'legacy bitmask cannot be presented as live feedback');
assert.equal(f.needsFirmwareUpdate({firmware:'4.1.0-feed-chains'}),true);
assert.equal(f.needsFirmwareUpdate({firmware:'4.2.0-fans-pads',fan_feedback:null}),false,'bus failure on current firmware is not a version mismatch');
assert.equal(f.needsFirmwareUpdate({firmware:'5.0.0'}),false);
assert.equal(f.needsFirmwareUpdate({}),false);
for(let fan=0;fan<8;fan++)for(let active=0;active<8;active++)
 assert.equal(f.fan({io_profile:'field-io-v2',fan_feedback:1<<active},fan),fan===active?1:0);
assert.equal(f.fan({io_profile:'field-io-v2',fan_feedback:6},1),1);
assert.equal(f.fan({io_profile:'field-io-v2',fan_feedback:6},2),1);
assert.equal(f.fan({io_profile:'field-io-v2',fan_feedback:64},7),0,'V8 no longer mirrors V7');
assert.equal(f.feedAvailable({feed_chains_mode:'shared_levels'}),true);
console.log('PASS: seven fan inputs, shared V7/V8, independent pads, invalid/missing feedback and explicit simulation');
