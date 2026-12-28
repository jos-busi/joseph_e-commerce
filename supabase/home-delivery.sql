-- MM Happy Shop: home delivery is served by the Kalobeyei station only, at KSh 20.
-- Run after pickup-stations.sql.

-- A station with a home delivery fee delivers to its customers' homes.
alter table public.pickup_stations add column if not exists home_delivery_fee numeric(10,2);
update public.pickup_stations set home_delivery_fee = 20 where id = 'kalobeyei';

-- Places an order. Pickup-station orders take the area fee; home delivery takes the station's
-- home delivery fee. Both use the station's ready time (Kenya time, 08:00-16:00 working hours).
create or replace function public.place_order(order_data jsonb)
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
  if delivery not in ('station', 'delivery', 'pickup') then
    raise exception 'Please choose how you want to receive your order.';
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
  elsif delivery = 'delivery' then
    select * into station from public.pickup_stations
      where id = order_data->>'station_id' and active and home_delivery_fee is not null;
    if not found then
      raise exception 'Sorry, home delivery is not available right now.';
    end if;
    fee := station.home_delivery_fee;
  end if;

  if delivery in ('station', 'delivery') then
    local_ready := (now() at time zone 'Africa/Nairobi') + make_interval(hours => station.ready_hours);
    if local_ready::time > time '16:00' then
      local_ready := (local_ready::date + 1) + time '08:00';
    elsif local_ready::time < time '08:00' then
      local_ready := local_ready::date + time '08:00';
    end if;
    ready := local_ready at time zone 'Africa/Nairobi';

    if delivery = 'station' then
      insert into public.sms_outbox (phone, message) values (
        customer->>'phone',
        format('MM Happy Shop: order %s received. Ready for collection at %s from %s. Bring your order ID and name.',
          order_id, station.name, to_char(local_ready, 'DD Mon HH24:MI')));
    end if;
  end if;

  insert into public.orders (id, customer, delivery, payment, items, subtotal, delivery_fee, total, status,
                             station_id, area, ready_by)
  values (
    order_id, customer, delivery, payment, lines, subtotal, fee, subtotal + fee, 'pending',
    case when delivery in ('station', 'delivery') then station.id end,
    case when delivery = 'station' then order_data->>'area' end,
    ready
  );

  return jsonb_build_object('id', order_id, 'ready_by', ready);
end;
$$;

grant execute on function public.place_order(jsonb) to anon, authenticated;
