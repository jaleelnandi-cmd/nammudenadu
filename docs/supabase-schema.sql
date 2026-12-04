-- =============================================================================
--  Nattu Vandi – Supabase schema (Postgres)
--  Equivalent of src/db/schema.ts for teams deploying the Expo app on Supabase.
--  Run in the Supabase SQL editor (or `supabase db push`).
-- =============================================================================

-- ---------- Enums ------------------------------------------------------------
create type public.vehicle_category as enum ('auto', 'car', 'traveller', 'bus', 'goods');
create type public.booking_status   as enum ('open', 'locked', 'completed', 'cancelled');
create type public.review_source    as enum ('booking', 'call');

-- ---------- Admins -----------------------------------------------------------
create table public.admins (
  id         uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------- Drivers ----------------------------------------------------------
create table public.drivers (
  id               uuid primary key references auth.users (id) on delete cascade,
  name             text not null,
  mobile           text not null unique check (mobile ~ '^[6-9][0-9]{9}$'),
  vehicle_category public.vehicle_category not null,
  vehicle_number   text not null,
  vehicle_notes    text,
  is_active        boolean not null default true,
  average_rating   double precision not null default 0,
  review_count     integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index drivers_category_active_idx on public.drivers (vehicle_category, is_active);

-- ---------- Bookings ---------------------------------------------------------
create table public.bookings (
  id              uuid primary key default gen_random_uuid(),
  category        public.vehicle_category not null,
  pickup_location text not null,
  drop_location   text not null,
  is_now          boolean not null default true,
  scheduled_at    timestamptz,
  notes           text,
  customer_mobile text not null check (customer_mobile ~ '^[6-9][0-9]{9}$'),
  customer_name   text,
  status          public.booking_status not null default 'open',
  driver_id       uuid references public.drivers (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  locked_at       timestamptz,
  completed_at    timestamptz,
  cancelled_at    timestamptz
);
create index bookings_category_status_idx on public.bookings (category, status, created_at);
create index bookings_driver_status_idx   on public.bookings (driver_id, status);
create index bookings_created_at_idx      on public.bookings (created_at desc);
-- Sequential Trip Lock: at most ONE active ('locked') trip per driver at any moment
create unique index bookings_one_active_per_driver_idx
  on public.bookings (driver_id)
  where status = 'locked' and driver_id is not null;

-- ---------- Driver Calls & Customer Reviews ----------------------------------
create table public.driver_calls (
  id              uuid primary key default gen_random_uuid(),
  driver_id       uuid not null references public.drivers (id) on delete cascade,
  customer_mobile text,
  customer_name   text,
  device_id       text,
  created_at      timestamptz not null default now()
);
create index driver_calls_driver_created_idx on public.driver_calls (driver_id, created_at desc);

create table public.driver_reviews (
  id              bigserial primary key,
  driver_id       uuid not null references public.drivers (id) on delete cascade,
  source          public.review_source not null,
  booking_id      uuid references public.bookings (id) on delete cascade,
  call_id         uuid references public.driver_calls (id) on delete set null,
  customer_mobile text not null check (customer_mobile ~ '^[6-9][0-9]{9}$'),
  customer_name   text,
  device_id       text,
  rating          integer not null check (rating >= 1 and rating <= 5),
  comment         text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index driver_reviews_booking_unique_idx
  on public.driver_reviews (booking_id) where booking_id is not null;
create unique index driver_reviews_call_unique_idx
  on public.driver_reviews (call_id) where call_id is not null;
create index driver_reviews_driver_created_idx
  on public.driver_reviews (driver_id, created_at desc);

-- updated_at maintenance
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger drivers_touch        before update on public.drivers        for each row execute function public.touch_updated_at();
create trigger bookings_touch       before update on public.bookings       for each row execute function public.touch_updated_at();
create trigger driver_reviews_touch before update on public.driver_reviews for each row execute function public.touch_updated_at();

-- Automatic driver average_rating & review_count maintenance
create or replace function public.refresh_driver_rating() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_target uuid := coalesce(new.driver_id, old.driver_id);
begin
  update public.drivers d
     set average_rating = coalesce((
           select round(avg(r.rating)::numeric, 2)::double precision
             from public.driver_reviews r where r.driver_id = v_target
         ), 0),
         review_count = (
           select count(*)::int from public.driver_reviews r where r.driver_id = v_target
         )
   where d.id = v_target;
  return null;
end $$;
create trigger driver_reviews_stats_trg
  after insert or update or delete on public.driver_reviews
  for each row execute function public.refresh_driver_rating();

-- ---------- Helper predicates -----------------------------------------------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.id = auth.uid());
$$;

create or replace function public.active_driver_category() returns public.vehicle_category
language sql stable security definer set search_path = public as $$
  select d.vehicle_category from public.drivers d where d.id = auth.uid() and d.is_active;
$$;

-- ---------- SEQUENTIAL & ATOMIC ORDER LOCKING --------------------------------
-- Called from the app:  supabase.rpc('lock_booking', { p_booking_id })
-- Enforces:
--   1. Driver cannot lock a second trip while they already have an active ('locked') trip
--   2. Only ONE driver can lock an open booking
create or replace function public.lock_booking(p_booking_id uuid)
returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  v_driver  public.drivers;
  v_booking public.bookings;
begin
  select * into v_driver from public.drivers where id = auth.uid() and is_active;
  if not found then
    raise exception 'Driver account is not active' using errcode = '42501';
  end if;

  if exists (select 1 from public.bookings where driver_id = v_driver.id and status = 'locked') then
    raise exception 'Please complete your current active trip (ട്രിപ്പ് കംപ്ലീറ്റ് ആയി) before accepting another trip.'
      using errcode = 'P0001';
  end if;

  update public.bookings
     set status = 'locked', driver_id = v_driver.id, locked_at = now()
   where id = p_booking_id
     and status = 'open'
     and category = v_driver.vehicle_category
  returning * into v_booking;

  if not found then
    raise exception 'This request was already accepted by another driver' using errcode = 'P0002';
  end if;
  return v_booking;
end $$;

-- Complete or release (back to open) the driver's own locked trip.
create or replace function public.finish_trip(p_booking_id uuid, p_action text)
returns public.bookings
language plpgsql security definer set search_path = public as $$
declare v_booking public.bookings;
begin
  if p_action = 'complete' then
    update public.bookings set status = 'completed', completed_at = now()
     where id = p_booking_id and driver_id = auth.uid() and status = 'locked'
    returning * into v_booking;
  elsif p_action = 'release' then
    update public.bookings set status = 'open', driver_id = null, locked_at = null
     where id = p_booking_id and driver_id = auth.uid() and status = 'locked'
    returning * into v_booking;
  else
    raise exception 'Unknown action';
  end if;
  if not found then raise exception 'Trip is not in your active list' using errcode = 'P0002'; end if;
  return v_booking;
end $$;

-- Customer tracking without login (includes driver rating stats & trip review).
create or replace function public.track_bookings(p_ids uuid[])
returns table (
  id uuid, category public.vehicle_category, pickup_location text, drop_location text,
  is_now boolean, scheduled_at timestamptz, notes text, status public.booking_status,
  created_at timestamptz, locked_at timestamptz, completed_at timestamptz,
  driver_id uuid, driver_name text, driver_mobile text, driver_vehicle_number text,
  driver_vehicle_notes text, driver_average_rating double precision, driver_review_count integer,
  review_rating integer, review_comment text
)
language sql stable security definer set search_path = public as $$
  select b.id, b.category, b.pickup_location, b.drop_location, b.is_now, b.scheduled_at,
         b.notes, b.status, b.created_at, b.locked_at, b.completed_at,
         case when b.status in ('locked','completed') then d.id end,
         case when b.status in ('locked','completed') then d.name end,
         case when b.status in ('locked','completed') then d.mobile end,
         case when b.status in ('locked','completed') then d.vehicle_number end,
         case when b.status in ('locked','completed') then d.vehicle_notes end,
         case when b.status in ('locked','completed') then d.average_rating end,
         case when b.status in ('locked','completed') then d.review_count end,
         r.rating, r.comment
    from public.bookings b
    left join public.drivers d on d.id = b.driver_id
    left join public.driver_reviews r on r.booking_id = b.id
   where b.id = any (p_ids)
   order by b.created_at desc;
$$;

-- Customer cancel (only while open).
create or replace function public.cancel_booking(p_booking_id uuid) returns boolean
language sql security definer set search_path = public as $$
  with u as (
    update public.bookings set status = 'cancelled', cancelled_at = now()
     where id = p_booking_id and status = 'open' returning 1
  ) select exists (select 1 from u);
$$;

-- ---------- Realtime ---------------------------------------------------------
alter publication supabase_realtime add table public.bookings;

create or replace function public.broadcast_booking_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send(
    jsonb_build_object('id', new.id, 'status', new.status, 'driver_id', new.driver_id),
    'update',
    'booking:' || new.id::text,
    false
  );
  return new;
end $$;
create trigger bookings_broadcast after update on public.bookings
  for each row execute function public.broadcast_booking_change();

-- ---------- Row Level Security ----------------------------------------------
alter table public.admins         enable row level security;
alter table public.drivers        enable row level security;
alter table public.bookings       enable row level security;
alter table public.driver_calls   enable row level security;
alter table public.driver_reviews enable row level security;

create policy admins_select on public.admins for select using (public.is_admin());

create policy drivers_public_directory on public.drivers
  for select to anon, authenticated using (is_active or id = auth.uid() or public.is_admin());
create policy drivers_admin_all on public.drivers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy bookings_public_insert on public.bookings
  for insert to anon, authenticated
  with check (status = 'open' and driver_id is null);
create policy bookings_driver_select on public.bookings
  for select to authenticated
  using (
    (status = 'open' and category = public.active_driver_category())
    or driver_id = auth.uid()
    or public.is_admin()
  );
create policy bookings_admin_write on public.bookings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy bookings_admin_delete on public.bookings
  for delete to authenticated using (public.is_admin());

create policy driver_reviews_public_read on public.driver_reviews
  for select to anon, authenticated using (true);

grant execute on function public.lock_booking(uuid)        to authenticated;
grant execute on function public.finish_trip(uuid, text)   to authenticated;
grant execute on function public.track_bookings(uuid[])    to anon, authenticated;
grant execute on function public.cancel_booking(uuid)      to anon, authenticated;
