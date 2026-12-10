set local lock_timeout='5s';
set local statement_timeout='30s';
alter table public.telemetry_five_minute add column if not exists equipment_last jsonb;
create or replace function private.refresh_telemetry_five_minute_bucket()
returns trigger language plpgsql security invoker set search_path=''
as $$
begin
  insert into public.telemetry_five_minute as saved (
    farm_id,house_id,device_id,bucket_start,sample_count,
    temp_last,volts_last,i2_last,i3_last,i4_last,i5_last,i6_last,i7_last,i8_last,
    equipment_last,first_captured_at,last_captured_at,last_recorded_at,last_received_at,updated_at
  ) values (
    new.farm_id,new.house_id,new.device_id,new.ingest_bucket,1,
    new.temp_c,new.volts,new.i2,new.i3,new.i4,new.i5,new.i6,new.i7,new.i8,
    jsonb_build_object('fan_feedback',new.raw_payload->'fan_feedback','cooling_pads',new.raw_payload->'cooling_pads'),
    new.captured_at,new.captured_at,new.recorded_at,new.received_at,now()
  )
  on conflict (farm_id,device_id,bucket_start) do update set
    equipment_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.equipment_last else saved.equipment_last end,
    sample_count=saved.sample_count+1,
    temp_min=null,temp_max=null,temp_avg=null,
    house_id=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.house_id else saved.house_id end,
    temp_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.temp_last else saved.temp_last end,
    volts_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.volts_last else saved.volts_last end,
    i2_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i2_last else saved.i2_last end,
    i3_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i3_last else saved.i3_last end,
    i4_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i4_last else saved.i4_last end,
    i5_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i5_last else saved.i5_last end,
    i6_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i6_last else saved.i6_last end,
    i7_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i7_last else saved.i7_last end,
    i8_last=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.i8_last else saved.i8_last end,
    last_recorded_at=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.last_recorded_at else saved.last_recorded_at end,
    last_received_at=case when (excluded.last_recorded_at, excluded.last_received_at) > (coalesce(saved.last_recorded_at, saved.bucket_start), coalesce(saved.last_received_at, '-infinity'::timestamptz)) then excluded.last_received_at else saved.last_received_at end,
    first_captured_at=least(saved.first_captured_at,excluded.first_captured_at),
    last_captured_at=greatest(saved.last_captured_at,excluded.last_captured_at),
    updated_at=now();
  return new;
end $$;

comment on column public.telemetry_five_minute.equipment_last is 'Fan and independent pad feedback from the same latest source-time sample as the other bucket values. Legacy samples remain unknown; main I7 is not pad feedback.';
notify pgrst, 'reload schema';
