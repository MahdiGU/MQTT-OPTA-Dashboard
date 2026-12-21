CREATE OR REPLACE FUNCTION private.observe_power_source(f uuid, h uuid, d text, source integer, at_time timestamp with time zone, email_enabled boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare st private.power_supply_state%rowtype; event uuid; new_code text; details jsonb;
begin
 insert into private.power_supply_state(farm_id,house_id,device_id) values(f,h,d) on conflict do nothing;
 select * into st from private.power_supply_state where farm_id=f and device_id=d for update;
 if st.last_at is not null and at_time<=st.last_at then return;end if;
 if source is null or source not in(1,2) then
  update private.power_supply_state set candidate_source=null,candidate_since=null,candidate_samples=0,last_at=at_time where farm_id=f and device_id=d;return;
 end if;
 if source is distinct from st.candidate_source or st.last_at is null or at_time-st.last_at>interval '30 seconds' then
  st.candidate_source:=source;st.candidate_since:=at_time;st.candidate_samples:=1;
 else st.candidate_samples:=st.candidate_samples+1;end if;
 if st.candidate_samples>=2 and at_time-st.candidate_since>=interval '5 seconds' then
  if st.last_source is not null and st.last_source<>source then
   details:=jsonb_build_object('from',case st.last_source when 1 then 'STEG' else 'generator' end,'to',case source when 1 then 'STEG' else 'generator' end,'confirmed_at',at_time);
   with closed as(update public.alarm_events set resolved_at=at_time where farm_id=f and device_id=d and code in('power_to_steg','power_to_generator') and resolved_at is null returning id)
    insert into public.alarm_audit(event_id,farm_id,action,occurred_at,detail) select id,f,'resolved',at_time,jsonb_build_object('reason','next_power_change') from closed;
   update public.alarm_deliveries ad set status='cancelled',lease_id=null,lease_until=null from public.alarm_events e where ad.event_id=e.id and e.farm_id=f and e.device_id=d and e.resolved_at is not null and ad.status in('pending','failed');
   new_code:=case source when 1 then 'power_to_steg' else 'power_to_generator' end;
   insert into public.alarm_events(farm_id,house_id,device_id,code,severity,detected_at,activated_at,repeat_seconds,email_fallback,evidence)
    values(f,h,d,new_code,'warning',st.candidate_since,at_time,86400,email_enabled,details) returning id into event;
   insert into public.alarm_audit(event_id,farm_id,action,occurred_at,detail) values(event,f,'activated',at_time,details);
   insert into public.alarm_deliveries(event_id,farm_id,user_id,channel,repeat_slot,created_at)
    select event,f,user_id,'push',0,at_time from public.farm_members where farm_id=f and role in('owner','admin','manager') on conflict do nothing;
  end if;
  st.last_source:=source;
 end if;
 update private.power_supply_state set last_source=st.last_source,candidate_source=st.candidate_source,candidate_since=st.candidate_since,
  candidate_samples=st.candidate_samples,last_at=at_time where farm_id=f and device_id=d;
end $function$;
