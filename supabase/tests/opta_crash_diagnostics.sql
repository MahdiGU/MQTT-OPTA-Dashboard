-- Run with the SQL editor / migration-owner role. All fixtures roll back.
begin;
do $$
declare f uuid; h uuid; d text; sample jsonb; normalized jsonb; result jsonb;
  before_count bigint; after_count bigint; member_id uuid;
begin
  select farm_id,house_id,mqtt_client_id into f,h,d from public.devices where enabled order by created_at limit 1;
  if f is null then raise exception 'An existing pilot device is required'; end if;
  select count(*) into before_count from public.device_crash_reports;
  sample:=jsonb_build_object('diagnostics',jsonb_build_object('version',1,'report',jsonb_build_object(
    'report_id','ABCDEF01-00001234-ABCDEF02','kind','mbed_fatal','firmware','4.8.0-crash-diagnostics',
    'phase','mqtt_connect','up_ms',4660,'epoch',0,'reset_flags',0,'error_status',4294967295,
    'error_address',134217729,'error_value',0,'thread_id',1,'thread_entry',2,'stack_size',4096,
    'stack_mem',100,'current_sp',200,'cfsr',0,'hfsr',0,'bfar',0,'mmfar',0,
    'heap_current',10000,'heap_peak',20000,'heap_reserved',90000,
    'heap_failures',0,'stack_max',4000,'stack_reserved',16000,'stats_up_ms',4000,
    'ignored_untrusted_field','must not be stored')));
  perform private.store_device_crash_report(f,d,h,sample);
  perform private.store_device_crash_report(f,d,h,sample);
  select count(*) into after_count from public.device_crash_reports;
  if after_count<>before_count+1 then raise exception 'Deduplication failed'; end if;
  if exists(select 1 from public.device_crash_reports where report_id='ABCDEF01-00001234-ABCDEF02'
      and (report ? 'ignored_untrusted_field' or reported_epoch<>0 or report->>'error_status'<>'4294967295'))
    then raise exception 'Sanitization failed'; end if;
  sample:=jsonb_set(sample,'{diagnostics,report,report_id}','"ABCDEF03-00001234-ABCDEF04"');
  perform private.store_device_crash_report(f,d,h,'{}');
  perform private.store_device_crash_report(f,d,h,jsonb_set(sample,'{diagnostics,report,heap_current}','-1'));
  perform private.store_device_crash_report(f,d,h,jsonb_set(sample,'{diagnostics,report,heap_current}','4294967296'));
  perform private.store_device_crash_report(f,d,h,jsonb_set(sample,'{diagnostics,report,kind}','"unknown"'));
  perform private.store_device_crash_report(f,d,h,jsonb_set(sample,'{diagnostics,report,epoch}','"bad"'));
  perform private.store_device_crash_report(f,d,h,jsonb_set(sample,'{diagnostics,report,report_id}','"invalid"'));
  if (select count(*) from public.device_crash_reports)<>after_count then raise exception 'Invalid report accepted'; end if;
  if has_table_privilege('anon','public.device_crash_reports','SELECT')
    or has_table_privilege('authenticated','public.device_crash_reports','INSERT')
    or has_function_privilege('authenticated','private.store_device_crash_report(uuid,text,uuid,jsonb)','EXECUTE')
    or has_function_privilege('anon','public.ingest_mqtt_message(text,text,text,jsonb,text,timestamptz)','EXECUTE')
    then raise exception 'Untrusted write access'; end if;
  if not (select relrowsecurity from pg_class where oid='public.device_crash_reports'::regclass)
    then raise exception 'RLS missing'; end if;
  if public.ingest_mqtt_message('unknown-test-farm',d,'opta/outputs','{}','unknown',now())->>'accepted'<>'false'
    then raise exception 'Unknown device accepted'; end if;
  -- Exercise the deployed ingestion route without changing committed live state.
  select to_jsonb(l) into normalized from public.device_latest l where farm_id=f and device_id=d;
  normalized:=normalized || jsonb_build_object('captured_at',now()-interval '1 day',
    'received_at',now(),'boot_id','diagnostics-rollback-test','seq',1,
    'raw_payload',(normalized->'raw_payload') || sample);
  result:=public.ingest_mqtt_message((select slug from public.farms where id=f),d,
    (select telemetry_topic from public.devices where farm_id=f and mqtt_client_id=d),normalized,'unknown',now());
  if result->>'accepted'<>'true' or (select count(*) from public.device_crash_reports)<>after_count+1
    then raise exception 'Ingestion route did not persist valid diagnostics'; end if;
  select user_id into member_id from public.farm_members where farm_id=f limit 1;
  if member_id is null then raise exception 'Pilot membership fixture required'; end if;
  perform set_config('request.jwt.claim.sub',member_id::text,true);
  perform set_config('test.crash_farm',f::text,true);
end $$;
set local role authenticated;
do $$ begin
  if (select count(*) from public.device_crash_reports where farm_id=current_setting('test.crash_farm')::uuid)<2
    then raise exception 'Farm member cannot read reports'; end if;
end $$;
reset role;
do $$ begin
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
end $$;
set local role authenticated;
do $$ begin
  if exists(select 1 from public.device_crash_reports) then raise exception 'Cross-farm report leak'; end if;
end $$;
reset role;
rollback;
