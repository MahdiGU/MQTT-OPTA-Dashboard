/* Main I2 is STEG, main I3 is the generator. Both contacts confirm supply to the farm. */
((root,factory)=>{const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PowerSourceData=api;})(typeof window==='object'?window:globalThis,()=>{
  const maxAge=20_000;
  function reading(payload,now=Date.now(),connected=false){
    const mask=payload?.power_sources;
    const valid=Number.isInteger(mask)&&mask>=0&&mask<=3;
    const measuredAt=Date.parse(payload?.captured_at||payload?.received_at);
    const age=now-measuredAt;
    const fresh=connected&&payload?.mqtt_status!=='offline'&&Number.isFinite(age)&&age>=-60_000&&age<maxAge;
    const version=String(payload?.firmware||'').match(/^(\d+)\.(\d+)\./);
    const old=!!version&&(Number(version[1])<4||(Number(version[1])===4&&Number(version[2])<3));
    if(!valid||!fresh)return{state:'unavailable',steg:null,generator:null,measuredAt,
      reason:!connected?'connection':!fresh?'stale':old?'firmware':'missing',expiresIn:0};
    return{state:['none','steg','generator','conflict'][mask],steg:mask&1,generator:(mask>>1)&1,
      measuredAt,reason:null,expiresIn:maxAge-age};
  }
  return Object.freeze({reading});
});
