-- Avardian website: news subscribers, PDF requests, unsubscribes and cookie choices  (DRAFT, not yet run anywhere)
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- The website only ever INSERTS rows with the public (anon) key. Nothing can be read
-- without signing in as an admin. See docs/SUBSCRIBERS-FLOW.md.

create extension if not exists citext;

-- Admins: Supabase Auth users allowed to see the lists (add your user id after signing up)
create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

-- The master list: one row per email, kept up to date by the triggers below
create table if not exists public.subscribers (
  email              citext primary key,
  name               text,
  status             text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  source             text,
  consent_at         timestamptz,
  subscribed_at      timestamptz not null default now(),
  unsubscribed_at    timestamptz,
  unsubscribe_reason text
);

-- Website forms write here (insert only)
create table if not exists public.newsletter_signups (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  email      citext not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  name       text check (char_length(name) <= 200),
  source     text check (char_length(source) <= 80),
  consent    boolean not null check (consent),
  page       text check (char_length(page) <= 500)
);

create table if not exists public.pdf_requests (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  resource     text not null check (char_length(resource) <= 300),
  name         text not null check (char_length(name) <= 200),
  email        citext not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  organisation text check (char_length(organisation) <= 200),
  phone        text check (char_length(phone) <= 40),
  subscribe    boolean not null default false,
  consent      boolean not null check (consent),
  page         text check (char_length(page) <= 500),
  status       text not null default 'new' check (status in ('new', 'sent')),  -- admin marks 'sent' after emailing the PDF
  sent_at      timestamptz
);

create table if not exists public.unsubscribes (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  email      citext not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  reason     text check (char_length(reason) <= 200),
  details    text check (char_length(details) <= 2000),
  page       text check (char_length(page) <= 500),
  seen       boolean not null default false   -- the admin console shows unseen ones as new notifications
);

-- Triggers: keep the master list in step with the forms
create or replace function public.apply_signup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.subscribers as s (email, name, source, consent_at, status, subscribed_at)
  values (new.email, new.name, new.source, now(), 'subscribed', now())
  on conflict (email) do update
    set status = 'subscribed', name = coalesce(excluded.name, s.name), source = excluded.source,
        consent_at = now(), subscribed_at = now(), unsubscribed_at = null, unsubscribe_reason = null;
  return new;
end $$;
drop trigger if exists on_signup on public.newsletter_signups;
create trigger on_signup after insert on public.newsletter_signups for each row execute function public.apply_signup();

-- Ticking "Also send me news" on a PDF request subscribes that person too
create or replace function public.apply_pdf_subscribe() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.subscribe then
    insert into public.newsletter_signups (email, name, source, consent, page)
    values (new.email, new.name, left('pdf: ' || new.resource, 80), true, new.page);
  end if;
  return new;
end $$;
drop trigger if exists on_pdf_request on public.pdf_requests;
create trigger on_pdf_request after insert on public.pdf_requests for each row execute function public.apply_pdf_subscribe();

create or replace function public.apply_unsubscribe() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.subscribers
     set status = 'unsubscribed', unsubscribed_at = now(), unsubscribe_reason = new.reason
   where email = new.email;
  return new;
end $$;
drop trigger if exists on_unsubscribe on public.unsubscribes;
create trigger on_unsubscribe after insert on public.unsubscribes for each row execute function public.apply_unsubscribe();

-- Row level security: the website (anon) can only add rows; admins can read and update
alter table public.admins             enable row level security;
alter table public.subscribers        enable row level security;
alter table public.newsletter_signups enable row level security;
alter table public.pdf_requests       enable row level security;
alter table public.unsubscribes       enable row level security;

drop policy if exists "website adds signups"  on public.newsletter_signups;
drop policy if exists "website adds requests" on public.pdf_requests;
drop policy if exists "website adds unsubscribes" on public.unsubscribes;
create policy "website adds signups"       on public.newsletter_signups for insert to anon, authenticated with check (true);
create policy "website adds requests"      on public.pdf_requests       for insert to anon, authenticated with check (status = 'new' and sent_at is null);
create policy "website adds unsubscribes"  on public.unsubscribes       for insert to anon, authenticated with check (seen = false);

drop policy if exists "admins read subscribers" on public.subscribers;
drop policy if exists "admins read signups"     on public.newsletter_signups;
drop policy if exists "admins manage requests"  on public.pdf_requests;
drop policy if exists "admins manage unsubscribes" on public.unsubscribes;
drop policy if exists "admins see admins"       on public.admins;
create policy "admins read subscribers"    on public.subscribers        for select to authenticated using (public.is_admin());
create policy "admins read signups"        on public.newsletter_signups for select to authenticated using (public.is_admin());
create policy "admins manage requests"     on public.pdf_requests       for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins manage unsubscribes" on public.unsubscribes       for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins see admins"          on public.admins             for select to authenticated using (user_id = auth.uid());

-- Cookie choices from the Consenti banner: one row each time a visitor saves a choice.
-- Anonymous: a random visitor id made by the banner, never a name, email or IP address.
-- Kept as proof of consent (DPDP / GDPR). See docs/COOKIE-CONSENTS.md.
create table if not exists public.cookie_consents (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  visitor_id  text not null check (visitor_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  consent_id  text check (consent_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  action      text not null check (action in ('accept_all', 'reject_all', 'custom', 'update')),
  functional  boolean not null,
  analytics   boolean not null,
  gpc         boolean not null default false,          -- the browser sent a Global Privacy Control signal
  page        text check (char_length(page) <= 500)
);
create index if not exists cookie_consents_created_at on public.cookie_consents (created_at desc);
create index if not exists cookie_consents_visitor on public.cookie_consents (visitor_id, created_at desc);

alter table public.cookie_consents enable row level security;
drop policy if exists "website adds cookie choices" on public.cookie_consents;
drop policy if exists "admins read cookie choices"  on public.cookie_consents;
create policy "website adds cookie choices" on public.cookie_consents for insert to anon, authenticated with check (true);
create policy "admins read cookie choices"  on public.cookie_consents for select to authenticated using (public.is_admin());

-- Each visitor's latest choice (what the admin totals are based on). security_invoker keeps the
-- admin-only rule of the table above.
create or replace view public.cookie_consents_latest with (security_invoker = true) as
  select distinct on (visitor_id) *
    from public.cookie_consents
   order by visitor_id, created_at desc;
