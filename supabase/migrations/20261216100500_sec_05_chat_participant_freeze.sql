-- SEC-05: Freeze chat participant and subject identity columns on conversations UPDATE.
-- Prevents any participant from reassigning participant_a/participant_b to a third party or changing subject context.

create or replace function private.guard_conversation_identity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if (v_uid is not null or coalesce(auth.role(), '') in ('authenticated', 'anon'))
     and coalesce(auth.role(), '') is distinct from 'service_role'
     and not public.is_admin() then
    if new.participant_a is distinct from old.participant_a
       or new.participant_b is distinct from old.participant_b
       or new.subject_type is distinct from old.subject_type
       or new.subject_id is distinct from old.subject_id
       or new.subject_owner_id is distinct from old.subject_owner_id
       or new.created_at is distinct from old.created_at then
      raise exception 'CONVERSATION_IDENTITY_IMMUTABLE' using errcode = '42501';
    end if;

    if new.team_entity_id is distinct from old.team_entity_id then
      if new.team_entity_id is not null and (
        lower(coalesce(old.subject_type, '')) <> 'business'
        or new.team_entity_id is distinct from old.subject_id
        or not public.has_business_scope(old.subject_id, v_uid, 'leads')
      ) then
        raise exception 'CONVERSATION_IDENTITY_IMMUTABLE' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_conversation_identity() from public, anon, authenticated;

drop trigger if exists aa_guard_conversation_identity on public.conversations;
create trigger aa_guard_conversation_identity
  before update on public.conversations
  for each row execute function private.guard_conversation_identity();
