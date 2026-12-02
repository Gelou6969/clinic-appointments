create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) > 0),
  email text unique,
  phone text,
  date_of_birth date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.providers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) > 0),
  specialty text not null check (char_length(btrim(specialty)) > 0),
  email text unique,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) > 0),
  description text,
  duration_minutes integer not null check (duration_minutes > 0),
  price numeric(10, 2) check (price is null or price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete restrict,
  provider_id uuid not null references public.providers(id) on delete restrict,
  service_id uuid not null references public.services(id) on delete restrict,
  starts_at timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'completed', 'cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.patients
  add column if not exists updated_at timestamptz not null default now();
alter table public.providers
  add column if not exists updated_at timestamptz not null default now();
alter table public.services
  add column if not exists updated_at timestamptz not null default now();
alter table public.appointments
  add column if not exists updated_at timestamptz not null default now();

create index if not exists appointments_starts_at_idx
  on public.appointments (starts_at);
create index if not exists appointments_patient_id_idx
  on public.appointments (patient_id);
create index if not exists appointments_provider_id_idx
  on public.appointments (provider_id);
create index if not exists appointments_service_id_idx
  on public.appointments (service_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists patients_set_updated_at on public.patients;
create trigger patients_set_updated_at
  before update on public.patients
  for each row execute function public.set_updated_at();

drop trigger if exists providers_set_updated_at on public.providers;
create trigger providers_set_updated_at
  before update on public.providers
  for each row execute function public.set_updated_at();

drop trigger if exists services_set_updated_at on public.services;
create trigger services_set_updated_at
  before update on public.services
  for each row execute function public.set_updated_at();

drop trigger if exists appointments_set_updated_at on public.appointments;
create trigger appointments_set_updated_at
  before update on public.appointments
  for each row execute function public.set_updated_at();

alter table public.patients enable row level security;
alter table public.providers enable row level security;
alter table public.services enable row level security;
alter table public.appointments enable row level security;

insert into public.patients (id, full_name, email, phone, date_of_birth)
values
  ('11111111-1111-4111-8111-111111111111', 'Avery Smith', 'avery.smith@example.com', '+1-555-0101', '1991-04-12'),
  ('11111111-1111-4111-8111-111111111112', 'Jordan Lee', 'jordan.lee@example.com', '+1-555-0102', '1986-09-23'),
  ('11111111-1111-4111-8111-111111111113', 'Morgan Patel', 'morgan.patel@example.com', '+1-555-0103', '2000-01-08'),
  ('11111111-1111-4111-8111-111111111114', 'Taylor Chen', 'taylor.chen@example.com', '+1-555-0104', '1978-06-30'),
  ('11111111-1111-4111-8111-111111111115', 'Casey Rivera', 'casey.rivera@example.com', '+1-555-0105', '1995-11-17')
on conflict (id) do update set
  full_name = excluded.full_name,
  email = excluded.email,
  phone = excluded.phone,
  date_of_birth = excluded.date_of_birth;

insert into public.providers (id, full_name, specialty, email, phone)
values
  ('22222222-2222-4222-8222-222222222221', 'Dr. Rowan Brooks', 'Family Medicine', 'rowan.brooks@example.com', '+1-555-0201'),
  ('22222222-2222-4222-8222-222222222222', 'Dr. Samira Ahmed', 'Pediatrics', 'samira.ahmed@example.com', '+1-555-0202'),
  ('22222222-2222-4222-8222-222222222223', 'Dr. Ellis Morgan', 'Dermatology', 'ellis.morgan@example.com', '+1-555-0203'),
  ('22222222-2222-4222-8222-222222222224', 'Dr. Quinn Parker', 'Cardiology', 'quinn.parker@example.com', '+1-555-0204')
on conflict (id) do update set
  full_name = excluded.full_name,
  specialty = excluded.specialty,
  email = excluded.email,
  phone = excluded.phone;

insert into public.services (id, name, description, duration_minutes, price)
values
  ('33333333-3333-4333-8333-333333333331', 'Initial consultation', 'New patient health assessment.', 45, 120.00),
  ('33333333-3333-4333-8333-333333333332', 'Follow-up visit', 'Follow-up care and treatment review.', 30, 75.00),
  ('33333333-3333-4333-8333-333333333333', 'Annual physical', 'Routine preventive health examination.', 60, 160.00),
  ('33333333-3333-4333-8333-333333333334', 'Skin consultation', 'Skin health assessment with a specialist.', 30, 95.00),
  ('33333333-3333-4333-8333-333333333335', 'Cardiac screening', 'Initial cardiovascular health screening.', 45, 140.00)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  duration_minutes = excluded.duration_minutes,
  price = excluded.price;

insert into public.appointments
  (id, patient_id, provider_id, service_id, starts_at, status, notes)
values
  (
    '44444444-4444-4444-8444-444444444441',
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222221',
    '33333333-3333-4333-8333-333333333331',
    date_trunc('day', now()) + interval '1 day 9 hours',
    'scheduled',
    'First visit; bring current medication list.'
  ),
  (
    '44444444-4444-4444-8444-444444444442',
    '11111111-1111-4111-8111-111111111112',
    '22222222-2222-4222-8222-222222222224',
    '33333333-3333-4333-8333-333333333335',
    date_trunc('day', now()) + interval '1 day 11 hours',
    'scheduled',
    'Routine screening.'
  ),
  (
    '44444444-4444-4444-8444-444444444443',
    '11111111-1111-4111-8111-111111111113',
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333332',
    date_trunc('day', now()) + interval '2 days 10 hours',
    'scheduled',
    null
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    '11111111-1111-4111-8111-111111111114',
    '22222222-2222-4222-8222-222222222223',
    '33333333-3333-4333-8333-333333333334',
    date_trunc('day', now()) + interval '3 days 14 hours',
    'scheduled',
    'Follow-up for skin consultation.'
  ),
  (
    '44444444-4444-4444-8444-444444444445',
    '11111111-1111-4111-8111-111111111115',
    '22222222-2222-4222-8222-222222222221',
    '33333333-3333-4333-8333-333333333333',
    date_trunc('day', now()) - interval '14 days',
    'completed',
    'Annual checkup completed.'
  ),
  (
    '44444444-4444-4444-8444-444444444446',
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333332',
    date_trunc('day', now()) + interval '4 days 13 hours',
    'cancelled',
    'Reschedule requested.'
  )
on conflict (id) do update set
  patient_id = excluded.patient_id,
  provider_id = excluded.provider_id,
  service_id = excluded.service_id,
  starts_at = excluded.starts_at,
  status = excluded.status,
  notes = excluded.notes;
