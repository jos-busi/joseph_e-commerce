-- MM Happy Shop: admin records a pay-on-collection payment.
-- Run in the Supabase SQL Editor after the earlier SQL files.
--
-- Only works for admins, and only for orders whose payment is "collect" (paid in person at the station).
-- Online payments (Paystack) are recorded automatically by paystack-verify and must not be set here.

create or replace function public.admin_mark_collected_paid(p_order text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Only the shop admin can record payments.';
  end if;

  select * into o from public.orders where id = p_order for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if o.payment <> 'collect' then
    raise exception 'Only pay-on-collection orders can be recorded here. Online payments are recorded automatically.';
  end if;
  if o.payment_status = 'paid' then
    return 'already paid';
  end if;

  update public.orders set payment_status = 'paid', paid_at = now() where id = p_order;
  return 'paid';
end;
$$;

revoke execute on function public.admin_mark_collected_paid(text) from public, anon;
grant execute on function public.admin_mark_collected_paid(text) to authenticated;
