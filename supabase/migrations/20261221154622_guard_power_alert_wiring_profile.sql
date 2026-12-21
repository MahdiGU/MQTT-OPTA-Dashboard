CREATE OR REPLACE FUNCTION private.evaluate_alarm_sample()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare source_at timestamptz; power integer;
begin
 if coalesce(new.raw_payload->>'io_profile','') not in ('field-io-v2','field-io-v3') then return new;end if;
 source_at:=coalesce(new.captured_at,new.recorded_at);
 if new.replay or new.identity_mismatch or source_at<new.received_at-interval '30 seconds' or source_at>new.received_at+interval '30 seconds' then return new;end if;
 if jsonb_typeof(new.raw_payload->'power_sources')='number' and (new.raw_payload->>'power_sources') ~ '^[0-3]$' then power:=(new.raw_payload->>'power_sources')::int;end if;
 perform private.observe_power_source(new.farm_id,new.house_id,new.device_id,power,source_at,false);
 return new;
end $function$;
