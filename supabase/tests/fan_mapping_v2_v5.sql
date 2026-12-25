-- Pure normalization tests: no telemetry inserts, no real notification or stock changes.
do $$
declare house uuid; result jsonb; fixture jsonb; mask integer; profile text; duplicate_bit integer;
 stages integer; i integer; first_c double precision; expected double precision;
begin
 select h.id,cfg.fan_first_threshold_c into house,first_c from public.poultry_houses h
 join public.farms f on f.id=h.farm_id join public.alarm_settings cfg on cfg.house_id=h.id
 where f.slug='elmajd-poultry' order by h.slug limit 1;
 if house is null then raise exception 'Pilot settings missing'; end if;
 foreach profile in array array['field-io-v2','field-io-v3','field-io-v4'] loop
  duplicate_bit:=case profile when 'field-io-v4' then 4 else 2 end;
  fixture:=jsonb_build_object('i2',true,'i3',false,'i4',true,'i5',false,'i6',false,'i7',false,
   'raw_payload',jsonb_build_object('io_profile',profile,'cistern_feedback',7,'cooling_pads',1));
  for mask in 0..255 loop
   result:=private.normalize_field_io(jsonb_set(fixture,'{raw_payload,fan_feedback}',to_jsonb(mask)),house);
   if ((mask>>1)&1)<>((mask>>duplicate_bit)&1) then
    if result->>'temp_c' is not null or result->>'sensor_fault'<>'true' or result#>>'{raw_payload,fan_feedback}' is not null
     then raise exception 'Inconsistent shared fan pair accepted: %, %',profile,mask;end if;
   else
    stages:=0;for i in 0..7 loop if i<>duplicate_bit then stages:=stages+((mask>>i)&1);end if;end loop;
    expected:=case when stages=0 then null else round((first_c+(stages-1)*0.8)::numeric,1)::double precision end;
    if (result->>'temp_c')::double precision is distinct from expected or result->>'sensor_fault'<>'false'
     or (result#>>'{raw_payload,temperature_estimate,active_stages}')::integer<>stages then
     raise exception 'Wrong stage count/temperature: %, %, %',profile,mask,result;end if;
   end if;
   if result#>>'{raw_payload,power_sources}'<>'1' or result#>>'{raw_payload,feed_chains}'<>'4369'
    or result#>>'{raw_payload,cooling_pads}'<>'1' or result#>>'{raw_payload,cistern_feedback}'<>'7'
    or result->>'i2'<>'true' or result->>'i3'<>'true' or result->>'i4'<>'true' then
    raise exception 'Unrelated I/O mapping changed';end if;
  end loop;
 end loop;
 foreach fixture in array array['{}'::jsonb,'{"fan_feedback":null}'::jsonb,'{"fan_feedback":256}'::jsonb,'{"fan_feedback":"18"}'::jsonb] loop
  result:=private.normalize_field_io(jsonb_build_object('raw_payload',fixture||'{"io_profile":"field-io-v4"}'::jsonb),house);
  if result->>'temp_c' is not null or result->>'sensor_fault'<>'true' then raise exception 'Invalid new feedback accepted';end if;
 end loop;
 result:=private.normalize_field_io('{"raw_payload":{"io_profile":"field-io-v4","fan_feedback":18,"cistern_feedback":15,"cooling_pads":3}}',house);
 if result#>>'{raw_payload,cistern_feedback}'<>'15' or result#>>'{raw_payload,temperature_estimate,active_stages}'<>'1' then raise exception 'V2/V5 shared count or fourth cistern changed';end if;
 if position('field-io-v4' in pg_get_functiondef('private.evaluate_alarm_sample()'::regprocedure))=0 then raise exception 'New profile excluded from power alerts';end if;
 if has_function_privilege('anon','private.normalize_field_io(jsonb,uuid)','execute') or has_function_privilege('authenticated','private.normalize_field_io(jsonb,uuid)','execute') then raise exception 'Private normalizer became client callable';end if;
end $$;
select 'PASS: all 256 masks across old/new profiles, V2/V5 counted once, unchanged power/pads/cisterns/feed and private grants' as result;
