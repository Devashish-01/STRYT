-- Accept uploads served from STRYT's own API domain (api.stryt.in) wherever a stored photo URL's host is checked.
-- The two Supabase project hosts stay allowed: existing rows use them, and so do app versions not yet updated.
-- Both definitions are production's live ones with only the host pattern changed. CREATE OR REPLACE keeps grants.

CREATE OR REPLACE FUNCTION private.is_trusted_stryt_upload_url(p_url text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select p_url ~ '^https://(gnswxlfmcwyhmzlfipql\.supabase\.co|laswruzdyqehziyupmdm\.supabase\.co|api\.stryt\.in)/storage/v1/object/public/uploads/[A-Za-z0-9_./%-]+$'
     and position('..' in p_url) = 0;
$function$;

CREATE OR REPLACE FUNCTION public.delivery_record_proof(p_delivery_id text, p_photo_url text, p_note text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_row public.appointment_deliveries%rowtype;
  v_a record;
  v_allowed boolean;
  v_due numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_row from public.appointment_deliveries where id = p_delivery_id for update;
  if not found then raise exception 'DELIVERY_NOT_FOUND'; end if;
  if v_uid is distinct from v_row.agent_user_id then raise exception 'NOT_AGENT'; end if;
  if v_row.status <> 'ARRIVED' then raise exception 'INVALID_TRANSITION'; end if;
  if v_row.handoff_verified then raise exception 'ALREADY_HANDED_OFF'; end if;

  select a.status, a.package_price, a.delivery_fee, a.payment_status, a.payment_amount, a.target_id into v_a
    from public.appointments a where a.id = v_row.appointment_id;
  if v_a.status is distinct from 'ACCEPTED' then raise exception 'ORDER_NOT_ACTIVE'; end if;

  select b.delivery_proof_allowed into v_allowed from public.businesses b where b.id = v_a.target_id;
  if not coalesce(v_allowed, false) then raise exception 'PROOF_NOT_ALLOWED'; end if;

  -- A door-step drop only works for an order that is already paid: nobody is there to hand money to.
  if v_a.payment_status is distinct from 'PENDING_CONFIRM' then
    v_due := coalesce(v_a.package_price, 0) + coalesce(v_a.delivery_fee, 0)
             - case when v_a.payment_status = 'PAID' then coalesce(v_a.payment_amount, 0) else 0 end;
    if v_due > 0 then raise exception 'PROOF_REQUIRES_PREPAID'; end if;
  end if;

  -- The rider must have actually waited for the customer.
  if v_row.arrived_at is null or v_row.arrived_at > now() - interval '5 minutes' then raise exception 'PROOF_TOO_EARLY'; end if;

  -- Proof URL must belong to this rider under STRYT's own Supabase Storage uploads bucket.
  if p_photo_url is null
     or length(p_photo_url) > 600
     or position('..' in p_photo_url) > 0
     or p_photo_url !~ ('^https://(gnswxlfmcwyhmzlfipql\.supabase\.co|laswruzdyqehziyupmdm\.supabase\.co|api\.stryt\.in)/storage/v1/object/public/uploads/' || v_uid || '/delivery-proof/[A-Za-z0-9._-]+$') then
    raise exception 'INVALID_PROOF_PHOTO';
  end if;

  update public.appointment_deliveries
     set proof_photo_url = p_photo_url,
         proof_note = nullif(left(btrim(coalesce(p_note, '')), 200), ''),
         proof_at = now()
   where id = p_delivery_id;
  return true;
end;
$function$;

-- Same rights as live today: signed-in callers only.
REVOKE ALL ON FUNCTION public.delivery_record_proof(text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delivery_record_proof(text, text, text) TO authenticated;
