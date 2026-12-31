create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.assessment_questions (
  id uuid primary key default gen_random_uuid(),
  level text not null check (level in ('A1', 'A2', 'B1', 'B2', 'C1')),
  question text not null,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  correct_option smallint not null check (correct_option between 0 and 3),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (level, question)
);

create index if not exists assessment_questions_level_active_idx
  on public.assessment_questions (level)
  where active;

create table if not exists public.test_attempts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  level text not null check (level in ('A1', 'A2', 'B1', 'B2', 'C1')),
  score smallint not null check (score between 0 and 100),
  correct_count smallint not null check (correct_count between 0 and 10),
  question_count smallint not null check (question_count = 10),
  passed boolean not null,
  created_at timestamptz not null default now()
);

create index if not exists test_attempts_user_created_idx
  on public.test_attempts (user_id, created_at desc);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null unique references public.test_attempts(id) on delete cascade,
  level text not null check (level in ('A1', 'A2', 'B1', 'B2', 'C1')),
  score smallint not null check (score between 80 and 100),
  certificate_code text not null unique,
  issued_at timestamptz not null default now()
);

create index if not exists certificates_user_issued_idx
  on public.certificates (user_id, issued_at desc);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

alter table public.profiles enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.test_attempts enable row level security;
alter table public.certificates enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can update their own display name" on public.profiles;
create policy "Users can update their own display name"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can read their own test attempts" on public.test_attempts;
create policy "Users can read their own test attempts"
  on public.test_attempts for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can read their own certificates" on public.certificates;
create policy "Users can read their own certificates"
  on public.certificates for select to authenticated
  using (auth.uid() = user_id);

revoke all on public.profiles, public.assessment_questions, public.test_attempts, public.certificates
  from anon, authenticated;
grant select on public.profiles, public.test_attempts, public.certificates to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant all on public.profiles, public.assessment_questions, public.test_attempts, public.certificates to service_role;

-- Lessons and lesson progress (level unlocking)
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  level text not null check (level in ('A1', 'A2', 'B1', 'B2', 'C1')),
  position smallint not null check (position > 0),
  title_pt text not null,
  title_en text not null,
  body_pt text not null,
  body_en text not null,
  active boolean not null default true,
  unique (level, position)
);

create table if not exists public.lesson_completions (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

alter table public.lessons enable row level security;
alter table public.lesson_completions enable row level security;

drop policy if exists "Users can read their own lesson completions" on public.lesson_completions;
create policy "Users can read their own lesson completions"
  on public.lesson_completions for select to authenticated
  using (auth.uid() = user_id);

revoke all on public.lessons, public.lesson_completions from anon, authenticated;
grant select on public.lesson_completions to authenticated;
grant all on public.lessons, public.lesson_completions to service_role;

-- Topic for each question (used for revision hints)
alter table public.assessment_questions add column if not exists topic text;

-- Days a learner finished at least one lesson (used for the streak)
create table if not exists public.study_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);

alter table public.study_days enable row level security;

drop policy if exists "Users can read their own study days" on public.study_days;
create policy "Users can read their own study days"
  on public.study_days for select to authenticated
  using (auth.uid() = user_id);

revoke all on public.study_days from anon, authenticated;
grant select on public.study_days to authenticated;
grant all on public.study_days to service_role;
