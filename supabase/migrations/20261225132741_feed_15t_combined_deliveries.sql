set local lock_timeout='5s';
set local statement_timeout='30s';

-- Capacity is configuration, not stock: never turn the old 12.5-t reference into 15 t.
do $$ begin
 if exists(select 1 from public.feed_stock_state where silo1_kg>15000 or silo2_kg>15000) then
  raise exception 'Existing stock exceeds the requested 15-tonne silo capacity';
 end if;
end $$;
alter table public.alarm_settings alter column silo_capacity_kg set default 15000;
update public.alarm_settings set silo_capacity_kg=15000,updated_at=now() where silo_capacity_kg<>15000;

create table public.feed_delivery_batches(
 id uuid primary key default gen_random_uuid(),
 house_id uuid not null references public.poultry_houses(id),
 farm_id uuid not null references public.farms(id),
 request_key uuid not null,
 total_kg numeric(12,3) not null check(total_kg>0),
 silo1_added_kg numeric(12,3) not null check(silo1_added_kg>=0),
 silo2_added_kg numeric(12,3) not null check(silo2_added_kg>=0),
 silo1_before_kg numeric(12,3) check(silo1_before_kg>=0),
 silo2_before_kg numeric(12,3) check(silo2_before_kg>=0),
 silo1_after_kg numeric(12,3) not null check(silo1_after_kg>=0),
 silo2_after_kg numeric(12,3) not null check(silo2_after_kg>=0),
 actor_id uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 unique(house_id,request_key),
 check(total_kg=silo1_added_kg+silo2_added_kg)
);
create index feed_delivery_batches_house_time_idx on public.feed_delivery_batches(house_id,created_at desc);
create index feed_delivery_batches_farm_idx on public.feed_delivery_batches(farm_id);
create index feed_delivery_batches_actor_idx on public.feed_delivery_batches(actor_id);
alter table public.feed_delivery_batches enable row level security;
revoke all on public.feed_delivery_batches from public,anon,authenticated;
grant select on public.feed_delivery_batches to authenticated;
create policy feed_delivery_batches_read on public.feed_delivery_batches for select to authenticated using(private.is_farm_member(farm_id));
alter table public.feed_stock_events add column delivery_id uuid references public.feed_delivery_batches(id);
create index feed_stock_events_delivery_idx on public.feed_stock_events(delivery_id);

create function public.record_combined_feed_delivery(target_house uuid,delivered_kg numeric,request_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg public.alarm_settings%rowtype;st public.feed_stock_state%rowtype;b public.feed_delivery_batches%rowtype;
 s1 numeric;s2 numeric;add1 numeric;add2 numeric;today date:=(now() at time zone 'Etc/GMT-1')::date;
begin
 select * into cfg from public.alarm_settings where house_id=target_house;
 if auth.uid() is null or cfg.house_id is null or not private.has_farm_role(cfg.farm_id,array['owner','admin','manager']) then
  raise exception 'Feed delivery permission denied' using errcode='42501';
 end if;
 if delivered_kg is null or not(delivered_kg>0 and delivered_kg<=2*cfg.silo_capacity_kg) or delivered_kg<>round(delivered_kg,3) or request_key is null then
  raise exception 'Enter valid delivered kilograms';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(target_house::text,829));
 select * into b from public.feed_delivery_batches where house_id=target_house and feed_delivery_batches.request_key=record_combined_feed_delivery.request_key;
 if found then
  if b.total_kg<>delivered_kg then raise exception 'Feed delivery key reused';end if;
  return to_jsonb(b);
 end if;
 if exists(select 1 from public.feed_stock_events where house_id=target_house and feed_stock_events.request_key=record_combined_feed_delivery.request_key) then
  raise exception 'Feed delivery key reused';
 end if;
 perform private.apply_feed_daily(target_house,today-1);
 insert into public.feed_stock_state(house_id,farm_id,accounted_through) values(target_house,cfg.farm_id,today-1) on conflict do nothing;
 select * into st from public.feed_stock_state where house_id=target_house for update;
 s1:=coalesce(st.silo1_kg,0);s2:=coalesce(st.silo2_kg,0);
 if s1>cfg.silo_capacity_kg or s2>cfg.silo_capacity_kg or delivered_kg>2*cfg.silo_capacity_kg-s1-s2 then
  raise exception 'Delivery exceeds available combined silo capacity';
 end if;
 -- Confirmed delivery policy: fill S1 first; only the remainder goes into S2.
 add1:=least(delivered_kg,cfg.silo_capacity_kg-s1);add2:=delivered_kg-add1;
 insert into public.feed_delivery_batches(house_id,farm_id,request_key,total_kg,silo1_added_kg,silo2_added_kg,
  silo1_before_kg,silo2_before_kg,silo1_after_kg,silo2_after_kg,actor_id)
 values(target_house,cfg.farm_id,request_key,delivered_kg,add1,add2,st.silo1_kg,st.silo2_kg,s1+add1,s2+add2,auth.uid()) returning * into b;
 update public.feed_stock_state set silo1_kg=s1+add1,silo2_kg=s2+add2,
  accounted_through=greatest(accounted_through,today-1),updated_at=now() where house_id=target_house;
 insert into public.feed_stock_events(house_id,farm_id,silo,quantity_kg,event_kind,actor_id,request_key,delivery_id)
 select target_house,cfg.farm_id,n,amount,'delivery',auth.uid(),gen_random_uuid(),b.id from(values(1,add1),(2,add2)) q(n,amount) where amount>0;
 update public.alarm_settings set silo1_full=s1+add1>0,silo2_full=s2+add2>0,updated_at=now() where house_id=target_house;
 return to_jsonb(b);
end $$;
revoke all on function public.record_combined_feed_delivery(uuid,numeric,uuid) from public,anon;
grant execute on function public.record_combined_feed_delivery(uuid,numeric,uuid) to authenticated;

-- Existing clients can still submit an individual delivery, with the new capacity.
create or replace function public.record_feed_delivery(target_house uuid,silo_number integer,delivered_kg numeric,request_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg public.alarm_settings%rowtype;st public.feed_stock_state%rowtype;prior public.feed_stock_events%rowtype;current_kg numeric;today date:=(now() at time zone 'Etc/GMT-1')::date;
begin
 select * into cfg from public.alarm_settings where house_id=target_house;
 if auth.uid() is null or cfg.house_id is null or not private.has_farm_role(cfg.farm_id,array['owner','admin','manager']) then raise exception 'Feed delivery permission denied' using errcode='42501';end if;
 if silo_number is null or silo_number not in(1,2) or delivered_kg is null or not(delivered_kg>0 and delivered_kg<=cfg.silo_capacity_kg) or delivered_kg<>round(delivered_kg,3) or request_key is null then raise exception 'Enter valid delivered kilograms';end if;
 perform pg_advisory_xact_lock(hashtextextended(target_house::text,829));
 if exists(select 1 from public.feed_delivery_batches where house_id=target_house and feed_delivery_batches.request_key=record_feed_delivery.request_key) then raise exception 'Feed delivery key reused';end if;
 select * into prior from public.feed_stock_events where house_id=target_house and feed_stock_events.request_key=record_feed_delivery.request_key;
 if found then
  if prior.silo<>silo_number or prior.event_kind<>'delivery' or prior.quantity_kg<>delivered_kg then raise exception 'Feed delivery key reused';end if;
  return jsonb_build_object('id',prior.id,'delivered_kg',prior.quantity_kg);
 end if;
 perform private.apply_feed_daily(target_house,today-1);
 insert into public.feed_stock_state(house_id,farm_id,accounted_through) values(target_house,cfg.farm_id,today-1) on conflict do nothing;
 select * into st from public.feed_stock_state where house_id=target_house for update;
 current_kg:=coalesce(case silo_number when 1 then st.silo1_kg else st.silo2_kg end,0);
 if current_kg+delivered_kg>cfg.silo_capacity_kg then raise exception 'Delivery exceeds the 15-tonne silo capacity';end if;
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

create or replace function public.read_feed_inventory(target_house uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare cfg public.alarm_settings%rowtype;st public.feed_stock_state%rowtype;birds integer;demand numeric;
begin
 select * into cfg from public.alarm_settings where house_id=target_house;
 if auth.uid() is null or cfg.house_id is null or not private.is_farm_member(cfg.farm_id) then raise exception 'Feed stock access denied' using errcode='42501';end if;
 select * into st from public.feed_stock_state where house_id=target_house;
 select chicken_count into birds from public.flock_settings where farm_id=cfg.farm_id;
 demand:=round(birds*cfg.feed_g_per_bird/1000,3);
 return jsonb_build_object('capacity_per_silo_kg',cfg.silo_capacity_kg,'grams_per_bird',cfg.feed_g_per_bird,'draw_policy',cfg.feed_draw_policy,'delivery_policy','silo1_first',
  'silos_kg',jsonb_build_array(st.silo1_kg,st.silo2_kg),'configured',st.silo1_kg is not null and st.silo2_kg is not null,
  'total_kg',st.silo1_kg+st.silo2_kg,'flock',birds,'daily_demand_kg',demand,
  'days_remaining',case when demand>0 then round((st.silo1_kg+st.silo2_kg)/demand,1) else null end,
  'accounted_through',st.accounted_through,'updated_at',st.updated_at,
  'recent_deliveries',coalesce((select jsonb_agg(to_jsonb(q)) from(
   select * from(
    select id,created_at,total_kg,silo1_added_kg,silo2_added_kg from public.feed_delivery_batches where house_id=target_house
    union all
    select id,created_at,quantity_kg,case when silo=1 then quantity_kg else 0 end,case when silo=2 then quantity_kg else 0 end
     from public.feed_stock_events where house_id=target_house and event_kind='delivery' and delivery_id is null
   ) d order by created_at desc,id desc limit 10
  ) q),'[]'::jsonb),
  'recent_usage',coalesce((select jsonb_agg(to_jsonb(q)) from(select usage_date,flock_count,demand_kg,consumed_kg,shortfall_kg,silo1_after_kg,silo2_after_kg from public.feed_daily_usage where house_id=target_house order by usage_date desc limit 14) q),'[]'::jsonb));
end $$;
revoke all on function public.read_feed_inventory(uuid) from public,anon;
grant execute on function public.read_feed_inventory(uuid) to authenticated;
notify pgrst,'reload schema';
