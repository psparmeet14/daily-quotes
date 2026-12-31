-- Daily Wisdom — on-time triggers for the GitHub jobs (Supabase / Postgres).
--
-- Why: GitHub starts its own scheduled runs 4 to 9 hours late in this repo
-- (measured Dec 2026), so the midnight quote reached the site around dawn and
-- the 08:00 Instagram post went out in the afternoon. A run that is asked for
-- through GitHub's API starts within seconds, and Postgres keeps time to the
-- second, so this asks for each run at the right moment.
--
-- Setup, once:
--   1. Save a GitHub fine-grained token as a Vault secret named
--      github_actions_token (dashboard: Integrations → Vault). It needs one
--      permission, "Actions: read and write", on this repository only.
--      NEVER write the token in this file: the repository is public.
--   2. SQL Editor → New query → paste this file → Run. Safe to run again.
--
-- If the token expires or Supabase is down, GitHub's late timers still run,
-- so the site and Instagram fall back to being late rather than stopping.
--
-- Useful later:
--   select jobname, schedule, active from cron.job;               -- the timers
--   select created, status_code, left(content, 200) from net._http_response
--     order by created desc limit 5;                 -- GitHub's last answers (kept 6 h)
--   select cron.unschedule('daily-wisdom-instagram');             -- stop one timer

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Kept out of the public schema, so the website's anonymous key cannot reach it.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.start_github_job(workflow text, inputs jsonb default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
begin
  -- Spaces and line breaks are often copied along with a token.
  select regexp_replace(decrypted_secret, '\s', '', 'g') into token
  from vault.decrypted_secrets
  where name = 'github_actions_token';

  if token is null then
    raise exception 'No Vault secret named github_actions_token';
  end if;

  return net.http_post(
    url := 'https://api.github.com/repos/psparmeet14/daily-quotes/actions/workflows/' || workflow || '/dispatches',
    body := jsonb_strip_nulls(jsonb_build_object('ref', 'main', 'inputs', inputs)),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'Content-Type', 'application/json',
      'User-Agent', 'daily-wisdom-timer'
    ),
    timeout_milliseconds := 15000
  );
end;
$$;

revoke all on function private.start_github_job(text, jsonb) from public, anon, authenticated;

-- Times are UTC. Scheduling a name again replaces it, never duplicates it.
-- 18:30 UTC = 00:00 IST: release the new day's quote on the website.
select cron.schedule('daily-wisdom-website', '30 18 * * *',
  $$select private.start_github_job('deploy.yml')$$);

-- 02:30 UTC = 08:00 IST: post it to Instagram.
select cron.schedule('daily-wisdom-instagram', '30 2 * * *',
  $$select private.start_github_job('instagram.yml', '{"action":"post"}')$$);

-- 03:00 UTC = 08:30 IST: a second try. Does nothing if the quote is posted.
select cron.schedule('daily-wisdom-instagram-retry', '0 3 * * *',
  $$select private.start_github_job('instagram.yml', '{"action":"post"}')$$);
