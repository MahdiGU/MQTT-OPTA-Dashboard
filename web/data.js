const feedbackBit=(value,index,max)=>Number.isInteger(value)&&value>=0&&value<=max?(value>>index)&1:null;
const cisternProfile=profile=>['field-io-v2','field-io-v3','field-io-v4'].includes(profile);
const cisternFull=(profile,mask,index)=>{if(!cisternProfile(profile)||(index===3&&profile==='field-io-v2'))return null;const signal=feedbackBit(mask,index,profile==='field-io-v2'?7:15);return signal===null?null:1-signal;};
const feedHistoryBit=(source,index)=>{const shared=/^field-io-v[1-4]$/.test(source?.io_profile)||source?.feed_chains_mode==='shared_levels',simulated=source?.feed_chains_mode==='simulation';return shared?feedbackBit(source?.feed_chains,index,65535):simulated&&index%4<3?feedbackBit(source?.feed_chains,Math.floor(index/4)*3+index%4,4095):null;};
export const bit = value => value === true || value === 1 ? 1 : value === false || value === 0 ? 0 : null;
export const businessDate = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
export function telemetry(row) {
  const raw = row.raw_payload || {};
  const profile=raw.io_profile??row.io_profile,mask=raw.cistern_feedback??row.cistern_feedback;
  return {
    device_id: row.device_id, mqtt_status: row.mqtt_status, received_at: row.received_at,
    captured_at: row.captured_at, firmware: row.firmware_version, replay: row.replay,
    seq: row.seq, up_s: row.up_s, rssi: row.rssi,
    io_profile: raw.io_profile ?? row.io_profile ?? null,
    temperature_source: raw.temperature_source ?? row.temperature_source ?? null,
    temperature_estimate: raw.temperature_estimate ?? row.temperature_estimate ?? null,
    cistern_feedback: raw.cistern_feedback ?? row.cistern_feedback ?? null,
    cistern_input_mode: cisternProfile(profile)?'low_is_full':null,
    manual_silos: raw.manual_silos ?? row.manual_silos ?? null,
    fan_feedback: raw.fan_feedback ?? row.fan_feedback ?? null,
    power_sources: raw.power_sources ?? row.power_sources ?? null,
    cooling_pads: raw.cooling_pads ?? row.cooling_pads ?? null,
    feed_chains_mode: raw.feed_chains_mode ?? row.feed_chains_mode ?? null,
    feed_chains: raw.feed_chains ?? row.feed_chains ?? null,
    feed_chains_received_at: raw.feed_chains_received_at ?? row.feed_chains_received_at ?? null,
    outputs: Object.fromEntries([0,1,2,3].map(n => ['D'+n, bit(row['d'+n])])),
    leds: Object.fromEntries([0,1,2,3].map(n => ['L'+n, bit(row['l'+n])])),
    inputs: {...Object.fromEntries([2,3,4,5,6,7,8].map(n => ['I'+n,n<=4&&cisternProfile(profile)?cisternFull(profile,mask,n-2):bit(row['i'+n])])),C4:cisternFull(profile,mask,3)},
    cistern4: cisternFull(profile,mask,3),
    i1: {volts: row.volts, temp_c: row.temp_c, fault: bit(row.sensor_fault)},
  };
}
export function history(rows) {
  return rows.map(row => ({t: Date.parse(row.last_recorded_at||row.bucket_start), temp: row.temp_last,
    ...Object.fromEntries(Array.from({length:16},(_,n)=>['F'+(n+1),feedHistoryBit(row.equipment_last,n)])),
    ...Object.fromEntries([2,3,4,5,6,7].map(n => ['I'+n,n<=4&&cisternProfile(row.equipment_last?.io_profile)?cisternFull(row.equipment_last.io_profile,row.equipment_last.cistern_feedback,n-2):bit(row['i'+n+'_last'])])),
    ...Object.fromEntries(Array.from({length:8},(_,n)=>['V'+(n+1),feedbackBit(row.equipment_last?.fan_feedback,['field-io-v2','field-io-v3','field-io-v4'].includes(row.equipment_last?.io_profile)?n:Math.min(n,6),255)])),
    C4: cisternFull(row.equipment_last?.io_profile,row.equipment_last?.cistern_feedback,3),
    P1: feedbackBit(row.equipment_last?.cooling_pads,0,3), P2: feedbackBit(row.equipment_last?.cooling_pads,1,3)
  })).filter(row => Number.isFinite(row.t));
}
export function operation(action, input, farm) {
  const body = {target_farm: farm};
  const quantity = key => {
    const value = input[key];
    if (!Number.isSafeInteger(value) || value < 0 || value > 2147483647) throw Error('Enter valid whole numbers between 0 and 2147483647.');
    return value;
  };
  const production = () => ({...body, stock_count: quantity('stock'), sortie_count: quantity('sortie'), mortality_count: quantity('mortality')});
  switch(action) {
    case 'create': return ['record_daily_production', {...production(), target_date: input.date}];
    case 'delete': return ['delete_daily_production', {...body, production_id: input.id}];
    case 'edit': return ['edit_daily_production', {...production(), production_id: input.id}];
    case 'production_preview': return ['preview_daily_production', {...production(), target_date: input.date, production_id: input.id ?? null}];
    case 'flock_adjust': return ['record_flock_adjustment', {...body, target_date: input.date, target_count: quantity('count'), adjustment_category: input.category, adjustment_note: input.note || '', request_key: input.request_id}];
    case 'receipt': return ['record_carton_receipt', {...body, target_date: input.date, carton_count: quantity('quantity'), receipt_note: input.note || '', request_key: input.request_id}];
    case 'receipt_edit': return ['edit_carton_receipt', {...body, receipt_id: input.id, target_date: input.date, carton_count: quantity('quantity'), receipt_note: input.note || ''}];
    case 'receipt_delete': return ['delete_carton_receipt', {...body, receipt_id: input.id}];
    case 'ack': return ['acknowledge_alarm', {target_event: input.id}];
    case 'feed_delivery': return ['record_feed_delivery',{target_house:input.house_id,silo_number:input.silo,delivered_kg:input.delivered_kg,request_key:input.request_id}];
    case 'feed_reference': return ['record_feed_reference',{target_house:input.house_id,silo_number:input.silo,make_full:input.full,request_key:input.request_id}];
    case 'monitoring': return ['configure_monitoring', {target_house: input.house_id, first_threshold: input.first_threshold, silo1: input.silo1, silo2: input.silo2}];
    case 'thresholds': return ['configure_alarm_temperature', {target_house: input.house_id, warning: input.warning, critical: input.critical}];
    default: throw Error('Unknown application operation.');
  }
}
