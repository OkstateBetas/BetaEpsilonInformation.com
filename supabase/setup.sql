-- Beta Epsilon alumni | Run once in the SQL Editor of a new Supabase project.
-- No sample member information, secrets or payment records are included.
begin;

create table public.alumni_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null check(char_length(first_name) <= 80),
  last_name text not null check(char_length(last_name) <= 80),
  crossing_semester text not null,
  crossing_year text not null,
  employer text not null default '',
  newsletter boolean not null default false,
  requested_portal boolean not null default false,
  status text not null default 'pending' check(status in ('pending','approved','declined')),
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create function public.create_alumni_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 insert into public.alumni_profiles(id,first_name,last_name,crossing_semester,crossing_year,employer,newsletter,requested_portal)
 values (new.id,
  left(trim(coalesce(new.raw_user_meta_data->>'first_name','')),80),
  left(trim(coalesce(new.raw_user_meta_data->>'last_name','')),80),
  case when new.raw_user_meta_data->>'crossing_semester' in ('Spring','Fall','Summer') then new.raw_user_meta_data->>'crossing_semester' else '' end,
  case when coalesce(new.raw_user_meta_data->>'crossing_year','') ~ '^[0-9]{4}$' then new.raw_user_meta_data->>'crossing_year' else '' end,
  left(trim(coalesce(new.raw_user_meta_data->>'employer','')),120),
  coalesce(new.raw_user_meta_data->>'newsletter','false') = 'true',
  coalesce(new.raw_user_meta_data->>'requested_portal','false') = 'true');
 return new;
end $$;
revoke all on function public.create_alumni_profile() from public,anon,authenticated;
create trigger on_alumni_user_created after insert on auth.users
for each row execute function public.create_alumni_profile();

-- Only officer-approved AND email-confirmed accounts with requested access.
-- Reads current status every time, so revoking access is effective immediately.
create function public.is_approved_alumnus() returns boolean
language sql stable security definer set search_path = '' as $$
 select exists (select 1 from public.alumni_profiles p join auth.users u on u.id=p.id
 where p.id=(select auth.uid()) and p.requested_portal and p.status='approved'
 and u.email_confirmed_at is not null);
$$;
revoke all on function public.is_approved_alumnus() from public,anon,authenticated;
grant execute on function public.is_approved_alumnus() to authenticated;

create table public.alumni_events (
 id uuid primary key default gen_random_uuid(),
 title text not null, event_type text not null default 'Tailgate',
 starts_at timestamptz not null, location text not null default '',
 description text not null default '', published boolean not null default false
);
create table public.alumni_rsvps (
 event_id uuid references public.alumni_events(id) on delete cascade,
 user_id uuid references auth.users(id) on delete cascade,
 response text not null check(response in ('Going','Maybe','Not going')),
 updated_at timestamptz default now(),
 primary key(event_id,user_id)
);
create table public.alumni_recommendations (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 category text not null check(category in ('Tailgate or reunion','Career or mentorship','Community service','Chapter improvement','Other')),
 body text not null check(char_length(trim(body)) between 1 and 2000),
 status text not null default 'Received' check(status in ('Received','Reviewed','Planned','Closed')),
 created_at timestamptz not null default now()
);
-- Publicly agreed-to names only within the members-only tree.
create table public.alumni_family (
 id uuid primary key default gen_random_uuid(),
 display_name text not null,
 crossing_line text not null default '',
 big_id uuid references public.alumni_family(id) on delete set null,
 published boolean not null default false,
 check(big_id is distinct from id)
);
create table public.alumni_donations (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 amount numeric(12,2) not null check(amount between 1 and 1000000),
 purpose text not null check(purpose in ('Where needed most','Scholarship','Community service','Alumni events','Other / specific purpose')),
 note text not null default '' check(char_length(note)<=1000),
 recognition text not null default 'private' check(recognition in ('private','public')),
 status text not null default 'Intent recorded' check(status in ('Intent recorded','Payment verified','Cancelled')),
 created_at timestamptz not null default now()
);
create table public.alumni_newsletters (
 id uuid primary key default gen_random_uuid(),
 title text not null, summary text not null default '',
 issue_date date not null default current_date, published boolean not null default false
);

-- Explicit least-privilege grants. Do not grant these tables to anonymous visitors.
do $$
declare t text;
begin
 foreach t in array array['alumni_profiles','alumni_events','alumni_rsvps','alumni_recommendations','alumni_family','alumni_donations','alumni_newsletters'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
 end loop;
end $$;
grant select on public.alumni_profiles to authenticated;
grant update(newsletter,requested_portal) on public.alumni_profiles to authenticated;
create policy profile_read_own on public.alumni_profiles for select to authenticated using(id=(select auth.uid()));
create policy profile_preferences_own on public.alumni_profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));

grant select on public.alumni_events,public.alumni_family,public.alumni_newsletters to authenticated;
create policy events_approved on public.alumni_events for select to authenticated using(published and (select public.is_approved_alumnus()));
create policy family_approved on public.alumni_family for select to authenticated using(published and (select public.is_approved_alumnus()));
-- Verified newsletter-only alumni may see published issue summaries and preferences.
create policy issues_member on public.alumni_newsletters for select to authenticated using(published and exists(select 1 from public.alumni_profiles where id=(select auth.uid())));

grant select on public.alumni_rsvps to authenticated;
grant insert(event_id,user_id,response),update(event_id,user_id,response) on public.alumni_rsvps to authenticated;
create policy read_own_rsvp on public.alumni_rsvps for select to authenticated using(user_id=(select auth.uid()) and (select public.is_approved_alumnus()));
create policy create_own_rsvp on public.alumni_rsvps for insert to authenticated with check(user_id=(select auth.uid()) and (select public.is_approved_alumnus()) and exists(select 1 from public.alumni_events e where e.id=event_id and e.published and e.starts_at>now()));
create policy change_own_rsvp on public.alumni_rsvps for update to authenticated using(user_id=(select auth.uid()) and (select public.is_approved_alumnus())) with check(user_id=(select auth.uid()) and (select public.is_approved_alumnus()) and exists(select 1 from public.alumni_events e where e.id=event_id and e.published and e.starts_at>now()));

grant select on public.alumni_recommendations,public.alumni_donations to authenticated;
grant insert(user_id,category,body) on public.alumni_recommendations to authenticated;
grant insert(user_id,amount,purpose,note,recognition) on public.alumni_donations to authenticated;
create policy own_recommendations on public.alumni_recommendations for select to authenticated using(user_id=(select auth.uid()) and (select public.is_approved_alumnus()));
create policy submit_recommendation on public.alumni_recommendations for insert to authenticated with check(user_id=(select auth.uid()) and (select public.is_approved_alumnus()));
create policy own_donations on public.alumni_donations for select to authenticated using(user_id=(select auth.uid()) and (select public.is_approved_alumnus()));
create policy record_donation on public.alumni_donations for insert to authenticated with check(user_id=(select auth.uid()) and (select public.is_approved_alumnus()));

-- Individual unsubscribe links. Token permits ONLY turning off the subscription.
-- A generic response prevents disclosure of whether an address/token exists.
create function public.unsubscribe_alumni(token uuid) returns void
language sql security definer set search_path = '' as $$
 update public.alumni_profiles set newsletter=false where unsubscribe_token=token;
$$;
revoke all on function public.unsubscribe_alumni(uuid) from public,anon,authenticated;
grant execute on function public.unsubscribe_alumni(uuid) to anon,authenticated;
commit;
