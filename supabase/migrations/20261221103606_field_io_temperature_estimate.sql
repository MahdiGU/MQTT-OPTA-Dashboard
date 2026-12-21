set local lock_timeout='5s';
set local statement_timeout='30s';
alter table public.alarm_settings add column if not exists fan_first_threshold_c double precision not null default 20;
alter table public.alarm_settings add column if not exists silo1_full boolean;
alter table public.alarm_settings add column if not exists silo2_full boolean;
alter table public.alarm_settings add constraint fan_first_threshold_range check (fan_first_threshold_c between -20 and 50);

create or replace function public.configure_monitoring(target_house uuid, first_threshold double precision, silo1 boolean, silo2 boolean)
returns void language plpgsql security definer set search_path=''
as $$
declare prior public.alarm_settings%rowtype;
begin
  if auth.uid() is null or not exists(select 1 from public.poultry_houses h join public.farm_members m on m.farm_id=h.farm_id
    where h.id=target_house and m.user_id=auth.uid() and m.role in ('owner','admin','manager')) then
    raise exception 'Monitoring configuration access denied' using errcode='42501';
  end if;
  if first_threshold is null or not (first_threshold between -20 and 50) then raise exception 'Invalid first fan threshold'; end if;
  select * into prior from public.alarm_settings where house_id=target_house for update;
  if not found then raise exception 'Unknown monitoring configuration'; end if;
  update public.alarm_settings set fan_first_threshold_c=first_threshold,silo1_full=silo1,silo2_full=silo2,updated_at=now() where house_id=target_house;
  insert into public.alarm_configuration_audit(house_id,farm_id,actor_id,old_values,new_values)
    values(target_house,prior.farm_id,auth.uid(),jsonb_build_object('fan_first_threshold_c',prior.fan_first_threshold_c,'silo1_full',prior.silo1_full,'silo2_full',prior.silo2_full),
    jsonb_build_object('fan_first_threshold_c',first_threshold,'silo1_full',silo1,'silo2_full',silo2));
  update private.alarm_condition_state s set breach_since=null,recovery_since=null,breach_samples=0,recovery_samples=0
    from public.devices d where d.house_id=target_house and s.farm_id=d.farm_id and s.device_id=d.mqtt_client_id;
end $$;
revoke all on function public.configure_monitoring(uuid,double precision,boolean,boolean) from public,anon;
grant execute on function public.configure_monitoring(uuid,double precision,boolean,boolean) to authenticated;

create or replace function private.normalize_field_io(sample jsonb, target_house uuid)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare raw jsonb:=sample->'raw_payload'; cfg public.alarm_settings%rowtype;
  fans integer; cistern integer; pads integer; stages integer:=0; temp double precision; first_c double precision:=20;
  feed integer:=0; powers integer:=0; i integer; j integer;
begin
  if raw->>'io_profile' is distinct from 'field-io-v2' then return sample; end if;
  select * into cfg from public.alarm_settings where house_id=target_house;
  first_c:=coalesce(cfg.fan_first_threshold_c,20);
  if jsonb_typeof(raw->'fan_feedback')='number' and (raw->>'fan_feedback') ~ '^[0-9]{1,3}$' then
    fans:=(raw->>'fan_feedback')::int;
    if fans>255 or ((fans>>1)&1)<>((fans>>2)&1) then fans:=null; end if;
  end if;
  if jsonb_typeof(raw->'cistern_feedback')='number' and (raw->>'cistern_feedback') ~ '^[0-7]$' then cistern:=(raw->>'cistern_feedback')::int; end if;
  if jsonb_typeof(raw->'cooling_pads')='number' and (raw->>'cooling_pads') ~ '^[0-3]$' then pads:=(raw->>'cooling_pads')::int; end if;
  if fans is not null then
    foreach i in array array[0,1,3,4,5,6,7] loop stages:=stages+((fans>>i)&1); end loop;
    if stages>0 then temp:=round((first_c+(stages-1)*0.8)::numeric,1)::double precision; end if;
  end if;
  for i in 0..3 loop
    if coalesce((sample->>('i'||(i+4)))::boolean,false) then
      for j in 0..3 loop feed:=feed | (1<<(j*4+i)); end loop;
    end if;
  end loop;
  if coalesce((sample->>'i2')::boolean,false) then powers:=powers|1; end if;
  if coalesce((sample->>'i3')::boolean,false) then powers:=powers|2; end if;
  raw:=raw || jsonb_build_object('temperature_source','fan_estimate','temperature_estimate',jsonb_build_object(
    'first_threshold_c',first_c,'step_c',0.8,'active_stages',case when fans is null then null else stages end,
    'below_threshold',fans=0,'saturated',stages=7,'max_estimate_c',first_c+4.8),
    'i1',jsonb_build_object('volts',null,'temp_c',temp,'fault',case when fans is null then 1 else 0 end),
    'fan_feedback',fans,'manual_silos',jsonb_build_array(cfg.silo1_full,cfg.silo2_full),
    'feed_chains',feed,'feed_chains_mode','shared_levels','power_sources',powers);
  -- Keep physical terminals in raw_payload.inputs. Normalized level columns retain their logical meaning across wiring revisions.
  return sample || jsonb_build_object('volts',null,'temp_c',temp,'sensor_fault',fans is null,
    'i2',case when cistern is null then null else (cistern&1)=1 end,
    'i3',case when cistern is null then null else (cistern&2)=2 end,
    'i4',case when cistern is null then null else (cistern&4)=4 end,
    'i5',cfg.silo1_full,'i6',cfg.silo2_full,'i7',case when pads is null then null else pads=3 end,'i8',null,
    'raw_payload',raw);
end $$;
revoke all on function private.normalize_field_io(jsonb,uuid) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.ingest_mqtt_message(target_farm_slug text, target_device text, target_topic text, normalized jsonb, target_status text, status_received_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  registered_farm_id uuid;
  registered_house_id uuid;
  registered_telemetry_topic text;
  registered_status_topic text;
  stored jsonb;
begin
  select f.id, d.house_id, d.telemetry_topic, d.status_topic
    into registered_farm_id, registered_house_id, registered_telemetry_topic, registered_status_topic
  from public.farms f
  join public.devices d on d.farm_id = f.id
  where f.slug = target_farm_slug
    and d.mqtt_client_id = target_device
    and d.enabled;

  if not found then
    return jsonb_build_object('accepted', false, 'error', 'Unknown or disabled MQTT device');
  end if;

  if target_topic = registered_status_topic then
    stored := public.update_device_mqtt_status(
      registered_farm_id, target_device, target_status, status_received_at
    );
    return jsonb_build_object('accepted', true, 'kind', 'status', 'result', stored);
  end if;

  if target_topic = registered_telemetry_topic then
    if normalized is null or jsonb_typeof(normalized) <> 'object' then
      return jsonb_build_object('accepted', false, 'error', 'Invalid telemetry payload');
    end if;
    normalized := private.normalize_field_io(normalized, registered_house_id);
    stored := public.ingest_device_telemetry(
      registered_farm_id, target_device, normalized
    );
    return jsonb_build_object('accepted', true, 'kind', 'telemetry', 'result', stored);
  end if;

  return jsonb_build_object('accepted', false, 'error', 'Topic is not registered for this device');
end
$function$;

CREATE OR REPLACE FUNCTION private.refresh_telemetry_five_minute_bucket()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  insert into public.telemetry_five_minute as saved (
    farm_id,house_id,device_id,bucket_start,sample_count,
    temp_last,volts_last,i2_last,i3_last,i4_last,i5_last,i6_last,i7_last,i8_last,
    equipment_last,first_captured_at,last_captured_at,last_recorded_at,last_received_at,updated_at
  ) values (
    new.farm_id,new.house_id,new.device_id,new.ingest_bucket,1,
    new.temp_c,new.volts,new.i2,new.i3,new.i4,new.i5,new.i6,new.i7,new.i8,
    jsonb_build_object('fan_feedback',new.raw_payload->'fan_feedback','cooling_pads',new.raw_payload->'cooling_pads','io_profile',new.raw_payload->'io_profile','temperature_source',new.raw_payload->'temperature_source','temperature_estimate',new.raw_payload->'temperature_estimate','feed_chains',new.raw_payload->'feed_chains','cistern_feedback',new.raw_payload->'cistern_feedback','power_sources',new.raw_payload->'power_sources','manual_silos',new.raw_payload->'manual_silos'),
    new.captured_at,new.captured_at,new.recorded_at,new.received_at,now()
  )
  on conflict (farm_id,device_id,bucket_start) do update set
    equipment_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.equipment_last else saved.equipment_last end,
    sample_count=saved.sample_count+1,
    temp_min=null,temp_max=null,temp_avg=null,
    house_id=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.house_id else saved.house_id end,
    temp_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.temp_last else saved.temp_last end,
    volts_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.volts_last else saved.volts_last end,
    i2_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i2_last else saved.i2_last end,
    i3_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i3_last else saved.i3_last end,
    i4_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i4_last else saved.i4_last end,
    i5_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i5_last else saved.i5_last end,
    i6_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i6_last else saved.i6_last end,
    i7_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i7_last else saved.i7_last end,
    i8_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i8_last else saved.i8_last end,
    last_recorded_at=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.last_recorded_at else saved.last_recorded_at end,
    last_received_at=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.last_received_at else saved.last_received_at end,
    first_captured_at=least(saved.first_captured_at,excluded.first_captured_at),
    last_captured_at=greatest(saved.last_captured_at,excluded.last_captured_at),
    updated_at=now();
  return new;
end $function$;

CREATE OR REPLACE FUNCTION private.evaluate_alarm_sample()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare cfg public.alarm_settings%rowtype; source_at timestamptz; previous_at timestamptz;
  invalid_temp boolean; point record; details jsonb;
begin
  source_at:=coalesce(new.captured_at,new.recorded_at);
  -- Replayed, old and future-dated samples are historical evidence only.
  if new.replay or new.identity_mismatch or source_at < new.received_at-interval '30 seconds'
    or source_at > new.received_at+interval '30 seconds' then return new; end if;
  insert into private.alarm_device_clock(farm_id,device_id,last_live_at)
  values(new.farm_id,new.device_id,new.received_at) on conflict do nothing;
  select last_source_at into previous_at from private.alarm_device_clock
    where farm_id=new.farm_id and device_id=new.device_id for update;
  if previous_at is not null and source_at <= previous_at then return new; end if;
  update private.alarm_device_clock set last_live_at=new.received_at,last_source_at=source_at
    where farm_id=new.farm_id and device_id=new.device_id;
  select * into cfg from public.alarm_settings where house_id=new.house_id;
  if not found then return new; end if;
  details:=jsonb_build_object('temp_c',new.temp_c,'seq',new.seq,'boot_id',new.boot_id,'captured_at',new.captured_at,
    'warning_c',cfg.warning_c,'critical_c',cfg.critical_c,'temperature_source',new.raw_payload->'temperature_source');
  invalid_temp:=coalesce(new.sensor_fault,true) or new.temp_c is null or new.temp_c < -50 or new.temp_c > 100;
  perform private.advance_alarm(new.farm_id,new.house_id,new.device_id,'controller_offline','critical',new.received_at,false,true,0,0,1,900,true,details);
  perform private.advance_alarm(new.farm_id,new.house_id,new.device_id,'sensor_fault','critical',source_at,case when new.raw_payload->>'io_profile'='field-io-v2' then new.raw_payload->'fan_feedback'='null'::jsonb else invalid_temp end,case when new.raw_payload->>'io_profile'='field-io-v2' then jsonb_typeof(new.raw_payload->'fan_feedback')='number' else not invalid_temp end,0,0,2,1800,false,details);
  perform private.advance_alarm(new.farm_id,new.house_id,new.device_id,'temperature_warning','warning',source_at,
    not invalid_temp and new.temp_c>=cfg.warning_c,not invalid_temp and new.temp_c<cfg.warning_c-1,300,300,1,1800,false,details);
  perform private.advance_alarm(new.farm_id,new.house_id,new.device_id,'temperature_critical','critical',source_at,
    not invalid_temp and new.temp_c>=cfg.critical_c,not invalid_temp and new.temp_c<cfg.critical_c-1,120,300,1,600,true,details);
  perform private.advance_alarm(new.farm_id,new.house_id,new.device_id,'cooling_unavailable','critical',source_at,
    not invalid_temp and new.temp_c>=cfg.warning_c and new.i7=false,
    new.i7=true or (not invalid_temp and new.temp_c<cfg.warning_c-1),120,
    case when not invalid_temp and new.temp_c<cfg.warning_c-1 then 0 else 120 end,1,600,true,details);
  for point in select * from (values ('cistern_i2',new.i2),('cistern_i3',new.i3),('cistern_i4',new.i4),('silo_i5',new.i5),('silo_i6',new.i6)) as p(code,value) loop
    perform private.advance_alarm(new.farm_id,new.house_id,new.device_id,point.code,'warning',source_at,
      point.value=false,point.value=true,300,300,1,3600,false,details||jsonb_build_object('input_full',point.value));
  end loop;
  return new;
end $function$;

notify pgrst, 'reload schema';

