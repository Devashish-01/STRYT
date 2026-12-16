-- Rollback for 20261216100600_sec_06_catalog_reservation_ownership.sql
-- Restores the previous reserve_catalog_items(jsonb) and reserve_catalog_item(text) wrappers if needed.

drop function if exists public.reserve_catalog_items(jsonb, text, text);

create or replace function public.reserve_catalog_items(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item record;
  v_row public.catalog_items%rowtype;
begin
  if p_items is null then return; end if;
  for v_item in
    select * from jsonb_to_recordset(p_items) as x(catalog_item_id text, quantity int)
  loop
    if v_item.catalog_item_id is null or coalesce(v_item.quantity, 0) <= 0 then continue; end if;
    select * into v_row from public.catalog_items where id::text = v_item.catalog_item_id for update;
    if not found or v_row.inventory_type is distinct from 'FINITE' then continue; end if;
    if coalesce(v_row.quantity, 0) < v_item.quantity then raise exception 'INSUFFICIENT_STOCK: %', v_row.name; end if;
    update public.catalog_items
       set quantity = v_row.quantity - v_item.quantity,
           stock_status = case when v_row.quantity - v_item.quantity <= 0 then 'OUT_OF_STOCK'::public.stock_status else stock_status end
     where id = v_row.id;
  end loop;
end;
$$;
revoke all on function public.reserve_catalog_items(jsonb) from public, anon, authenticated;
grant execute on function public.reserve_catalog_items(jsonb) to postgres, service_role;
