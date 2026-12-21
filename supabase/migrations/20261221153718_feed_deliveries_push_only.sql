alter table public.feed_stock_events drop constraint feed_stock_events_event_kind_check;
alter table public.feed_stock_events add constraint feed_stock_events_event_kind_check check(event_kind in('initial','refill','empty','delivery'));

create function public.record_feed_delivery(target_house uuid,silo_number integer,delivered_kg numeric,request_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg public.alarm_settings%rowtype; st public.feed_stock_state%rowtype; prior public.feed_stock_events%rowtype; current_kg numeric; today date:=(now() at time zone 'Etc/GMT-1')::date;
begin
 select * into cfg from public.alarm_settings where house_id=target_house;
 if auth.uid() is null or cfg.house_id is null or not private.has_farm_role(cfg.farm_id,array['owner','admin','manager']) then raise exception 'Feed delivery permission denied' using errcode='42501';end if;
 if silo_number is null or silo_number not in(1,2) or delivered_kg is null or not(delivered_kg>0 and delivered_kg<=cfg.silo_capacity_kg) or delivered_kg<>round(delivered_kg,3) or request_key is null then raise exception 'Enter valid delivered kilograms';end if;
 perform pg_advisory_xact_lock(hashtextextended(target_house::text,829));
 select * into prior from public.feed_stock_events where house_id=target_house and feed_stock_events.request_key=record_feed_delivery.request_key;
 if found then
  if prior.silo<>silo_number or prior.event_kind<>'delivery' or prior.quantity_kg<>delivered_kg then raise exception 'Feed delivery key reused';end if;
  return jsonb_build_object('id',prior.id,'delivered_kg',prior.quantity_kg);
 end if;
 perform private.apply_feed_daily(target_house,today-1);
 insert into public.feed_stock_state(house_id,farm_id,accounted_through) values(target_house,cfg.farm_id,today-1) on conflict do nothing;
 select * into st from public.feed_stock_state where house_id=target_house for update;
 current_kg:=coalesce(case silo_number when 1 then st.silo1_kg else st.silo2_kg end,0);
 if current_kg+delivered_kg>cfg.silo_capacity_kg then raise exception 'Delivery exceeds the 12.5-tonne silo capacity';end if;
 update public.feed_stock_state set silo1_kg=case when silo_number=1 then current_kg+delivered_kg else silo1_kg end,
  silo2_kg=case when silo_number=2 then current_kg+delivered_kg else silo2_kg end,accounted_through=greatest(accounted_through,today-1),updated_at=now() where house_id=target_house;
 insert into public.feed_stock_events(house_id,farm_id,silo,quantity_kg,event_kind,actor_id,request_key)
  values(target_house,cfg.farm_id,silo_number,delivered_kg,'delivery',auth.uid(),request_key) returning * into prior;
 update public.alarm_settings set silo1_full=case when silo_number=1 then true else silo1_full end,
  silo2_full=case when silo_number=2 then true else silo2_full end,updated_at=now() where house_id=target_house;
 return jsonb_build_object('id',prior.id,'delivered_kg',delivered_kg,'remaining_kg',current_kg+delivered_kg);
end $$;
revoke all on function public.record_feed_delivery(uuid,integer,numeric,uuid) from public,anon;
grant execute on function public.record_feed_delivery(uuid,integer,numeric,uuid) to authenticated;

create or replace function private.alarm_maintenance(reference_at timestamptz default now())
returns void language plpgsql security invoker set search_path='' as $$
begin
 insert into public.alarm_deliveries(event_id,farm_id,user_id,channel,repeat_slot,created_at)
 select e.id,e.farm_id,m.user_id,'push',0,reference_at from public.alarm_events e join public.farm_members m on m.farm_id=e.farm_id and m.role in('owner','admin','manager')
 where e.code in('power_to_steg','power_to_generator') and e.resolved_at is null and e.acknowledged_at is null and e.activated_at<=reference_at on conflict do nothing;
 update public.alarm_deliveries ad set status='cancelled',lease_id=null,lease_until=null from public.alarm_events e where ad.event_id=e.id and ad.status in('pending','failed')
 and (ad.channel='email' or e.code not in('power_to_steg','power_to_generator') or e.resolved_at is not null or not exists(select 1 from public.farm_members m where m.farm_id=ad.farm_id and m.user_id=ad.user_id and m.role in('owner','admin','manager')));
end $$;
update public.alarm_events set email_fallback=false where code in('power_to_steg','power_to_generator');
update public.alarm_deliveries set status='cancelled',lease_id=null,lease_until=null where channel='email' and status in('pending','failed');
notify pgrst, 'reload schema';
CREATE OR REPLACE FUNCTION public.configure_monitoring(target_house uuid, first_threshold double precision, silo1 boolean, silo2 boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;
CREATE OR REPLACE FUNCTION private.evaluate_alarm_sample()
 RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
declare source_at timestamptz; power integer;
begin
 source_at:=coalesce(new.captured_at,new.recorded_at);
 if new.replay or new.identity_mismatch or source_at<new.received_at-interval '30 seconds' or source_at>new.received_at+interval '30 seconds' then return new;end if;
 if jsonb_typeof(new.raw_payload->'power_sources')='number' and (new.raw_payload->>'power_sources') ~ '^[0-3]$' then power:=(new.raw_payload->>'power_sources')::int;end if;
 perform private.observe_power_source(new.farm_id,new.house_id,new.device_id,power,source_at,false);
 return new;
end $$;
