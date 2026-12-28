-- MM Happy Shop: pickup stations, partner logins, SMS queue.
-- Run once in the Supabase dashboard (SQL Editor > New query > paste > Run), after schema.sql.
-- Afterwards, sign out and back in to the admin page so the new admin role takes effect.

-- ---------- Roles ----------
-- "admin" is the shop owner. "partner" is a pickup station's staff member.
-- Existing users (the owner) become admins.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where coalesce(raw_app_meta_data->>'role', '') = '';

create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt()->'app_metadata'->>'role', '') = 'admin';
$$;

create or replace function public.partner_station()
returns text
language sql
stable
as $$
  select case when auth.jwt()->'app_metadata'->>'role' = 'partner'
              then auth.jwt()->'app_metadata'->>'station' end;
$$;

-- Only the admin manages products, orders, repair bookings and photos (previously any signed-in user).
drop policy if exists "Admin can view all products" on public.products;
drop policy if exists "Admin can add, edit and delete products" on public.products;
create policy "Admin can view all products" on public.products for select to authenticated
  using (is_admin());
create policy "Admin can add, edit and delete products" on public.products for all to authenticated
  using (is_admin()) with check (is_admin());

drop policy if exists "Admin manages orders" on public.orders;
create policy "Admin manages orders" on public.orders for all to authenticated
  using (is_admin()) with check (is_admin());

drop policy if exists "Admin manages repair bookings" on public.repair_bookings;
create policy "Admin manages repair bookings" on public.repair_bookings for all to authenticated
  using (is_admin()) with check (is_admin());

drop policy if exists "Admin uploads product photos" on storage.objects;
drop policy if exists "Admin updates product photos" on storage.objects;
drop policy if exists "Admin deletes product photos" on storage.objects;
create policy "Admin uploads product photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and is_admin());
create policy "Admin updates product photos" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and is_admin());
create policy "Admin deletes product photos" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and is_admin());

-- ---------- Pickup stations ----------
create table if not exists public.pickup_stations (
  id          text primary key,              -- e.g. 'kalobeyei'
  name        text not null,
  areas       jsonb not null,                -- [{ "name": "Kakuma 1", "fee": 150 }, ...]
  ready_hours integer not null check (ready_hours > 0),
  active      boolean not null default true
);

alter table public.pickup_stations enable row level security;

create policy "Shoppers see active stations" on public.pickup_stations for select to anon, authenticated
  using (active = true);
create policy "Admin manages stations" on public.pickup_stations for all to authenticated
  using (is_admin()) with check (is_admin());

insert into public.pickup_stations (id, name, areas, ready_hours, active) values
  ('kalobeyei', 'Kalobeyei station',
   '[{"name":"Kalobeyei Village 1","fee":0},{"name":"Kalobeyei Village 2","fee":0},{"name":"Kalobeyei Village 3","fee":0}]',
   5, true),
  ('kakuma', 'Kakuma station',
   '[{"name":"Kakuma 1","fee":150},{"name":"Kakuma 2","fee":100},{"name":"Kakuma 3","fee":100},{"name":"Kakuma 4","fee":100}]',
   12, true)
on conflict (id) do nothing;

-- ---------- Orders: station columns and payment choice ----------
alter table public.orders add column if not exists station_id text references public.pickup_stations(id);
alter table public.orders add column if not exists area text;
alter table public.orders add column if not exists ready_by timestamptz;

-- Partners see only orders for their own station.
create policy "Partners see their station's orders" on public.orders for select to authenticated
  using (station_id is not null and station_id = partner_station());

-- ---------- SMS queue ----------
-- Messages are saved here. A sender (to be connected to an SMS provider) sends them.
create table if not exists public.sms_outbox (
  id         bigint generated always as identity primary key,
  phone      text not null,
  message    text not null,
  status     text not null default 'queued',
  created_at timestamptz not null default now()
);

alter table public.sms_outbox enable row level security;
create policy "Admin sees messages" on public.sms_outbox for select to authenticated
  using (is_admin());

-- ---------- Place an order (replaces the earlier version) ----------
-- Checks stock, reduces it, takes fees from the database, works out the ready time
-- (Kenya time, 08:00-16:00 working hours) and queues an SMS for pickup-station orders.
drop function if exists public.place_order(jsonb);
create function public.place_order(order_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  item        jsonb;
  prod        public.products%rowtype;
  qty         integer;
  lines       jsonb := '[]'::jsonb;
  subtotal    numeric(10,2) := 0;
  fee         numeric(10,2) := 0;
  delivery    text := order_data->>'delivery';
  payment     text := order_data->>'payment';
  order_id    text := order_data->>'id';
  customer    jsonb := order_data->'customer';
  station     public.pickup_stations%rowtype;
  area_entry  jsonb;
  local_ready timestamp;
  ready       timestamptz := null;
begin
  if jsonb_array_length(coalesce(order_data->'items', '[]'::jsonb)) = 0 then
    raise exception 'Your cart is empty.';
  end if;
  if payment not in ('mpesa', 'transfer', 'collect') then
    raise exception 'Please choose a payment method.';
  end if;
  if payment = 'collect' and delivery <> 'station' then
    raise exception 'Pay on collection is only available with a pickup station.';
  end if;

  for item in select * from jsonb_array_elements(order_data->'items') loop
    qty := (item->>'qty')::integer;
    if qty is null or qty < 1 then
      raise exception 'Invalid quantity in your cart.';
    end if;

    -- Lock the product row so two shoppers can't buy the last piece at the same time.
    select * into prod from public.products where id = (item->>'id')::uuid for update;
    if not found or not prod.active then
      raise exception 'Sorry, % is no longer available.', coalesce(item->>'name', 'an item');
    end if;
    if prod.stock < qty then
      raise exception 'Sorry, only % left of %.', prod.stock, prod.name;
    end if;

    update public.products set stock = stock - qty where id = prod.id;

    subtotal := subtotal + prod.price * qty;
    lines := lines || jsonb_build_array(jsonb_build_object(
      'id', prod.id, 'name', prod.name, 'size', item->>'size', 'qty', qty,
      'unitPrice', prod.price, 'lineTotal', prod.price * qty));
  end loop;

  if delivery = 'station' then
    select * into station from public.pickup_stations
      where id = order_data->>'station_id' and active;
    if not found then
      raise exception 'Sorry, that pickup station is not serving right now. Please choose another.';
    end if;

    select a into area_entry from jsonb_array_elements(station.areas) a
      where a->>'name' = order_data->>'area' limit 1;
    if area_entry is null then
      raise exception 'Please choose a pickup area.';
    end if;
    fee := (area_entry->>'fee')::numeric;

    -- Ready after ready_hours of Kenya time. Outside 08:00-16:00 it moves to opening time.
    local_ready := (now() at time zone 'Africa/Nairobi') + make_interval(hours => station.ready_hours);
    if local_ready::time > time '16:00' then
      local_ready := (local_ready::date + 1) + time '08:00';
    elsif local_ready::time < time '08:00' then
      local_ready := local_ready::date + time '08:00';
    end if;
    ready := local_ready at time zone 'Africa/Nairobi';

    insert into public.sms_outbox (phone, message) values (
      customer->>'phone',
      format('MM Happy Shop: order %s received. Ready for collection at %s from %s. Bring your order ID and name.',
        order_id, station.name, to_char(local_ready, 'DD Mon HH24:MI')));
  elsif delivery = 'delivery' then
    fee := coalesce((order_data->>'delivery_fee')::numeric, 0);
  end if;

  insert into public.orders (id, customer, delivery, payment, items, subtotal, delivery_fee, total, status,
                             station_id, area, ready_by)
  values (
    order_id, customer, delivery, payment, lines, subtotal, fee, subtotal + fee, 'pending',
    case when delivery = 'station' then station.id end,
    case when delivery = 'station' then order_data->>'area' end,
    ready
  );

  return jsonb_build_object('id', order_id, 'ready_by', ready);
end;
$$;

grant execute on function public.place_order(jsonb) to anon, authenticated;

-- ---------- Partner: change an order's status ----------
-- Partners can mark their station's orders "ready" (sends an SMS) or "completed" (collected).
create or replace function public.partner_set_order_status(p_order text, p_status text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders%rowtype;
begin
  if p_status not in ('ready', 'completed') then
    raise exception 'Unknown status.';
  end if;

  select * into o from public.orders where id = p_order;
  if not found then
    raise exception 'Order not found.';
  end if;
  if not public.is_admin() and (o.station_id is null or o.station_id <> public.partner_station()) then
    raise exception 'This order is not for your station.';
  end if;

  update public.orders set status = p_status where id = p_order;

  if p_status = 'ready' then
    insert into public.sms_outbox (phone, message) values (
      o.customer->>'phone',
      format('MM Happy Shop: order %s is ready for collection at %s. Bring your order ID and name.',
        o.id, (select name from public.pickup_stations where id = o.station_id)));
  end if;

  return p_status;
end;
$$;

grant execute on function public.partner_set_order_status(text, text) to authenticated;
