-- SEC-08: Prevent callers from forging verified shop answers on business_qna insert.
-- Forces answer, answered_at, and upvotes to safe defaults on INSERT for non-admin client roles;
-- real answers still go through upd_qna / business_qna UPDATE by business owners or leads-scoped staff.

create or replace function private.guard_business_qna_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (auth.uid() is not null or coalesce(auth.role(), '') in ('authenticated', 'anon'))
     and coalesce(auth.role(), '') is distinct from 'service_role'
     and not public.is_admin() then
    new.answer := null;
    new.answered_at := null;
    new.upvotes := 0;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_business_qna_insert() from public, anon, authenticated;

drop trigger if exists aa_guard_business_qna_insert on public.business_qna;
create trigger aa_guard_business_qna_insert
  before insert on public.business_qna
  for each row execute function private.guard_business_qna_insert();
