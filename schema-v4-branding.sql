-- Branding: profile photo, member number, rank tiers (applied 2026-12-08 as migration branding_profile_tiers).
alter table ambassadors add column if not exists photo_path text;
alter table ambassadors add column if not exists member_no int;
-- member_no backfilled by join date, then: create sequence ambassador_member_no; default nextval; unique index.
alter table settings add column if not exists tiers jsonb not null default
 '[{"name":"Member","min":0},{"name":"Bronze","min":2500},{"name":"Silver","min":10000},{"name":"Gold","min":25000},{"name":"Black","min":75000}]'::jsonb;
-- Public 'avatars' bucket; each person uploads to their own auth.uid() folder.
-- create policy avatar_add on storage.objects for insert to authenticated with check (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text and my_ambassador_id() is not null);
-- set_my_photo(p text): security definer, checks the path starts with auth.uid(), updates ambassadors.photo_path.

-- Member directory (2026-12-08, migration member_directory): security definer member_directory() returns only
-- id, name, teams, dealer, leg_dealer, town (location), photo_path, rank (null while prelaunch), director flag,
-- social handles and joined, for active non-staff members plus directors. Callable by ambassadors and admins only.
-- Phone + text consent (2026-12-08, migration ambassador_phone_sms_consent): sms_ok, sms_ok_at; set_my_phone(phone, sms) stores +1XXXXXXXXXX, US 10-digit only.
-- Other brands (2026-12-08, migration ambassador_other_brands): ambassadors.other_brands text[]; set_my_other_brands(brands). Director-only, not in member_directory.
