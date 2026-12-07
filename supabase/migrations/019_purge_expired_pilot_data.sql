begin;

-- The caller supplies the approved cutoff. The offsets reflect existing rate limits,
-- not additional retention periods.
create function jadis_private.purge_expired_pilot_data(cutoff timestamptz, dry_run boolean default true)
returns table (dataset text, affected_count bigint)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  invite_window_cutoff timestamptz;
  discovery_window_cutoff timestamptz;
begin
  if current_user <> (
    select pg_get_userbyid(p.proowner)
    from pg_proc p
    where p.oid = 'jadis_private.purge_expired_pilot_data(timestamptz,boolean)'::regprocedure
  ) then
    raise exception 'Pilot data purge is restricted to the function owner'
      using errcode = 'insufficient_privilege';
  end if;

  if cutoff is null or not isfinite(cutoff) or cutoff > transaction_timestamp() then
    raise exception 'Select an explicit finite cutoff at or before the transaction start'
      using errcode = 'invalid_parameter_value';
  end if;

  invite_window_cutoff := cutoff - interval '1 hour';
  discovery_window_cutoff := cutoff - interval '30 seconds';

  if dry_run is distinct from false then
    return query
      select 'invite_codes'::text, count(*)
      from jadis_private.invite_codes c where c.expires_at < cutoff
        and c.used_at is null and c.used_by is null
      union all
      select 'invite_attempts'::text, count(*)
      from jadis_private.invite_attempts a where a.window_start < invite_window_cutoff
      union all
      select 'discovery_limits'::text, count(*)
      from jadis_private.discovery_limits l where l.last_call < discovery_window_cutoff;
  else
    return query
      with deleted_codes as (
        delete from jadis_private.invite_codes c where c.expires_at < cutoff
          and c.used_at is null and c.used_by is null
        returning 1
      ), deleted_attempts as (
        delete from jadis_private.invite_attempts a where a.window_start < invite_window_cutoff
        returning 1
      ), deleted_limits as (
        delete from jadis_private.discovery_limits l where l.last_call < discovery_window_cutoff
        returning 1
      )
      select 'invite_codes'::text, count(*) from deleted_codes
      union all
      select 'invite_attempts'::text, count(*) from deleted_attempts
      union all
      select 'discovery_limits'::text, count(*) from deleted_limits;
  end if;
end;
$$;

revoke all on function jadis_private.purge_expired_pilot_data(timestamptz, boolean)
from public, anon, authenticated;

commit;
