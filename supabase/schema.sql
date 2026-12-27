-- MM Happy Shop database setup.
-- Run this once in the Supabase dashboard: SQL Editor > New query > paste > Run.
-- Already set up before? Run only the orders section near the middle of this file: the
-- "drop policy" line and the "place_order" function (through the grant line).
-- Then, in Authentication > Providers > Email, turn OFF "Allow new users to sign up"
-- and create the shop owner's login under Authentication > Users > Add user.

-- ---------- Products ----------
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  category    text not null,
  price       numeric(10,2) not null check (price >= 0),
  description text not null default '',
  brand       text not null default '',
  colour      text not null default '',
  material    text not null default '',
  badge       text not null default '',
  sizes       text[] not null default '{}',
  stock       integer not null default 0 check (stock >= 0),
  images      text[] not null default '{}',
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

alter table public.products enable row level security;

-- Shoppers see active products only; the signed-in admin sees and manages everything.
create policy "Shoppers can view active products"
  on public.products for select to anon, authenticated
  using (active = true);

create policy "Admin can view all products"
  on public.products for select to authenticated
  using (true);

create policy "Admin can add, edit and delete products"
  on public.products for all to authenticated
  using (true) with check (true);

-- ---------- Orders ----------
create table if not exists public.orders (
  id           text primary key,
  created_at   timestamptz not null default now(),
  customer     jsonb not null,
  delivery     text not null,
  payment      text not null,
  items        jsonb not null,
  subtotal     numeric(10,2) not null,
  delivery_fee numeric(10,2) not null default 0,
  total        numeric(10,2) not null,
  status       text not null default 'pending'
);

alter table public.orders enable row level security;

-- Only the admin can read or change orders. Shoppers place orders through place_order() below,
-- which checks and reduces stock in the same step.
drop policy if exists "Anyone can place an order" on public.orders;

create policy "Admin manages orders"
  on public.orders for all to authenticated
  using (true) with check (true);

-- Places an order: checks stock for every item, reduces it, saves the order.
-- Prices are read from the database, not from the browser.
create or replace function public.place_order(order_data jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  item     jsonb;
  prod     public.products%rowtype;
  qty      integer;
  lines    jsonb := '[]'::jsonb;
  subtotal numeric(10,2) := 0;
  fee      numeric(10,2) := coalesce((order_data->>'delivery_fee')::numeric, 0);
begin
  if jsonb_array_length(coalesce(order_data->'items', '[]'::jsonb)) = 0 then
    raise exception 'Your cart is empty.';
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

  insert into public.orders (id, customer, delivery, payment, items, subtotal, delivery_fee, total, status)
  values (
    order_data->>'id', order_data->'customer', order_data->>'delivery', order_data->>'payment',
    lines, subtotal, fee, subtotal + fee, 'pending'
  );

  return order_data->>'id';
end;
$$;

grant execute on function public.place_order(jsonb) to anon, authenticated;

-- ---------- Repair bookings ----------
create table if not exists public.repair_bookings (
  id         text primary key,
  created_at timestamptz not null default now(),
  booking    jsonb not null,
  status     text not null default 'pending'
);

alter table public.repair_bookings enable row level security;

create policy "Anyone can book a repair"
  on public.repair_bookings for insert to anon, authenticated
  with check (true);

create policy "Admin manages repair bookings"
  on public.repair_bookings for all to authenticated
  using (true) with check (true);

-- ---------- Product photos (Storage) ----------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

-- Photos are readable by everyone (public bucket). Only the admin can upload or remove them.
create policy "Admin uploads product photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images');

create policy "Admin updates product photos"
  on storage.objects for update to authenticated
  using (bucket_id = 'product-images');

create policy "Admin deletes product photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'product-images');
