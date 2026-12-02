-- Run on a new Supabase project. Do not use real health records until reviewed.
create table if not exists public.vitalkin_records (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 entity text not null check (entity in ('AntivenomFacility','Appointment','AyushRecord','BloodDonor','CareLink','ChatMessage','Household','MedicalID','Order','Pet','Responder','Vital')),
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=80000),
 created_date timestamptz not null default now(),
 updated_date timestamptz not null default now()
);
create index if not exists vitalkin_owner_entity on public.vitalkin_records(owner_id,entity,created_date desc);
alter table public.vitalkin_records enable row level security;
revoke all on public.vitalkin_records from anon, authenticated;
grant select, insert, delete on public.vitalkin_records to authenticated;
grant update(payload) on public.vitalkin_records to authenticated;
create policy "owner reads" on public.vitalkin_records for select to authenticated using ((select auth.uid())=owner_id);
create policy "owner inserts" on public.vitalkin_records for insert to authenticated with check ((select auth.uid())=owner_id);
create policy "owner updates" on public.vitalkin_records for update to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create policy "owner deletes" on public.vitalkin_records for delete to authenticated using ((select auth.uid())=owner_id);
create function public.vitalkin_touch() returns trigger language plpgsql set search_path='' as $$ begin new.updated_date=now(); return new; end $$;
create trigger vitalkin_touch before update on public.vitalkin_records for each row execute function public.vitalkin_touch();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('vitalkin-private','vitalkin-private',false,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy "owner uploads" on storage.objects for insert to authenticated with check (bucket_id='vitalkin-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "owner reads files" on storage.objects for select to authenticated using (bucket_id='vitalkin-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "owner deletes files" on storage.objects for delete to authenticated using (bucket_id='vitalkin-private' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Atomic per-user daily budget for the optional AI function, enforced server-side.
create table public.vitalkin_ai_usage(owner_id uuid references auth.users(id) on delete cascade, day date, calls int not null default 0, primary key(owner_id,day));
alter table public.vitalkin_ai_usage enable row level security;
revoke all on public.vitalkin_ai_usage from anon,authenticated;
create function public.vitalkin_take_ai_slot() returns boolean language plpgsql security definer set search_path='' as $$
declare n int; uid uuid:=auth.uid();
begin
 if uid is null then return false; end if;
 insert into public.vitalkin_ai_usage(owner_id,day,calls) values(uid,(now() at time zone 'UTC')::date,1)
 on conflict(owner_id,day) do update set calls=public.vitalkin_ai_usage.calls+1 where public.vitalkin_ai_usage.calls<20 returning calls into n;
 return n is not null;
end $$;
revoke all on function public.vitalkin_take_ai_slot() from public;
grant execute on function public.vitalkin_take_ai_slot() to authenticated;
