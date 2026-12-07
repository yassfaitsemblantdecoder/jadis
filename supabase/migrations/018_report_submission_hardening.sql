begin;

revoke all privileges on table public.reports from public, anon, authenticated;
revoke all privileges (id, reporter, target, reason, created_at)
  on table public.reports from public, anon, authenticated;
grant insert (reporter, target, reason) on table public.reports to authenticated;

create index reports_reporter_created_at_idx on public.reports (reporter, created_at);

create function jadis_private.guard_report_submission()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or new.reporter is distinct from actor or not jadis_private.eligible(actor) then
    raise exception 'Signalement indisponible' using errcode = 'insufficient_privilege';
  end if;

  if new.target = actor or new.reason is null or char_length(new.reason) > 2000 then
    raise exception 'Signalement invalide' using errcode = 'check_violation';
  end if;
  new.reason := regexp_replace(new.reason, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  if new.reason = '' then
    raise exception 'Le motif du signalement est requis' using errcode = 'check_violation';
  end if;

  -- The count after locking must include any report committed by the previous submitter.
  if current_setting('transaction_isolation') not in ('read committed', 'read uncommitted') then
    raise exception 'Signalement indisponible dans cette transaction' using errcode = 'invalid_transaction_state';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 4));
  new.created_at := clock_timestamp();
  if (select count(*) from (
    select 1 from public.reports r
    where r.reporter = actor and r.created_at > new.created_at - interval '24 hours'
    limit 10
  ) recent) >= 10 then
    raise exception 'Limite de signalements atteinte. Réessaie plus tard.' using errcode = 'PT429';
  end if;

  return new;
end;
$$;

revoke all on function jadis_private.guard_report_submission() from public, anon, authenticated;

create trigger reports_guard_submission before insert on public.reports
for each row execute function jadis_private.guard_report_submission();

commit;
