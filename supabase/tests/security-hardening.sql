begin;

insert into auth.users (id, email_confirmed_at) values
  ('01800000-0000-4000-8000-000000000001', now()),
  ('01800000-0000-4000-8000-000000000002', now()),
  ('01800000-0000-4000-8000-000000000003', now()),
  ('01800000-0000-4000-8000-000000000004', null);
insert into public.profiles (id, display_name) values
  ('01800000-0000-4000-8000-000000000001', 'Auteur fictif'),
  ('01800000-0000-4000-8000-000000000002', 'Membre fictif'),
  ('01800000-0000-4000-8000-000000000003', 'Personne non invitée'),
  ('01800000-0000-4000-8000-000000000004', 'Email non confirmé');
insert into public.beta_members (user_id) values
  ('01800000-0000-4000-8000-000000000001'),
  ('01800000-0000-4000-8000-000000000002'),
  ('01800000-0000-4000-8000-000000000004');
insert into public.blocks (owner, target)
values ('01800000-0000-4000-8000-000000000001', '01800000-0000-4000-8000-000000000002');

do $$
begin
  if has_any_column_privilege('anon', 'public.reports', 'select,update,insert,references')
     or has_any_column_privilege('authenticated', 'public.reports', 'select,update,references')
     or has_table_privilege('authenticated', 'public.reports', 'delete,truncate,trigger')
     or not has_column_privilege('authenticated', 'public.reports', 'reporter', 'insert')
     or not has_column_privilege('authenticated', 'public.reports', 'target', 'insert')
     or not has_column_privilege('authenticated', 'public.reports', 'reason', 'insert')
     or has_column_privilege('authenticated', 'public.reports', 'id', 'insert')
     or has_column_privilege('authenticated', 'public.reports', 'created_at', 'insert')
     or has_function_privilege('authenticated', 'jadis_private.guard_report_submission()', 'execute')
  then raise exception 'Unexpected report submission privileges'; end if;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '01800000-0000-4000-8000-000000000003';
do $$
begin
  insert into public.reports (reporter, reason) values (auth.uid(), 'Motif de recette');
  raise exception 'Uninvited account submitted a report';
exception when insufficient_privilege then
  null;
end $$;

set local request.jwt.claim.sub = '01800000-0000-4000-8000-000000000004';
do $$
begin
  insert into public.reports (reporter, reason) values (auth.uid(), 'Motif de recette');
  raise exception 'Unconfirmed member submitted a report';
exception when insufficient_privilege then
  null;
end $$;

set local request.jwt.claim.sub = '01800000-0000-4000-8000-000000000001';
do $$
begin
  begin
    insert into public.reports (reporter, reason)
    values ('01800000-0000-4000-8000-000000000002', 'Motif de recette');
    raise exception 'Another member was recorded as the report author';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.reports (reporter, target, reason) values (auth.uid(), auth.uid(), 'Motif de recette');
    raise exception 'A self-report was persisted';
  exception when check_violation then null;
  end;
  begin
    insert into public.reports (reporter, reason) values (auth.uid(), E' \t\n');
    raise exception 'An empty reason was persisted';
  exception when check_violation then null;
  end;
end $$;

-- Reporting remains available after blocking and may omit a target.
insert into public.reports (reporter, target, reason)
values (auth.uid(), '01800000-0000-4000-8000-000000000002', E' \tMotif fictif normalisé\n');
insert into public.reports (reporter, reason)
select auth.uid(), 'Motif fictif ' || n from generate_series(1, 9) as n;
do $$
begin
  insert into public.reports (reporter, reason) values (auth.uid(), 'Motif supplémentaire');
  raise exception 'Report limit was not enforced';
exception when sqlstate 'PT429' then
  null;
end $$;

set local request.jwt.claim.sub = '01800000-0000-4000-8000-000000000002';
do $$
begin
  insert into public.reports (reporter, reason)
  select auth.uid(), 'Motif fictif groupé ' || n from generate_series(1, 11) as n;
  raise exception 'Bulk reports exceeded the limit';
exception when sqlstate 'PT429' then
  null;
end $$;
insert into public.reports (reporter, reason) values (auth.uid(), 'Motif d’un autre membre');

reset role;
do $$
begin
  if (select count(*) from public.reports where reporter = '01800000-0000-4000-8000-000000000001') <> 10
     or (select count(*) from public.reports where reporter = '01800000-0000-4000-8000-000000000002') <> 1
     or not exists (
       select 1 from public.reports where reporter = '01800000-0000-4000-8000-000000000001'
         and target = '01800000-0000-4000-8000-000000000002' and reason = 'Motif fictif normalisé'
         and created_at between transaction_timestamp() and clock_timestamp()
     )
  then raise exception 'Unexpected records after report validation and rate limiting'; end if;
end $$;

delete from auth.users where id = '01800000-0000-4000-8000-000000000001';
do $$
begin
  if exists (select 1 from public.reports where reporter = '01800000-0000-4000-8000-000000000001')
     or not exists (select 1 from public.reports where reporter = '01800000-0000-4000-8000-000000000002')
  then raise exception 'Unexpected reports after account deletion'; end if;
end $$;

rollback;
\echo 'Report submission safeguards passed.'
