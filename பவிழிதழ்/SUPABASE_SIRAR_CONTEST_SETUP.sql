-- பவிழிதழ்: 18 வயதிற்குட்பட்டவர்களுக்கான சிறார் கவிதைப் போட்டி
-- Supabase Dashboard > SQL Editor-ல் ஒருமுறை இயக்கவும்.
-- ஏற்கெனவே உள்ள posts/comments/site_settings/certificates அட்டவணைகளை மாற்றாது.

create table if not exists public.contest_submissions (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  date_of_birth date not null,
  phone text not null,
  email text not null,
  city_district text not null,
  education_level text not null,
  school_name text,
  occupation text,
  photo_path text,
  poem_title text not null,
  poem_text text not null,
  guardian_name text not null,
  guardian_phone text,
  guardian_email text,
  guardian_consent boolean not null default false,
  publication_consent boolean not null default false,
  guardian_consent_verified boolean not null default false,
  status text not null default 'pending' check (status in ('pending','winner','special','selected','rejected')),
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  constraint contest_guardian_contact check (coalesce(nullif(trim(guardian_phone),''),nullif(trim(guardian_email),'')) is not null)
);

create index if not exists contest_submissions_created_idx on public.contest_submissions(created_at desc);
create index if not exists contest_submissions_public_idx on public.contest_submissions(is_published,status,published_at);

alter table public.contest_submissions enable row level security;

drop policy if exists "Contest applications can be submitted during window" on public.contest_submissions;
create policy "Contest applications can be submitted during window"
on public.contest_submissions for insert to anon, authenticated
with check (
  status = 'pending'
  and is_published = false
  and guardian_consent_verified = false
  and guardian_consent = true
  and publication_consent = true
  and date_of_birth <= (timezone('Asia/Kolkata', now()))::date
  and date_of_birth > ((timezone('Asia/Kolkata', now()) - interval '18 years'))::date
  and timezone('Asia/Kolkata', now())::date between date '2026-12-04' and date '2027-01-05'
  and length(trim(full_name)) between 2 and 120
  and length(trim(poem_title)) between 1 and 200
  and length(trim(poem_text)) between 20 and 20000
  and length(trim(phone)) between 7 and 20
  and length(trim(email)) between 5 and 254
  and length(trim(guardian_name)) between 2 and 120
  and coalesce(nullif(trim(guardian_phone),''),nullif(trim(guardian_email),'')) is not null
);

drop policy if exists "Admins can view all contest submissions" on public.contest_submissions;
create policy "Admins can view all contest submissions"
on public.contest_submissions for select to authenticated
using (public.pavizhidhal_is_admin());

drop policy if exists "Admins can update contest submissions" on public.contest_submissions;
create policy "Admins can update contest submissions"
on public.contest_submissions for update to authenticated
using (public.pavizhidhal_is_admin())
with check (public.pavizhidhal_is_admin());

drop policy if exists "Admins can delete contest submissions" on public.contest_submissions;
create policy "Admins can delete contest submissions"
on public.contest_submissions for delete to authenticated
using (public.pavizhidhal_is_admin());

grant insert on public.contest_submissions to anon, authenticated;
grant select, update, delete on public.contest_submissions to authenticated;

-- வெளியீட்டிற்கு முன் பாதுகாவலர் ஒப்புதல் சரிபார்க்கப்பட்டிருக்க வேண்டும்.
-- 20 வெற்றியாளர்கள் + 20 சிறப்பிடங்கள் + 60 தேர்ந்தெடுக்கப்பட்ட படைப்புகள் = அதிகபட்சம் 100.
create or replace function public.enforce_sirar_contest_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  total_count integer;
  group_count integer;
  group_limit integer;
begin
  -- விண்ணப்பிக்கும் தருணத்தில் இந்திய நேரப்படி 18 வயதிற்குட்பட்டவராக இருக்க வேண்டும்.
  if tg_op = 'INSERT' then
    if new.date_of_birth > (timezone('Asia/Kolkata', now()))::date
       or new.date_of_birth <= ((timezone('Asia/Kolkata', now()) - interval '18 years'))::date then
      raise exception '18 வயதிற்குட்பட்டவர்கள் மட்டுமே பங்கேற்கலாம்.';
    end if;
    if new.status <> 'pending' or new.is_published or new.guardian_consent_verified then
      raise exception 'புதிய விண்ணப்பம் பரிசீலனை நிலையில் மட்டுமே சேர்க்கப்பட வேண்டும்.';
    end if;
  end if;

  if new.is_published then
    if not new.guardian_consent_verified or not new.guardian_consent or not new.publication_consent then
      raise exception 'பெற்றோர் ஒப்புதல் சரிபார்க்கப்பட்டு வெளியீட்டு ஒப்புதல் இருக்க வேண்டும்.';
    end if;
    if new.status not in ('winner','special','selected') then
      raise exception 'வெளியிடப்படும் படைப்பிற்கு முடிவுப் பிரிவைத் தேர்ந்தெடுக்கவும்.';
    end if;

    perform pg_advisory_xact_lock(hashtext('pavizhithazh_sirar_contest_2026'));

    select count(*) into total_count
    from public.contest_submissions
    where is_published = true and id <> new.id;
    if total_count >= 100 then
      raise exception 'மொத்தம் 100 படைப்புகள் மட்டுமே வெளியிட முடியும்.';
    end if;

    group_limit := case new.status when 'winner' then 20 when 'special' then 20 when 'selected' then 60 else 0 end;
    select count(*) into group_count
    from public.contest_submissions
    where is_published = true and status = new.status and id <> new.id;
    if group_count >= group_limit then
      raise exception 'இந்த முடிவுப் பிரிவின் இடங்கள் நிரம்பிவிட்டன.';
    end if;
    if tg_op = 'INSERT' then
      new.published_at := now();
    elsif old.is_published = false then
      new.published_at := now();
    end if;
  else
    new.published_at := null;
  end if;
  return new;
end;
$$;

-- Trigger மூலம் மட்டுமே இயங்க வேண்டிய privileged function; நேரடி API அழைப்பைத் தடுக்கவும்.
revoke all on function public.enforce_sirar_contest_limits() from public, anon, authenticated;

drop trigger if exists enforce_sirar_contest_limits on public.contest_submissions;
create trigger enforce_sirar_contest_limits
before insert or update of status,is_published,guardian_consent_verified,guardian_consent,publication_consent
on public.contest_submissions
for each row execute function public.enforce_sirar_contest_limits();

-- பொதுவெளியில் பெயர், கவிதைத் தலைப்பு, கவிதை மட்டும். தொடர்பு / வயது / பள்ளி / பாதுகாவலர் விவரங்கள் வெளியிடப்படாது.
-- Public users may read only the safe result columns after the results date.
drop policy if exists "Public can view published contest poems" on public.contest_submissions;
create policy "Public can view published contest poems"
on public.contest_submissions for select to anon, authenticated
using (
  is_published = true
  and timezone('Asia/Kolkata', now()) >= timestamp '2027-01-09 00:00:00'
);

grant select (id, full_name, poem_title, poem_text, status, published_at)
on public.contest_submissions to anon, authenticated;

create or replace view public.sirar_contest_public_results
with (security_barrier = true, security_invoker = true)
as
select id, full_name, poem_title, poem_text, status, published_at
from public.contest_submissions
where is_published = true
  and timezone('Asia/Kolkata', now()) >= timestamp '2027-01-09 00:00:00';

grant select on public.sirar_contest_public_results to anon, authenticated;

-- விருப்பப் புகைப்படங்கள் தனியார் bucket-ல் வைக்கப்படும்; பொதுவாசகர்களுக்கு அணுகல் இல்லை.
-- Bucket ஏற்கெனவே இருந்தால் அதன் அமைப்பை மாற்ற வேண்டாம்; பொருந்தாவிட்டால் SQL நிறுத்தப்பட வேண்டும்.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('pavizhidhal-contest-private','pavizhidhal-contest-private',false,3145728,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from storage.buckets
    where id='pavizhidhal-contest-private'
      and public=false
      and file_size_limit=3145728
      and allowed_mime_types=array['image/jpeg','image/png','image/webp']
  ) then
    raise exception 'pavizhidhal-contest-private bucket ஏற்கெனவே வேறு அமைப்பில் உள்ளது. மாற்றமின்றி நிறுத்தப்பட்டது; Dashboard-ல் சரிபார்க்கவும்.';
  end if;
end;
$$;

drop policy if exists "Contest applicants can upload their own photo" on storage.objects;
create policy "Contest applicants can upload their own photo"
on storage.objects for insert to anon, authenticated
with check (
  bucket_id='pavizhidhal-contest-private'
  and name like 'submissions/%'
  and timezone('Asia/Kolkata', now())::date between date '2026-12-04' and date '2027-01-05'
);

drop policy if exists "Admins can read contest photos" on storage.objects;
create policy "Admins can read contest photos"
on storage.objects for select to authenticated
using (bucket_id='pavizhidhal-contest-private' and public.pavizhidhal_is_admin());

drop policy if exists "Admins can delete contest photos" on storage.objects;
create policy "Admins can delete contest photos"
on storage.objects for delete to authenticated
using (bucket_id='pavizhidhal-contest-private' and public.pavizhidhal_is_admin());
