-- Small, durable incident records; excluded from telemetry retention jobs.
-- No firmware configuration, credentials or arbitrary memory dumps are accepted.
create table public.device_crash_reports (
  farm_id uuid not null references public.farms(id),
  device_id text not null,
  house_id uuid references public.poultry_houses(id),
  report_id text not null check (report_id ~ '^[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}$'),
  kind text not null check (kind in ('mbed_fatal','watchdog','connection_timeout')),
  firmware_version text not null,
  phase text not null,
  received_at timestamptz not null default now(),
  reported_epoch bigint not null,
  report jsonb not null check (jsonb_typeof(report)='object' and octet_length(report::text)<=3200),
  primary key (farm_id,device_id,report_id)
);
create index device_crash_reports_farm_received_idx on public.device_crash_reports(farm_id,received_at desc);
alter table public.device_crash_reports enable row level security;
revoke all on public.device_crash_reports from public,anon,authenticated;
grant select on public.device_crash_reports to authenticated;
grant all on public.device_crash_reports to service_role;
create policy device_crash_reports_read on public.device_crash_reports
  for select to authenticated using (private.is_farm_member(farm_id));

create function private.store_device_crash_report(farm uuid, device text, house uuid, raw jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare r jsonb:=raw#>'{diagnostics,report}'; clean jsonb; field text;
  numeric_fields text[]:=array['up_ms','epoch','reset_flags','error_status','error_address','error_value',
    'thread_id','thread_entry','stack_size','stack_mem','current_sp','cfsr','hfsr','bfar','mmfar','heap_current','heap_peak',
    'heap_reserved','heap_failures','stack_max','stack_reserved','stats_up_ms'];
begin
  -- Optional malformed diagnostics must not reject otherwise valid telemetry.
  if raw#>'{diagnostics,version}' is distinct from '1'::jsonb
     or jsonb_typeof(r) is distinct from 'object' or octet_length(r::text)>3200
     or coalesce(r->>'report_id','') !~ '^[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}$'
     or coalesce(r->>'kind','') not in ('mbed_fatal','watchdog','connection_timeout')
     or coalesce(r->>'firmware','') !~ '^[A-Za-z0-9._-]{1,40}$'
     or coalesce(r->>'phase','') not in ('boot','io_begin','flash_mount','flash_write','wifi','mqtt',
        'mqtt_stop','mqtt_connect','mqtt_poll','ntp','sample','publish','expansion','memory_stats','idle')
  then return; end if;
  foreach field in array numeric_fields loop
    if jsonb_typeof(r->field) is distinct from 'number' then return; end if;
    if (r->>field)::numeric < 0 or (r->>field)::numeric > 4294967295
       or trunc((r->>field)::numeric) <> (r->>field)::numeric then return; end if;
  end loop;
  select jsonb_object_agg(key,value) into clean from jsonb_each(r)
    where key=any(numeric_fields || array['report_id','kind','firmware','phase']);
  insert into public.device_crash_reports(farm_id,device_id,house_id,report_id,kind,firmware_version,
      phase,reported_epoch,report)
    values(farm,device,house,r->>'report_id',r->>'kind',r->>'firmware',r->>'phase',(r->>'epoch')::bigint,clean)
    on conflict(farm_id,device_id,report_id) do nothing;
end $$;
revoke all on function private.store_device_crash_report(uuid,text,uuid,jsonb) from public,anon,authenticated;

-- Preserve the deployed identity/topic checks and field-I/O normalization.
-- Diagnostics reuse the authenticated EMQX webhook; no extra topic or API key.
create or replace function public.ingest_mqtt_message(target_farm_slug text,target_device text,
  target_topic text,normalized jsonb,target_status text,status_received_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare registered_farm_id uuid; registered_house_id uuid;
  registered_telemetry_topic text; registered_status_topic text; stored jsonb;
begin
  select f.id,d.house_id,d.telemetry_topic,d.status_topic
    into registered_farm_id,registered_house_id,registered_telemetry_topic,registered_status_topic
    from public.farms f join public.devices d on d.farm_id=f.id
    where f.slug=target_farm_slug and d.mqtt_client_id=target_device and d.enabled;
  if not found then
    return jsonb_build_object('accepted',false,'error','Unknown or disabled MQTT device');
  end if;
  if target_topic=registered_status_topic then
    stored:=public.update_device_mqtt_status(registered_farm_id,target_device,target_status,status_received_at);
    return jsonb_build_object('accepted',true,'kind','status','result',stored);
  end if;
  if target_topic=registered_telemetry_topic then
    if normalized is null or jsonb_typeof(normalized)<>'object' then
      return jsonb_build_object('accepted',false,'error','Invalid telemetry payload');
    end if;
    normalized:=private.normalize_field_io(normalized,registered_house_id);
    stored:=public.ingest_device_telemetry(registered_farm_id,target_device,normalized);
    if normalized#>'{raw_payload,diagnostics,report}' is not null and stored->>'identity_mismatch'='false' then
      perform private.store_device_crash_report(registered_farm_id,target_device,registered_house_id,normalized->'raw_payload');
    end if;
    return jsonb_build_object('accepted',true,'kind','telemetry','result',stored);
  end if;
  return jsonb_build_object('accepted',false,'error','Topic is not registered for this device');
end $$;
-- CREATE OR REPLACE retains existing service-only grants on the ingestion RPC.
