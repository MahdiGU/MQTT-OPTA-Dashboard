-- Every fixture and write rolls back; no live stock or notification is changed.
begin;
do $$
declare f uuid:=gen_random_uuid();h uuid:=gen_random_uuid();u uuid;k uuid:=gen_random_uuid();r jsonb;before_count bigint;
begin
 select user_id into u from public.farm_members where role='owner' limit 1;
 if u is null then raise exception 'Test owner unavailable';end if;
 insert into public.farms(id,slug,name) values(f,'combined-test-'||f,'Transactional combined delivery test');
 insert into public.poultry_houses(id,farm_id,slug,name) values(h,f,'test-house','Transactional house');
 insert into public.farm_members(farm_id,user_id,role) values(f,u,'manager');
 insert into public.alarm_settings(house_id,farm_id) values(h,f);
 if (select silo_capacity_kg from public.alarm_settings where house_id=h)<>15000 then raise exception 'Default capacity is not 15 tonnes';end if;
 insert into public.flock_settings(farm_id,chicken_count,updated_by) values(f,1000,u);
 insert into public.feed_stock_state(house_id,farm_id,silo1_kg,silo2_kg,accounted_through) values(h,f,13000,8000,(now() at time zone 'Etc/GMT-1')::date-1);
 perform set_config('request.jwt.claim.sub',u::text,true);
 r:=public.record_combined_feed_delivery(h,4000,k);
 if (r->>'silo1_added_kg')::numeric<>2000 or (r->>'silo2_added_kg')::numeric<>2000 then raise exception 'S1-first overflow split failed';end if;
 if (select silo1_kg<>15000 or silo2_kg<>10000 from public.feed_stock_state where house_id=h) then raise exception 'Incorrect combined balances';end if;
 perform public.record_combined_feed_delivery(h,4000,k);
 if (select count(*) from public.feed_delivery_batches where house_id=h)<>1 or (select count(*) from public.feed_stock_events where house_id=h)<>2 then raise exception 'Retry duplicated delivery';end if;
 begin perform public.record_combined_feed_delivery(h,4001,k);raise exception 'Changed-key amount accepted';exception when raise_exception then if sqlerrm<>'Feed delivery key reused' then raise;end if;end;
 begin perform public.record_feed_delivery(h,1,4000,k);raise exception 'Legacy API reused combined key';exception when raise_exception then if sqlerrm<>'Feed delivery key reused' then raise;end if;end;
 begin perform public.record_combined_feed_delivery(h,5001,gen_random_uuid());raise exception 'Over-capacity delivery accepted';exception when raise_exception then if sqlerrm<>'Delivery exceeds available combined silo capacity' then raise;end if;end;
 if (select count(*) from public.feed_delivery_batches where house_id=h)<>1 then raise exception 'Failed delivery left a receipt';end if;
 perform public.record_combined_feed_delivery(h,5000,gen_random_uuid());
 if (select silo1_kg<>15000 or silo2_kg<>15000 from public.feed_stock_state where house_id=h) then raise exception 'S2-only remainder failed';end if;
 r:=public.read_feed_inventory(h);
 if (r->>'capacity_per_silo_kg')::numeric<>15000 or r->>'delivery_policy'<>'silo1_first' or r->>'draw_policy'<>'equal' then raise exception 'Read contract or unchanged consumption policy failed';end if;
 if jsonb_array_length(r->'recent_deliveries')<>2 then raise exception 'Split events appear as duplicate receipts';end if;
 -- Opening reference: explicitly unknown stocks are initialized by the first combined entry.
 update public.feed_stock_state set silo1_kg=null,silo2_kg=null where house_id=h;
 r:=public.record_combined_feed_delivery(h,20000,gen_random_uuid());
 if (r->>'silo1_added_kg')::numeric<>15000 or (r->>'silo2_added_kg')::numeric<>5000 or r->'silo1_before_kg'<>'null'::jsonb then raise exception 'Opening reference failed';end if;
 -- Existing daily accounting still takes equal shares, independently of delivery order.
 update public.feed_stock_state set accounted_through=(now() at time zone 'Etc/GMT-1')::date-2 where house_id=h;
 perform private.apply_feed_daily(h);
 if (select silo1_kg<>14940 or silo2_kg<>4940 from public.feed_stock_state where house_id=h) then raise exception 'Daily consumption policy changed';end if;
 before_count:=(select count(*) from public.feed_delivery_batches where house_id=h);
 update public.farm_members set role='viewer' where farm_id=f and user_id=u;
 begin perform public.record_combined_feed_delivery(h,1,gen_random_uuid());raise exception 'Viewer write accepted';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 begin perform public.record_combined_feed_delivery(h,1,gen_random_uuid());raise exception 'Nonmember write accepted';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','',true);
 begin perform public.record_combined_feed_delivery(h,1,gen_random_uuid());raise exception 'Anonymous write accepted';exception when insufficient_privilege then null;end;
 if (select count(*) from public.feed_delivery_batches where house_id=h)<>before_count then raise exception 'Rejected write changed ledger';end if;
 if has_function_privilege('anon','public.record_combined_feed_delivery(uuid,numeric,uuid)','EXECUTE') or has_table_privilege('authenticated','public.feed_delivery_batches','INSERT') then raise exception 'API grants are too broad';end if;
 if (select prosecdef from pg_proc where oid='public.record_combined_feed_delivery(uuid,numeric,uuid)'::regprocedure) then raise exception 'Public wrapper should use caller privileges';end if;
 update public.farm_members set role='manager' where farm_id=f and user_id=u;
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform set_config('test.combined_feed_house',h::text,true);
end $$;
-- Exercise the same invoker/RLS permissions used by a signed-in phone.
set local role authenticated;
do $$ declare r jsonb;h uuid:=current_setting('test.combined_feed_house')::uuid;begin
 r:=public.record_combined_feed_delivery(h,1,gen_random_uuid());
 if (r->>'total_kg')::numeric<>1 then raise exception 'Authenticated manager delivery failed';end if;
 r:=public.read_feed_inventory(h);
 if (r->>'capacity_per_silo_kg')::numeric<>15000 or jsonb_array_length(r->'recent_deliveries')<>4 then raise exception 'Authenticated inventory/RLS read failed';end if;
end $$;
rollback;
select 'PASS: 15-t defaults, S1-first allocation, capacity limits, atomic receipts, retry keys, opening reference, unchanged daily draw, role denial and grants' as result;
