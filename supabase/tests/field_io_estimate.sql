-- Read-only tests: do not ingest fabricated sensor data or trigger real notifications.
do $$
declare house uuid; result jsonb; fixture jsonb; mask integer; expected double precision;
begin
  select h.id into house from public.poultry_houses h join public.farms f on f.id=h.farm_id where f.slug='elmajd-poultry' order by h.slug limit 1;
  if house is null then raise exception 'Pilot house missing'; end if;
  fixture:=jsonb_build_object('i2',true,'i3',false,'i4',true,'i5',false,'i6',false,'i7',false,
    'raw_payload',jsonb_build_object('io_profile','field-io-v2','cistern_feedback',3,'cooling_pads',1));
  foreach mask in array array[0,32,33,6,39,255] loop
    result:=private.normalize_field_io(jsonb_set(fixture,'{raw_payload,fan_feedback}',to_jsonb(mask)),house);
    expected:=case mask when 0 then null when 32 then 20 when 33 then 20.8 when 6 then 20 when 39 then 21.6 when 255 then 24.8 end;
    -- Test against the actual configured baseline rather than changing live settings.
    if expected is not null then expected:=expected-20+(select fan_first_threshold_c from public.alarm_settings where house_id=house); end if;
    if (result->>'temp_c')::double precision is distinct from expected then raise exception 'Bad estimate for mask %: %',mask,result; end if;
    if result->>'volts' is not null then raise exception 'Estimated temperature must not have volts'; end if;
    if result->>'i2'<>'true' or result->>'i3'<>'true' or result->>'i4'<>'false' then raise exception 'Cistern sharing failed'; end if;
    if result#>>'{raw_payload,power_sources}'<>'1' then raise exception 'Main-board power mapping failed'; end if;
    if result#>>'{raw_payload,feed_chains}'<>'4369' then raise exception 'Shared four-level feed mapping failed'; end if;
  end loop;
  result:=private.normalize_field_io(jsonb_set(fixture,'{raw_payload,fan_feedback}','2'),house);
  if result->>'temp_c' is not null or result->>'sensor_fault'<>'true' then raise exception 'Inconsistent shared V2/V3 must be unknown'; end if;
  result:=private.normalize_field_io(jsonb_set(fixture,'{raw_payload,fan_feedback}','null'),house);
  if result->>'temp_c' is not null or result->>'sensor_fault'<>'true' then raise exception 'Missing expansion must be unknown'; end if;
  result:=private.normalize_field_io('{"temp_c":19.6,"raw_payload":{"io_profile":"expansion-fans-pads-power-v1"}}',house);
  if result->>'temp_c'<>'19.6' then raise exception 'Legacy data was changed'; end if;
end $$;
