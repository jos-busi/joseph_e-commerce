// Data layer. Reads the catalogue and saves orders and repair bookings to Supabase.
// While js/config.js is empty, the site uses the built-in catalogue and keeps
// orders and bookings in the browser only.

const PRODUCT_BUCKET = "product-images";
let supabaseClient = null;

const ICONS = { sportswear: "🏃", tshirts: "👕", shirts: "👔", trousers: "👖", shoes: "👟", footballs: "⚽" };

function backendEnabled() {
  return Boolean(BACKEND.url && BACKEND.anonKey && window.supabase);
}

function db() {
  if (!supabaseClient) {
    supabaseClient = window.supabase.createClient(BACKEND.url, BACKEND.anonKey);
  }
  return supabaseClient;
}

// Converts a database row into the shape the shop pages use.
function mapProduct(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    sizes: row.sizes || [],
    badge: row.badge || "",
    desc: row.description || "",
    brand: row.brand || "",
    colour: row.colour || "",
    material: row.material || "",
    stock: row.stock,
    images: row.images || [],
    icon: ICONS[row.category] || "🛍️",
    color: "#e8f7fd",
  };
}

// Loads active products from the database (when connected) and refreshes the header badge.
async function loadCatalog() {
  if (backendEnabled()) {
    const { data, error } = await db()
      .from("products")
      .select("*")
      .eq("active", true)
      .order("created_at", { ascending: false });
    if (error) {
      console.error(error);
      PRODUCTS = [];
      showToast("Could not load products. Please refresh the page.");
    } else {
      PRODUCTS = data.map(mapProduct);
    }
  }
  updateCartBadge();
}

// Pickup stations that are open for orders (from the database, or the built-in list).
async function loadPickupStations() {
  if (!backendEnabled()) return PICKUP_STATIONS_FALLBACK;
  const { data, error } = await db()
    .from("pickup_stations")
    .select("*")
    .eq("active", true)
    .order("id");
  if (error) {
    console.error(error);
    return [];
  }
  return data.map((s) => ({
    id: s.id,
    name: s.name,
    areas: s.areas,
    readyHours: s.ready_hours,
    active: s.active,
    homeDeliveryFee: s.home_delivery_fee == null ? null : Number(s.home_delivery_fee),
  }));
}

// Returns { ok: true, readyBy } or { ok: false, error: <message for the customer> }.
async function saveOrder(order) {
  if (!backendEnabled()) {
    const orders = readJSON(ORDERS_KEY, []);
    orders.push(order);
    writeJSON(ORDERS_KEY, orders);
    return { ok: true, readyBy: null };
  }
  // place_order (supabase/schema.sql) checks stock, reduces it, sets fees and ready time, and saves the order.
  const { data, error } = await db().rpc("place_order", {
    order_data: {
      id: order.id,
      customer: order.customer,
      delivery: order.delivery,
      payment: order.payment,
      station_id: order.stationId || null,
      area: order.area || null,
      items: order.items.map((i) => ({ id: i.id, name: i.name, size: i.size, qty: i.qty })),
      delivery_fee: order.deliveryFee,
    },
  });
  if (error) {
    console.error(error);
    const shopMessage = (error.message || "").startsWith("Sorry") || (error.message || "").startsWith("Please");
    return {
      ok: false,
      error: shopMessage
        ? error.message
        : "We couldn't send your order. Please try again, or contact us on WhatsApp.",
    };
  }
  return { ok: true, readyBy: data.ready_by };
}

async function saveRepairBooking(booking) {
  if (!backendEnabled()) {
    const bookings = readJSON(REPAIRS_KEY, []);
    bookings.push(booking);
    writeJSON(REPAIRS_KEY, bookings);
    return { ok: true };
  }
  const { error } = await db()
    .from("repair_bookings")
    .insert({ id: booking.id, booking, status: "pending" });
  if (error) {
    console.error(error);
    return { ok: false, error: "We couldn't send your booking. Please try again, or contact us on WhatsApp." };
  }
  return { ok: true };
}
