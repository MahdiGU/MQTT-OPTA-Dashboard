-- Isolated fixtures; no real sensor values or business records are changed.
begin;
do $$
declare
  f uuid; h uuid; d text := 'feedback-test-' || gen_random_uuid()::text;
  base timestamptz := date_trunc('hour',now()-interval '1 day');
  saved jsonb;
begin
  insert into public.farms(slug,name) values(d,'Rolled-back expansion test') returning id into f;
  insert into public.poultry_houses(farm_id,slug,name) values(f,'house-01','Test') returning id into h;
  insert into public.devices(farm_id,house_id,mqtt_client_id,name) values(f,h,d,'Test controller');
  insert into public.telemetry(farm_id,house_id,device_id,recorded_at,received_at,ingest_bucket,boot_id,seq,raw_payload)
  values(f,h,d,base+interval '1 second',base+interval '1 second',base,'feedback-test',1,'{"fan_feedback":192,"cooling_pads":1}');
  insert into public.telemetry(farm_id,house_id,device_id,recorded_at,received_at,ingest_bucket,boot_id,seq,raw_payload)
  values(f,h,d,base+interval '299 seconds',base+interval '299 seconds',base,'feedback-test',2,'{"fan_feedback":18,"cooling_pads":2}');
  insert into public.telemetry(farm_id,house_id,device_id,recorded_at,received_at,ingest_bucket,boot_id,seq,raw_payload)
  values(f,h,d,base+interval '120 seconds',base+interval '300 seconds',base,'feedback-test',3,'{"fan_feedback":0,"cooling_pads":0}');
  select equipment_last into saved from public.telemetry_five_minute where farm_id=f and device_id=d and bucket_start=base;
  if saved is distinct from '{"fan_feedback":18,"cooling_pads":2}'::jsonb then raise exception 'Older replay replaced newest feedback: %',saved; end if;
  -- A later sample without feedback must clear the value, never carry it forward.
  insert into public.telemetry(farm_id,house_id,device_id,recorded_at,received_at,ingest_bucket,boot_id,seq,raw_payload)
  values(f,h,d,base+interval '299.5 seconds',base+interval '301 seconds',base,'feedback-test',4,'{}');
  select equipment_last into saved from public.telemetry_five_minute where farm_id=f and device_id=d and bucket_start=base;
  if saved is distinct from '{"fan_feedback":null,"cooling_pads":null}'::jsonb then raise exception 'Missing feedback did not remain unknown: %',saved; end if;
end $$;
rollback;
