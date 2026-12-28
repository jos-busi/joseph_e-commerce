// Pickup station page: staff sign in, see their station's orders, mark them ready or collected.
// Access is enforced by Supabase Auth and row-level security (supabase/pickup-stations.sql), not by this page.

const $p = (id) => document.getElementById(id);

const PARTNER_STATUS = {
  pending: "Waiting to arrive",
  ready: "Ready for collection",
  completed: "Collected",
  cancelled: "Cancelled",
};

let ordersCache = [];

function showPartnerView(signedIn) {
  $p("login-view").classList.toggle("hidden", signedIn);
  $p("dash-view").classList.toggle("hidden", !signedIn);
  $p("logout-btn").classList.toggle("hidden", !signedIn);
}

// Only station staff get this page. Shop admins use admin.html.
async function enterIfPartner() {
  const { data } = await db().auth.getSession();
  const session = data.session;
  if (!session) {
    showPartnerView(false);
    return;
  }
  const meta = session.user.app_metadata || {};
  if (meta.role !== "partner" || !meta.station) {
    await db().auth.signOut();
    $p("login-error").textContent = "This account is not a station account. Shop admins sign in at admin.html.";
    showPartnerView(false);
    return;
  }
  const { data: station } = await db().from("pickup_stations").select("name").eq("id", meta.station).maybeSingle();
  $p("station-title").textContent = station ? station.name + ": orders" : "Orders";
  showPartnerView(true);
  loadStationOrders();
}

async function loadStationOrders() {
  const { data, error } = await db()
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) {
    showToast("Could not load orders: " + error.message);
    return;
  }
  ordersCache = data;
  renderOrders();
}

function renderOrders() {
  const q = $p("search").value.trim().toLowerCase();
  const list = ordersCache.filter((o) =>
    !q || o.id.toLowerCase().includes(q) || o.customer.name.toLowerCase().includes(q));

  $p("order-rows").innerHTML = list.length
    ? list.map((o) => {
        const payText = o.payment === "collect"
          ? `<strong>Collect ${money(o.total)}</strong><div class="muted small">M-Pesa on collection</div>`
          : `Paid online<div class="muted small">${PAYMENT_LABELS[o.payment] || esc(o.payment)}</div>`;
        const action = o.status === "pending"
          ? `<button class="btn small" type="button" data-mark="ready" data-id="${esc(o.id)}">Mark ready</button>`
          : o.status === "ready"
            ? `<button class="btn small" type="button" data-mark="completed" data-id="${esc(o.id)}">Mark collected</button>`
            : "";
        return `
      <tr>
        <td><strong>${esc(o.id)}</strong><div class="muted small">${o.delivery === "delivery" ? "Home delivery: " + esc(o.customer.address) : esc(o.area || "")}</div></td>
        <td>${esc(o.customer.name)}<div class="muted small">${esc(o.customer.phone)}</div></td>
        <td>${o.items.map((i) => `${esc(i.name)}${i.size ? " (" + esc(i.size) + ")" : ""} × ${i.qty}`).join("<br>")}</td>
        <td>${payText}</td>
        <td class="small">${o.ready_by ? esc(formatKenyaTime(o.ready_by)) : "—"}</td>
        <td>${esc(PARTNER_STATUS[o.status] || o.status)}</td>
        <td class="actions">${action}</td>
      </tr>`;
      }).join("")
    : `<tr><td colspan="7" class="muted">No orders found.</td></tr>`;
}

$p("search").addEventListener("input", renderOrders);

$p("order-rows").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-mark]");
  if (!btn) return;
  btn.disabled = true;
  $p("action-error").textContent = "";
  const { error } = await db().rpc("partner_set_order_status", {
    p_order: btn.dataset.id,
    p_status: btn.dataset.mark,
  });
  if (error) {
    $p("action-error").textContent = error.message;
    btn.disabled = false;
    return;
  }
  showToast(btn.dataset.mark === "ready" ? "Marked ready. The buyer will get a text." : "Marked collected");
  loadStationOrders();
});

$p("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $p("login-error").textContent = "";
  const { error } = await db().auth.signInWithPassword({
    email: $p("login-email").value.trim(),
    password: $p("login-password").value,
  });
  if (error) {
    $p("login-error").textContent = "Sign-in failed: " + error.message;
    return;
  }
  $p("login-password").value = "";
  enterIfPartner();
});

$p("logout-btn").addEventListener("click", async () => {
  await db().auth.signOut();
  showPartnerView(false);
});

if (backendEnabled()) {
  enterIfPartner();
} else {
  $p("login-form").classList.add("hidden");
  $p("login-error").textContent = "The database isn't connected yet. Add the Supabase URL and key to js/config.js.";
}
