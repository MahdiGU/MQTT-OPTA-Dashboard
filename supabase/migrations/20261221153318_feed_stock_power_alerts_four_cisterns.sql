set local lock_timeout='5s';
set local statement_timeout='30s';
alter table public.alarm_settings add column if not exists enabled_alerts text not null default 'power_change_only' check(enabled_alerts='power_change_only');
alter table public.alarm_settings add column if not exists silo_capacity_kg numeric(12,3) not null default 12500 check(silo_capacity_kg>0 and silo_capacity_kg<=100000);
alter table public.alarm_settings add column if not exists feed_g_per_bird numeric(8,3) not null default 120 check(feed_g_per_bird=120);
alter table public.alarm_settings add column if not exists feed_draw_policy text not null default 'equal' check(feed_draw_policy in ('equal','silo1_first'));

create table public.feed_stock_state(
 house_id uuid primary key references public.poultry_houses(id),farm_id uuid not null references public.farms(id),
 silo1_kg numeric(12,3) check(silo1_kg>=0),silo2_kg numeric(12,3) check(silo2_kg>=0),
 accounted_through date not null,updated_at timestamptz not null default now()
);
create index feed_stock_state_farm_idx on public.feed_stock_state(farm_id);
create table public.feed_stock_events(
 id uuid primary key default gen_random_uuid(),house_id uuid not null references public.poultry_houses(id),farm_id uuid not null references public.farms(id),
 silo smallint not null check(silo in (1,2)),quantity_kg numeric(12,3) not null check(quantity_kg>=0),
 event_kind text not null check(event_kind in ('refill','empty','initial')),created_at timestamptz not null default now(),
 actor_id uuid references auth.users(id),request_key uuid not null,unique(house_id,request_key)
);
create index feed_stock_events_farm_idx on public.feed_stock_events(farm_id);
create index feed_stock_events_house_idx on public.feed_stock_events(house_id,created_at desc);
create index feed_stock_events_actor_idx on public.feed_stock_events(actor_id);
create table public.feed_daily_usage(
 house_id uuid not null references public.poultry_houses(id),farm_id uuid not null references public.farms(id),usage_date date not null,
 flock_count integer not null check(flock_count>=0),demand_kg numeric(12,3) not null check(demand_kg>=0),
 consumed_kg numeric(12,3) not null check(consumed_kg>=0),shortfall_kg numeric(12,3) not null check(shortfall_kg>=0),
 silo1_after_kg numeric(12,3) not null check(silo1_after_kg>=0),silo2_after_kg numeric(12,3) not null check(silo2_after_kg>=0),
 created_at timestamptz not null default now(),primary key(house_id,usage_date)
);
create index feed_daily_usage_farm_idx on public.feed_daily_usage(farm_id);
alter table public.feed_stock_state enable row level security;
alter table public.feed_stock_events enable row level security;
alter table public.feed_daily_usage enable row level security;
revoke all on public.feed_stock_state,public.feed_stock_events,public.feed_daily_usage from public,anon,authenticated;
grant select on public.feed_stock_state,public.feed_stock_events,public.feed_daily_usage to authenticated;
create policy feed_stock_state_read on public.feed_stock_state for select to authenticated using(private.is_farm_member(farm_id));
create policy feed_stock_events_read on public.feed_stock_events for select to authenticated using(private.is_farm_member(farm_id));
create policy feed_daily_usage_read on public.feed_daily_usage for select to authenticated using(private.is_farm_member(farm_id));

create function private.feed_after_consumption(s1 numeric,s2 numeric,demand numeric,draw_policy text)
returns numeric[] language plpgsql immutable security invoker set search_path='' as $$
declare total numeric; take1 numeric; take2 numeric; remaining numeric;
begin
 if s1 is null or s2 is null then return array[null::numeric,null::numeric]; end if;
 if least(s1,s2,demand)<0 then raise exception 'Negative feed calculation'; end if;
 total:=least(s1+s2,demand);
 if draw_policy='silo1_first' then take1:=least(s1,total);take2:=total-take1;
 else
  take1:=least(s1,total/2);take2:=least(s2,total/2);remaining:=total-take1-take2;
  if remaining>0 then
   if s1>take1 then take1:=take1+remaining;else take2:=take2+remaining;end if;
  end if;
 end if;
 return array[greatest(0,s1-take1),greatest(0,s2-take2)];
end $$;
revoke all on function private.feed_after_consumption(numeric,numeric,numeric,text) from public,anon,authenticated;

create function private.apply_feed_daily(target_house uuid default null,through_day date default ((now() at time zone 'Etc/GMT-1')::date-1))
returns void language plpgsql security invoker set search_path='' as $$
declare st public.feed_stock_state%rowtype; cfg public.alarm_settings%rowtype; d date; birds bigint; demand numeric; after_kg numeric[]; before_kg numeric;
begin
 if through_day >= (now() at time zone 'Etc/GMT-1')::date then raise exception 'Only completed GMT+1 days may be consumed';end if;
 for st in select * from public.feed_stock_state where (target_house is null or house_id=target_house) for update loop
  if st.silo1_kg is null or st.silo2_kg is null then continue;end if;
  select * into cfg from public.alarm_settings where house_id=st.house_id;
  d:=st.accounted_through+1;
  while d<=through_day loop
   select f.chicken_count+coalesce((select sum(p.mortality) from public.daily_production p where p.farm_id=st.farm_id and p.production_date>d),0)
    -coalesce((select sum(a.delta) from public.flock_adjustments a where a.farm_id=st.farm_id and a.effective_date>d),0)
    into birds from public.flock_settings f where f.farm_id=st.farm_id;
   if birds is null or birds<0 or birds>2147483647 then exit;end if;
   demand:=round(birds*cfg.feed_g_per_bird/1000,3);before_kg:=st.silo1_kg+st.silo2_kg;
   after_kg:=private.feed_after_consumption(st.silo1_kg,st.silo2_kg,demand,cfg.feed_draw_policy);
   insert into public.feed_daily_usage(house_id,farm_id,usage_date,flock_count,demand_kg,consumed_kg,shortfall_kg,silo1_after_kg,silo2_after_kg)
    values(st.house_id,st.farm_id,d,birds,demand,least(before_kg,demand),greatest(0,demand-before_kg),after_kg[1],after_kg[2]);
   st.silo1_kg:=after_kg[1];st.silo2_kg:=after_kg[2];st.accounted_through:=d;d:=d+1;
  end loop;
  update public.feed_stock_state set silo1_kg=st.silo1_kg,silo2_kg=st.silo2_kg,accounted_through=st.accounted_through,updated_at=now() where house_id=st.house_id;
 end loop;
end $$;
revoke all on function private.apply_feed_daily(uuid,date) from public,anon,authenticated;

create function public.record_feed_reference(target_house uuid,silo_number integer,make_full boolean,request_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg public.alarm_settings%rowtype; prior public.feed_stock_events%rowtype; qty numeric; today date:=(now() at time zone 'Etc/GMT-1')::date;
begin
 select * into cfg from public.alarm_settings where house_id=target_house;
 if auth.uid() is null or cfg.house_id is null or not private.has_farm_role(cfg.farm_id,array['owner','admin','manager']) then raise exception 'Feed stock permission denied' using errcode='42501';end if;
 if silo_number not in(1,2) or make_full is null or request_key is null then raise exception 'Invalid silo reference';end if;
 perform pg_advisory_xact_lock(hashtextextended(target_house::text,829));
 select * into prior from public.feed_stock_events where house_id=target_house and feed_stock_events.request_key=record_feed_reference.request_key;
 if found then
  if prior.silo<>silo_number or (prior.event_kind='refill')<>make_full then raise exception 'Feed request key reused';end if;
  return jsonb_build_object('id',prior.id,'quantity_kg',prior.quantity_kg);
 end if;
 perform private.apply_feed_daily(target_house,today-1);
 qty:=case when make_full then cfg.silo_capacity_kg else 0 end;
 insert into public.feed_stock_state(house_id,farm_id,accounted_through) values(target_house,cfg.farm_id,today-1) on conflict do nothing;
 update public.feed_stock_state set silo1_kg=case when silo_number=1 then qty else silo1_kg end,
  silo2_kg=case when silo_number=2 then qty else silo2_kg end,accounted_through=greatest(accounted_through,today-1),updated_at=now() where house_id=target_house;
 insert into public.feed_stock_events(house_id,farm_id,silo,quantity_kg,event_kind,actor_id,request_key)
  values(target_house,cfg.farm_id,silo_number,qty,case when make_full then 'refill' else 'empty' end,auth.uid(),request_key) returning * into prior;
 update public.alarm_settings set silo1_full=case when silo_number=1 then make_full else silo1_full end,
  silo2_full=case when silo_number=2 then make_full else silo2_full end,updated_at=now() where house_id=target_house;
 return jsonb_build_object('id',prior.id,'quantity_kg',qty);
end $$;
revoke all on function public.record_feed_reference(uuid,integer,boolean,uuid) from public,anon;
grant execute on function public.record_feed_reference(uuid,integer,boolean,uuid) to authenticated;

create function public.read_feed_inventory(target_house uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare cfg public.alarm_settings%rowtype; st public.feed_stock_state%rowtype; birds integer; demand numeric;
begin
 select * into cfg from public.alarm_settings where house_id=target_house;
 if auth.uid() is null or cfg.house_id is null or not private.is_farm_member(cfg.farm_id) then raise exception 'Feed stock access denied' using errcode='42501';end if;
 select * into st from public.feed_stock_state where house_id=target_house;
 select chicken_count into birds from public.flock_settings where farm_id=cfg.farm_id;
 demand:=round(birds*cfg.feed_g_per_bird/1000,3);
 return jsonb_build_object('capacity_per_silo_kg',cfg.silo_capacity_kg,'grams_per_bird',cfg.feed_g_per_bird,'draw_policy',cfg.feed_draw_policy,
  'silos_kg',jsonb_build_array(st.silo1_kg,st.silo2_kg),'configured',st.silo1_kg is not null and st.silo2_kg is not null,
  'total_kg',st.silo1_kg+st.silo2_kg,'flock',birds,'daily_demand_kg',demand,
  'days_remaining',case when demand>0 then round((st.silo1_kg+st.silo2_kg)/demand,1) else null end,
  'accounted_through',st.accounted_through,'updated_at',st.updated_at,
  'recent_usage',coalesce((select jsonb_agg(to_jsonb(q)) from(select usage_date,flock_count,demand_kg,consumed_kg,shortfall_kg,silo1_after_kg,silo2_after_kg from public.feed_daily_usage where house_id=target_house order by usage_date desc limit 14) q),'[]'::jsonb));
end $$;
revoke all on function public.read_feed_inventory(uuid) from public,anon;
grant execute on function public.read_feed_inventory(uuid) to authenticated;
select cron.schedule('elmajd-feed-daily','2 23 * * *','select private.apply_feed_daily();');
create table private.power_supply_state(
 farm_id uuid not null,house_id uuid not null,device_id text not null,last_source integer check(last_source in(1,2)),
 candidate_source integer,candidate_since timestamptz,candidate_samples integer not null default 0,last_at timestamptz,
 primary key(farm_id,device_id)
);
alter table private.power_supply_state enable row level security;
revoke all on private.power_supply_state from public,anon,authenticated;

create function private.observe_power_source(f uuid,h uuid,d text,source integer,at_time timestamptz,email_enabled boolean default true)
returns void language plpgsql security invoker set search_path='' as $$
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
    select event,f,user_id,'push',0,at_time from public.farm_members where farm_id=f and role in('owner','admin','manager');
  end if;
  st.last_source:=source;
 end if;
 update private.power_supply_state set last_source=st.last_source,candidate_source=st.candidate_source,candidate_since=st.candidate_since,
  candidate_samples=st.candidate_samples,last_at=at_time where farm_id=f and device_id=d;
end $$;
revoke all on function private.observe_power_source(uuid,uuid,text,integer,timestamptz,boolean) from public,anon,authenticated;

create or replace function private.evaluate_alarm_sample()
returns trigger language plpgsql security invoker set search_path='' as $$
declare source_at timestamptz; power integer;
begin
 source_at:=coalesce(new.captured_at,new.recorded_at);
 if new.replay or new.identity_mismatch or source_at<new.received_at-interval '30 seconds' or source_at>new.received_at+interval '30 seconds' then return new;end if;
 if jsonb_typeof(new.raw_payload->'power_sources')='number' and (new.raw_payload->>'power_sources') ~ '^[0-3]$' then power:=(new.raw_payload->>'power_sources')::int;end if;
 perform private.observe_power_source(new.farm_id,new.house_id,new.device_id,power,source_at,true);
 return new;
end $$;

create or replace function private.alarm_maintenance(reference_at timestamptz default now())
returns void language plpgsql security invoker set search_path='' as $$
begin
 -- Power changes are notifications, not repeating equipment-condition alarms.
 insert into public.alarm_deliveries(event_id,farm_id,user_id,channel,repeat_slot,created_at)
 select e.id,e.farm_id,m.user_id,'push',0,reference_at from public.alarm_events e join public.farm_members m on m.farm_id=e.farm_id and m.role in('owner','admin','manager')
 where e.code in('power_to_steg','power_to_generator') and e.resolved_at is null and e.acknowledged_at is null and e.activated_at<=reference_at on conflict do nothing;
 insert into public.alarm_deliveries(event_id,farm_id,user_id,channel,repeat_slot,created_at)
 select e.id,e.farm_id,m.user_id,'email',0,reference_at from public.alarm_events e join public.farm_members m on m.farm_id=e.farm_id and m.role in('owner','admin','manager')
 where e.code in('power_to_steg','power_to_generator') and e.resolved_at is null and e.acknowledged_at is null and e.email_fallback and e.activated_at<=reference_at-interval '10 minutes' on conflict do nothing;
 update public.alarm_deliveries ad set status='cancelled',lease_id=null,lease_until=null from public.alarm_events e where ad.event_id=e.id and ad.status in('pending','failed')
 and (e.code not in('power_to_steg','power_to_generator') or e.resolved_at is not null or not exists(select 1 from public.farm_members m where m.farm_id=ad.farm_id and m.user_id=ad.user_id and m.role in('owner','admin','manager')));
end $$;

-- Preserve historical records while closing and cancelling the removed alert types.
with closed as(update public.alarm_events set resolved_at=now(),evidence=evidence||jsonb_build_object('closed_reason','owner_disabled_equipment_alerts')
 where code not in('power_to_steg','power_to_generator') and resolved_at is null returning id,farm_id)
 insert into public.alarm_audit(event_id,farm_id,action,occurred_at,detail) select id,farm_id,'resolved',now(),jsonb_build_object('reason','owner_disabled_equipment_alerts') from closed;
update public.alarm_deliveries ad set status='cancelled',lease_id=null,lease_until=null from public.alarm_events e where ad.event_id=e.id and e.code not in('power_to_steg','power_to_generator') and ad.status in('pending','failed');
CREATE OR REPLACE FUNCTION private.normalize_field_io(sample jsonb, target_house uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare raw jsonb:=sample->'raw_payload'; cfg public.alarm_settings%rowtype;
  fans integer; cistern integer; pads integer; stages integer:=0; temp double precision; first_c double precision:=20;
  feed integer:=0; powers integer:=0; i integer; j integer;
begin
  if coalesce(raw->>'io_profile','') not in ('field-io-v2','field-io-v3') then return sample; end if;
  select * into cfg from public.alarm_settings where house_id=target_house;
  first_c:=coalesce(cfg.fan_first_threshold_c,20);
  if jsonb_typeof(raw->'fan_feedback')='number' and (raw->>'fan_feedback') ~ '^[0-9]{1,3}$' then
    fans:=(raw->>'fan_feedback')::int;
    if fans>255 or ((fans>>1)&1)<>((fans>>2)&1) then fans:=null; end if;
  end if;
  if jsonb_typeof(raw->'cistern_feedback')='number' and (raw->>'cistern_feedback') ~ '^(?:[0-9]|1[0-5])$' then cistern:=(raw->>'cistern_feedback')::int; end if;
  if raw->>'io_profile'='field-io-v2' and cistern>7 then cistern:=null; end if;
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
end $function$;

-- Initialize only previously untracked houses from the explicitly saved manual states.
with seeded as (insert into public.feed_stock_state(house_id,farm_id,silo1_kg,silo2_kg,accounted_through)
 select house_id,farm_id,case silo1_full when true then silo_capacity_kg when false then 0 else null end,
 case silo2_full when true then silo_capacity_kg when false then 0 else null end,(now() at time zone 'Etc/GMT-1')::date-1 from public.alarm_settings
 on conflict do nothing returning *)
 insert into public.feed_stock_events(house_id,farm_id,silo,quantity_kg,event_kind,request_key)
 select house_id,farm_id,n,case n when 1 then silo1_kg else silo2_kg end,'initial',gen_random_uuid()
 from seeded cross join (values(1),(2)) v(n) where case n when 1 then silo1_kg else silo2_kg end is not null;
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
  if silo1 is not null and silo1 is distinct from prior.silo1_full then perform public.record_feed_reference(target_house,1,silo1,gen_random_uuid()); end if;
  if silo2 is not null and silo2 is distinct from prior.silo2_full then perform public.record_feed_reference(target_house,2,silo2,gen_random_uuid()); end if;
  update private.alarm_condition_state s set breach_since=null,recovery_since=null,breach_samples=0,recovery_samples=0
    from public.devices d where d.house_id=target_house and s.farm_id=d.farm_id and s.device_id=d.mqtt_client_id;
end $function$;

