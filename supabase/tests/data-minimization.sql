begin;

select set_config('jadis.test.purge_cutoff', (transaction_timestamp() - interval '1 day')::text, true);

insert into auth.users (id, email_confirmed_at) values
  ('91900000-0000-4000-8000-000000000001', now()),
  ('91900000-0000-4000-8000-000000000002', now()),
  ('91900000-0000-4000-8000-000000000003', now()),
  ('91900000-0000-4000-8000-000000000004', now());

insert into public.beta_members(user_id) values ('91900000-0000-4000-8000-000000000001');
insert into public.profiles(id, display_name, discoverable)
values ('91900000-0000-4000-8000-000000000001', 'Membre fictif conservé', false);

insert into jadis_private.invite_codes(code_hash, expires_at, used_by, used_at)
select repeat(f.hash_marker, 64), f.expires_at, f.used_by, f.used_at
from (select current_setting('jadis.test.purge_cutoff')::timestamptz as cutoff) b
cross join lateral (values
  ('a', b.cutoff - interval '1 second', null::uuid, null::timestamptz),
  ('b', b.cutoff, null, null),
  ('c', b.cutoff + interval '1 minute', null, null),
  ('d', transaction_timestamp() + interval '1 hour', null, null),
  ('e', b.cutoff - interval '1 day', '91900000-0000-4000-8000-000000000001', b.cutoff - interval '2 days'),
  ('f', b.cutoff - interval '1 day', null, b.cutoff - interval '2 days'),
  ('7', b.cutoff - interval '1 day', '91900000-0000-4000-8000-000000000001', null)
) as f(hash_marker, expires_at, used_by, used_at);

insert into jadis_private.invite_attempts(user_id, window_start, attempts)
select f.user_id, f.window_start, 10
from (select current_setting('jadis.test.purge_cutoff')::timestamptz as cutoff) b
cross join lateral (values
  ('91900000-0000-4000-8000-000000000001'::uuid, b.cutoff - interval '1 hour 1 second'),
  ('91900000-0000-4000-8000-000000000002', b.cutoff - interval '1 hour'),
  ('91900000-0000-4000-8000-000000000003', b.cutoff - interval '59 minutes'),
  ('91900000-0000-4000-8000-000000000004', transaction_timestamp() - interval '10 minutes')
) as f(user_id, window_start);

insert into jadis_private.discovery_limits(user_id, last_call)
select f.user_id, f.last_call
from (select current_setting('jadis.test.purge_cutoff')::timestamptz as cutoff) b
cross join lateral (values
  ('91900000-0000-4000-8000-000000000001'::uuid, b.cutoff - interval '31 seconds'),
  ('91900000-0000-4000-8000-000000000002', b.cutoff - interval '30 seconds'),
  ('91900000-0000-4000-8000-000000000003', b.cutoff - interval '29 seconds'),
  ('91900000-0000-4000-8000-000000000004', transaction_timestamp() - interval '10 seconds')
) as f(user_id, last_call);

do $$
declare
  cutoff constant timestamptz := current_setting('jadis.test.purge_cutoff')::timestamptz;
  first_user constant uuid := '91900000-0000-4000-8000-000000000001';
  eligible constant jsonb := '{"invite_codes":1,"invite_attempts":1,"discovery_limits":1}';
  empty_result constant jsonb := '{"invite_codes":0,"invite_attempts":0,"discovery_limits":0}';
  invalid_cutoff timestamptz;
  result jsonb;
  flag boolean;
begin
  foreach invalid_cutoff in array array[
    null::timestamptz, 'infinity', '-infinity', transaction_timestamp() + interval '1 second'
  ] loop
    begin
      perform 1 from jadis_private.purge_expired_pilot_data(invalid_cutoff, false);
      raise exception 'An invalid purge cutoff was accepted';
    exception when invalid_parameter_value then
      null;
    end;
  end loop;

  select jsonb_object_agg(p.dataset, p.affected_count) into result
  from jadis_private.purge_expired_pilot_data(cutoff) p;
  if result is distinct from eligible then
    raise exception 'Default simulation did not identify precisely the expired technical rows: %', result;
  end if;

  foreach flag in array array[true, null]::boolean[] loop
    select jsonb_object_agg(p.dataset, p.affected_count) into result
    from jadis_private.purge_expired_pilot_data(cutoff, flag) p;
    if result is distinct from eligible then
      raise exception 'Explicit dry run or NULL did not match the default simulation: %', result;
    end if;
  end loop;

  if not exists (select 1 from jadis_private.invite_codes c where c.code_hash = repeat('a', 64))
    or not exists (select 1 from jadis_private.invite_attempts a where a.user_id = first_user)
    or not exists (select 1 from jadis_private.discovery_limits l where l.user_id = first_user)
  then
    raise exception 'The dry run removed eligible rows';
  end if;

  select jsonb_object_agg(p.dataset, p.affected_count) into result
  from jadis_private.purge_expired_pilot_data(cutoff, false) p;
  if result is distinct from eligible
    or exists (select 1 from jadis_private.invite_codes c where c.code_hash = repeat('a', 64))
    or exists (select 1 from jadis_private.invite_attempts a where a.user_id = first_user)
    or exists (select 1 from jadis_private.discovery_limits l where l.user_id = first_user)
  then
    raise exception 'Purge did not remove precisely the simulated rows: %', result;
  end if;

  if (select count(*) from jadis_private.invite_codes c
        where c.code_hash in (select repeat(f.marker, 64) from unnest(array['b','c','d','e','f','7']) f(marker))) <> 6
    or (select count(*) from jadis_private.invite_attempts a where a.user_id in (
      '91900000-0000-4000-8000-000000000002',
      '91900000-0000-4000-8000-000000000003',
      '91900000-0000-4000-8000-000000000004'
    )) <> 3
    or (select count(*) from jadis_private.discovery_limits l where l.user_id in (
      '91900000-0000-4000-8000-000000000002',
      '91900000-0000-4000-8000-000000000003',
      '91900000-0000-4000-8000-000000000004'
    )) <> 3
    or not exists (select 1 from auth.users u where u.id = first_user)
    or not exists (select 1 from public.beta_members m where m.user_id = first_user)
    or not exists (select 1 from public.profiles p where p.id = first_user)
  then
    raise exception 'Purge removed rows at or after their eligibility boundary, consumed invitations or member data';
  end if;

  select jsonb_object_agg(p.dataset, p.affected_count) into result
  from jadis_private.purge_expired_pilot_data(cutoff, false) p;
  if result is distinct from empty_result then
    raise exception 'Repeated purge removed additional rows: %', result;
  end if;

  if has_function_privilege('anon', 'jadis_private.purge_expired_pilot_data(timestamptz,boolean)', 'execute')
    or has_function_privilege('authenticated', 'jadis_private.purge_expired_pilot_data(timestamptz,boolean)', 'execute')
    or to_regprocedure('public.purge_expired_pilot_data(timestamptz,boolean)') is not null
    or exists (select 1 from pg_proc p
      where p.oid = 'jadis_private.purge_expired_pilot_data(timestamptz,boolean)'::regprocedure
        and p.prosecdef)
  then
    raise exception 'Pilot data purge must remain private and use invoker privileges';
  end if;
end;
$$;

create role jadis_minimization_test_nonowner;
grant usage on schema jadis_private to jadis_minimization_test_nonowner;
grant execute on function jadis_private.purge_expired_pilot_data(timestamptz, boolean)
to jadis_minimization_test_nonowner;
set local role jadis_minimization_test_nonowner;
do $$
declare
  rejection text;
begin
  perform 1 from jadis_private.purge_expired_pilot_data(current_setting('jadis.test.purge_cutoff')::timestamptz);
  raise exception 'A nonowner executed the purge simulation';
exception when insufficient_privilege then
  get stacked diagnostics rejection = message_text;
  if rejection <> 'Pilot data purge is restricted to the function owner' then raise; end if;
end;
$$;
rollback;

\echo 'Pilot data minimization checks passed.'
