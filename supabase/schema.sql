-- ============================================================================
-- MailStudio — Supabase PostgreSQL Schema
-- Designed for Free-Tier Efficiency, Pagination, and Strict Row Level Security
-- ============================================================================

-- Enable pgcrypto for UUID generation if not already active
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. EMAIL TEMPLATES
-- ----------------------------------------------------------------------------
create table if not exists public.email_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'general' check (category in ('general', 'outreach', 'newsletter', 'follow-up', 'support', 'announcement')),
  subject text not null check (char_length(subject) between 1 and 200),
  body_text text not null,
  body_html text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_email_templates_user_updated
  on public.email_templates (user_id, updated_at desc);

create index if not exists idx_email_templates_user_category
  on public.email_templates (user_id, category);

-- ----------------------------------------------------------------------------
-- 2. EMAIL LOGS (SENT & DRAFT HISTORY)
-- ----------------------------------------------------------------------------
create table if not exists public.email_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid references public.email_templates(id) on delete set null,
  recipient text not null check (char_length(recipient) between 3 and 320),
  subject text not null check (char_length(subject) between 1 and 200),
  body_text text not null,
  body_html text,
  status text not null default 'sent' check (status in ('draft', 'queued', 'sent', 'failed')),
  provider_message_id text,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_logs_user_created
  on public.email_logs (user_id, created_at desc);

create index if not exists idx_email_logs_user_status
  on public.email_logs (user_id, status);

-- ----------------------------------------------------------------------------
-- 3. AI USAGE LOGS (FREE-TIER QUOTA MONITORING)
-- ----------------------------------------------------------------------------
create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  model text not null,
  action text not null check (action in ('generate', 'rewrite', 'subject_lines', 'summarize')),
  prompt_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cached boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_usage_user_created
  on public.ai_usage_logs (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 4. AUTO-UPDATE updated_at TRIGGER
-- ----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_email_templates_updated_at on public.email_templates;
create trigger trg_email_templates_updated_at
  before update on public.email_templates
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
alter table public.email_templates enable row level security;
alter table public.email_logs enable row level security;
alter table public.ai_usage_logs enable row level security;

-- Templates: users can only manage their own records
drop policy if exists "templates_select_own" on public.email_templates;
create policy "templates_select_own" on public.email_templates
  for select using (auth.uid() = user_id);

drop policy if exists "templates_insert_own" on public.email_templates;
create policy "templates_insert_own" on public.email_templates
  for insert with check (auth.uid() = user_id);

drop policy if exists "templates_update_own" on public.email_templates;
create policy "templates_update_own" on public.email_templates
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "templates_delete_own" on public.email_templates;
create policy "templates_delete_own" on public.email_templates
  for delete using (auth.uid() = user_id);

-- Email logs: users can only view/insert/delete their own records
drop policy if exists "logs_select_own" on public.email_logs;
create policy "logs_select_own" on public.email_logs
  for select using (auth.uid() = user_id);

drop policy if exists "logs_insert_own" on public.email_logs;
create policy "logs_insert_own" on public.email_logs
  for insert with check (auth.uid() = user_id);

drop policy if exists "logs_delete_own" on public.email_logs;
create policy "logs_delete_own" on public.email_logs
  for delete using (auth.uid() = user_id);

-- AI usage logs: users can only read/insert their own usage records
drop policy if exists "ai_usage_select_own" on public.ai_usage_logs;
create policy "ai_usage_select_own" on public.ai_usage_logs
  for select using (auth.uid() = user_id);

drop policy if exists "ai_usage_insert_own" on public.ai_usage_logs;
create policy "ai_usage_insert_own" on public.ai_usage_logs
  for insert with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 6. SUPABASE STORAGE BUCKET (ATTACHMENTS)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mailstudio-attachments',
  'mailstudio-attachments',
  false,
  5242880, -- 5 MB max per file for free-tier friendliness
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain']
)
on conflict (id) do nothing;

drop policy if exists "attachments_select_own" on storage.objects;
create policy "attachments_select_own" on storage.objects
  for select using (
    bucket_id = 'mailstudio-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "attachments_insert_own" on storage.objects;
create policy "attachments_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'mailstudio-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "attachments_delete_own" on storage.objects;
create policy "attachments_delete_own" on storage.objects
  for delete using (
    bucket_id = 'mailstudio-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

