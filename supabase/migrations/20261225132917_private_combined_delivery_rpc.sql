-- Keep elevated stock mutation outside the exposed API schema. The private function
-- retains the auth.uid(), current farm-role, amount and idempotency checks.
alter function public.record_combined_feed_delivery(uuid,numeric,uuid) set schema private;
revoke all on function private.record_combined_feed_delivery(uuid,numeric,uuid) from public,anon;
grant execute on function private.record_combined_feed_delivery(uuid,numeric,uuid) to authenticated;
create function public.record_combined_feed_delivery(target_house uuid,delivered_kg numeric,request_key uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select private.record_combined_feed_delivery(target_house,delivered_kg,request_key);
$$;
revoke all on function public.record_combined_feed_delivery(uuid,numeric,uuid) from public,anon;
grant execute on function public.record_combined_feed_delivery(uuid,numeric,uuid) to authenticated;
notify pgrst,'reload schema';
