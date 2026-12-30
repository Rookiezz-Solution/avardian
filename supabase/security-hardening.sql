-- Avardian: database rate limits (run once in Supabase > SQL Editor, after schema.sql).
-- Stops scripts from flooding the public forms. People are never affected in normal use:
--   * the same email can send at most 3 newsletter sign-ups or unsubscribes, and 5 PDF requests, per hour
--   * the same visitor can save at most 20 cookie choices per hour
--   * in total, at most 200 rows per form (1000 cookie choices) can arrive in any 10 minutes
-- A blocked request gets the error "Too many requests, please try again later" and nothing is saved.
-- Safe to run more than once.

create index if not exists newsletter_signups_created_idx on public.newsletter_signups (created_at);
create index if not exists newsletter_signups_email_idx   on public.newsletter_signups (email, created_at);
create index if not exists pdf_requests_created_idx       on public.pdf_requests (created_at);
create index if not exists pdf_requests_email_idx         on public.pdf_requests (email, created_at);
create index if not exists unsubscribes_created_idx       on public.unsubscribes (created_at);
create index if not exists unsubscribes_email_idx         on public.unsubscribes (email, created_at);
create index if not exists cookie_consents_created_idx    on public.cookie_consents (created_at);
create index if not exists cookie_consents_visitor_idx    on public.cookie_consents (visitor_id, created_at);

create or replace function public.av_throttle() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  per_key int; total int; lim_key int; lim_all int;
begin
  if tg_table_name = 'cookie_consents' then
    lim_key := 20; lim_all := 1000;
    select count(*) into per_key from public.cookie_consents
     where visitor_id = new.visitor_id and created_at > now() - interval '1 hour';
  else
    lim_key := case tg_table_name when 'pdf_requests' then 5 else 3 end; lim_all := 200;
    execute format('select count(*) from public.%I where email = $1 and created_at > now() - interval ''1 hour''', tg_table_name)
      into per_key using new.email;
  end if;
  execute format('select count(*) from public.%I where created_at > now() - interval ''10 minutes''', tg_table_name) into total;
  if per_key >= lim_key or total >= lim_all then
    raise exception 'Too many requests, please try again later' using errcode = '54000';
  end if;
  return new;
end $$;

-- only the database itself runs it (as a trigger); nobody can call it directly
revoke execute on function public.av_throttle() from public, anon, authenticated;
revoke execute on function public.apply_signup() from public, anon, authenticated;
revoke execute on function public.apply_pdf_subscribe() from public, anon, authenticated;
revoke execute on function public.apply_unsubscribe() from public, anon, authenticated;

drop trigger if exists av_throttle on public.newsletter_signups;
drop trigger if exists av_throttle on public.pdf_requests;
drop trigger if exists av_throttle on public.unsubscribes;
drop trigger if exists av_throttle on public.cookie_consents;
create trigger av_throttle before insert on public.newsletter_signups for each row execute function public.av_throttle();
create trigger av_throttle before insert on public.pdf_requests       for each row execute function public.av_throttle();
create trigger av_throttle before insert on public.unsubscribes       for each row execute function public.av_throttle();
create trigger av_throttle before insert on public.cookie_consents    for each row execute function public.av_throttle();
