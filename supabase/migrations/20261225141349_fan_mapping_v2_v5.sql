-- New wiring is opt-in through field-io-v4. Preserve all earlier payload semantics.
CREATE OR REPLACE FUNCTION private.normalize_field_io(sample jsonb, target_house uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare raw jsonb:=sample->'raw_payload'; cfg public.alarm_settings%rowtype;
  fans integer; cistern integer; pads integer; stages integer:=0; temp double precision; first_c double precision:=20;
  feed integer:=0; powers integer:=0; i integer; j integer;
begin
  if coalesce(raw->>'io_profile','') not in ('field-io-v2','field-io-v3','field-io-v4') then return sample; end if;
  select * into cfg from public.alarm_settings where house_id=target_house;
  first_c:=coalesce(cfg.fan_first_threshold_c,20);
  if jsonb_typeof(raw->'fan_feedback')='number' and (raw->>'fan_feedback') ~ '^[0-9]{1,3}$' then
    fans:=(raw->>'fan_feedback')::int;
    if fans>255 or ((fans>>1)&1)<>((fans>>(case when raw->>'io_profile'='field-io-v4' then 4 else 2 end))&1) then fans:=null; end if;
  end if;
  if jsonb_typeof(raw->'cistern_feedback')='number' and (raw->>'cistern_feedback') ~ '^(?:[0-9]|1[0-5])$' then cistern:=(raw->>'cistern_feedback')::int; end if;
  if raw->>'io_profile'='field-io-v2' and cistern>7 then cistern:=null; end if;
  if jsonb_typeof(raw->'cooling_pads')='number' and (raw->>'cooling_pads') ~ '^[0-3]$' then pads:=(raw->>'cooling_pads')::int; end if;
  if fans is not null then
    for i in 0..7 loop
      if i<>(case when raw->>'io_profile'='field-io-v4' then 4 else 2 end) then stages:=stages+((fans>>i)&1); end if;
    end loop;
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
end $function$;


CREATE OR REPLACE FUNCTION private.evaluate_alarm_sample()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare source_at timestamptz; power integer;
begin
 if coalesce(new.raw_payload->>'io_profile','') not in ('field-io-v2','field-io-v3','field-io-v4') then return new;end if;
 source_at:=coalesce(new.captured_at,new.recorded_at);
 if new.replay or new.identity_mismatch or source_at<new.received_at-interval '30 seconds' or source_at>new.received_at+interval '30 seconds' then return new;end if;
 if jsonb_typeof(new.raw_payload->'power_sources')='number' and (new.raw_payload->>'power_sources') ~ '^[0-3]$' then power:=(new.raw_payload->>'power_sources')::int;end if;
 perform private.observe_power_source(new.farm_id,new.house_id,new.device_id,power,source_at,false);
 return new;
end $function$;

notify pgrst, 'reload schema';
