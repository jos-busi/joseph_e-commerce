// Admin dashboard: sign in, manage products with photos, review orders and repair bookings.
// Access is enforced by Supabase Auth and row-level security (supabase/schema.sql), not by this page.

const $ = (id) => document.getElementById(id);

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const STATUSES = ["pending", "confirmed", "in progress", "ready", "completed", "cancelled"];
const AIR_LABELS = {
  fast: "Goes flat quickly",
  slow: "Loses air slowly",
  never: "Won't hold air at all",
  none: "Not losing air",
};

let productsCache = [];
let photos = []; // [{ url, file, preview }]. url is set for photos already uploaded.

function categoryName(id) {
  const c = CATEGORIES.find((cat) => cat.id === id);
  return c ? c.name : id;
}

function fillCategories() {
  $("p-category").innerHTML = CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
}

function statusSelect(kind, id, current) {
  return `<select class="status-select" data-status-kind="${kind}" data-id="${esc(id)}">
    ${STATUSES.map((s) => `<option ${s === current ? "selected" : ""}>${s}</option>`).join("")}
  </select>`;
}

function showDashboard(signedIn) {
  $("login-view").classList.toggle("hidden", signedIn);
  $("dash-view").classList.toggle("hidden", !signedIn);
  $("logout-btn").classList.toggle("hidden", !signedIn);
}

// ---------- Products ----------

async function loadProducts() {
  const { data, error } = await db()
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    showToast("Could not load products: " + error.message);
    return;
  }
  productsCache = data;
  $("product-rows").innerHTML = data.length
    ? data.map((p) => `
      <tr>
        <td>${p.images && p.images[0]
          ? `<img class="thumb" src="${esc(p.images[0])}" alt="">`
          : `<span class="thumb thumb-empty">No photo</span>`}</td>
        <td><strong>${esc(p.name)}</strong><div class="muted small">${esc(p.brand || "")}</div></td>
        <td>${esc(categoryName(p.category))}</td>
        <td>${money(p.price)}</td>
        <td>${p.stock}</td>
        <td>${p.active ? "Yes" : "No"}</td>
        <td class="actions">
          <button class="btn small outline" type="button" data-edit="${p.id}">Edit</button>
          <button class="btn small outline" type="button" data-delete="${p.id}">Delete</button>
        </td>
      </tr>`).join("")
    : `<tr><td colspan="7" class="muted">No products yet. Click “Add product” to start.</td></tr>`;
}

function openForm(product) {
  $("product-form").reset();
  $("product-error").textContent = "";
  $("form-title").textContent = product ? "Edit product" : "Add product";
  $("p-id").value = product ? product.id : "";
  $("p-name").value = product ? product.name : "";
  $("p-category").value = product ? product.category : CATEGORIES[0].id;
  $("p-price").value = product ? product.price : "";
  $("p-stock").value = product ? product.stock : 0;
  $("p-brand").value = product ? product.brand || "" : "";
  $("p-colour").value = product ? product.colour || "" : "";
  $("p-material").value = product ? product.material || "" : "";
  $("p-badge").value = product ? product.badge || "" : "";
  $("p-sizes").value = product ? (product.sizes || []).join(", ") : "";
  $("p-desc").value = product ? product.description || "" : "";
  $("p-active").checked = product ? product.active : true;
  photos = product ? (product.images || []).map((url) => ({ url, file: null, preview: url })) : [];
  renderPhotos();
  $("product-panel").classList.remove("hidden");
  $("product-panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeForm() {
  $("product-panel").classList.add("hidden");
  photos = [];
  renderPhotos();
}

function renderPhotos() {
  $("photo-previews").innerHTML = photos.map((ph, i) => `
    <figure class="photo">
      <img src="${esc(ph.preview)}" alt="">
      ${i === 0 ? `<span class="tag">Main</span>` : ""}
      <div class="photo-actions">
        <button type="button" data-action="left" data-i="${i}" ${i === 0 ? "disabled" : ""} aria-label="Move left">◀</button>
        <button type="button" data-action="right" data-i="${i}" ${i === photos.length - 1 ? "disabled" : ""} aria-label="Move right">▶</button>
        <button type="button" data-action="remove" data-i="${i}" aria-label="Remove photo">✕</button>
      </div>
    </figure>`).join("");
}

// Shrinks a photo before upload: at most 1000px on the long side, as WebP. Keeps the shop fast on phones.
// Falls back to the original file if the browser can't do it.
async function shrinkPhoto(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
    if (!blob || blob.type !== "image/webp") return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
  } catch {
    return file;
  }
}

async function uploadPhoto(original) {
  const file = await shrinkPhoto(original);
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
  const { error } = await db().storage.from(PRODUCT_BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: "3600",
  });
  if (error) throw error;
  return db().storage.from(PRODUCT_BUCKET).getPublicUrl(path).data.publicUrl;
}

$("new-product-btn").addEventListener("click", () => openForm(null));
$("cancel-product").addEventListener("click", closeForm);

$("product-rows").addEventListener("click", async (e) => {
  const edit = e.target.closest("[data-edit]");
  if (edit) {
    openForm(productsCache.find((p) => p.id === edit.dataset.edit));
    return;
  }
  const del = e.target.closest("[data-delete]");
  if (del) {
    if (!confirm("Delete this product? This cannot be undone.")) return;
    const { error } = await db().from("products").delete().eq("id", del.dataset.delete);
    if (error) {
      showToast("Could not delete: " + error.message);
      return;
    }
    showToast("Product deleted");
    loadProducts();
  }
});

$("p-photos").addEventListener("change", (e) => {
  const problems = [];
  for (const file of e.target.files) {
    if (!file.type.startsWith("image/")) problems.push(`${file.name} is not an image`);
    else if (file.size > MAX_PHOTO_BYTES) problems.push(`${file.name} is over 5 MB`);
    else photos.push({ url: null, file, preview: URL.createObjectURL(file) });
  }
  e.target.value = "";
  renderPhotos();
  if (problems.length) showToast(problems.join(". "));
});

$("photo-previews").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const i = Number(btn.dataset.i);
  if (btn.dataset.action === "remove") photos.splice(i, 1);
  if (btn.dataset.action === "left" && i > 0) [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]];
  if (btn.dataset.action === "right" && i < photos.length - 1) [photos[i + 1], photos[i]] = [photos[i], photos[i + 1]];
  renderPhotos();
});

$("product-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = $("product-error");
  errEl.textContent = "";

  const name = $("p-name").value.trim();
  const priceText = $("p-price").value;
  const price = Number(priceText);
  const stock = Number($("p-stock").value || 0);

  if (!name) {
    errEl.textContent = "Enter the product name.";
    return;
  }
  if (priceText === "" || !(price >= 0)) {
    errEl.textContent = "Enter a valid price.";
    return;
  }
  if (!Number.isInteger(stock) || stock < 0) {
    errEl.textContent = "Stock must be a whole number, 0 or more.";
    return;
  }

  const btn = $("save-product");
  btn.disabled = true;
  btn.textContent = "Saving…";
  try {
    const images = [];
    for (const photo of photos) {
      images.push(photo.url || (await uploadPhoto(photo.file)));
    }

    const row = {
      name,
      category: $("p-category").value,
      price,
      stock,
      brand: $("p-brand").value.trim(),
      colour: $("p-colour").value.trim(),
      material: $("p-material").value.trim(),
      badge: $("p-badge").value.trim(),
      description: $("p-desc").value.trim(),
      sizes: $("p-sizes").value.split(",").map((s) => s.trim()).filter(Boolean),
      active: $("p-active").checked,
      images,
    };

    const id = $("p-id").value;
    const { error } = id
      ? await db().from("products").update(row).eq("id", id)
      : await db().from("products").insert(row);
    if (error) throw error;

    closeForm();
    showToast("Product saved");
    loadProducts();
  } catch (err) {
    console.error(err);
    errEl.textContent = "Could not save the product: " + (err.message || err);
  } finally {
    btn.disabled = false;
    btn.textContent = "Save product";
  }
});

// ---------- Pickup stations ----------

async function loadStations() {
  const { data, error } = await db()
    .from("pickup_stations")
    .select("*")
    .order("id");
  if (error) {
    showToast("Could not load pickup stations: " + error.message);
    return;
  }
  $("station-rows").innerHTML = data.length
    ? data.map((s) => `
      <tr>
        <td><strong>${esc(s.name)}</strong><div class="muted small">${esc(s.group_name || "")}</div></td>
        <td>${money(s.fee)}${s.home_delivery_fee !== null ? `<div class="muted small">Home delivery: ${money(s.home_delivery_fee)}</div>` : ""}</td>
        <td>${s.ready_hours} hours</td>
        <td>
          <button class="btn small ${s.active ? "" : "outline"}" type="button" data-station-toggle="${esc(s.id)}" data-active="${s.active}">
            ${s.active ? "On: serving customers" : "Off: hidden from checkout"}
          </button>
        </td>
      </tr>`).join("")
    : `<tr><td colspan="4" class="muted">No pickup stations yet.</td></tr>`;
}

$("station-rows").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-station-toggle]");
  if (!btn) return;
  const makeActive = btn.dataset.active !== "true";
  const { error } = await db()
    .from("pickup_stations")
    .update({ active: makeActive })
    .eq("id", btn.dataset.stationToggle);
  if (error) {
    showToast("Could not change the station: " + error.message);
    return;
  }
  showToast(makeActive ? "Station is serving customers again" : "Station is hidden from checkout");
  loadStations();
});

// ---------- Orders ----------

function orderDeliveryText(o) {
  if (o.delivery === "delivery") return "Deliver to: " + esc(o.customer.address);
  if (o.delivery === "station") {
    return `Pickup: ${esc(o.area || "")}${o.ready_by ? "<br>Ready by " + esc(formatKenyaTime(o.ready_by)) : ""}`;
  }
  return "Pickup at shop";
}

async function loadOrders() {
  const { data, error } = await db()
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    showToast("Could not load orders: " + error.message);
    return;
  }
  $("order-rows").innerHTML = data.length
    ? data.map((o) => `
      <tr>
        <td><strong>${esc(o.id)}</strong><div class="muted small">${new Date(o.created_at).toLocaleString()}</div></td>
        <td>${esc(o.customer.name)}
          <div class="muted small">${esc(o.customer.phone)}${o.customer.email ? " · " + esc(o.customer.email) : ""}</div>
          <div class="small">${orderDeliveryText(o)}</div>
          ${o.customer.notes ? `<div class="muted small">Notes: ${esc(o.customer.notes)}</div>` : ""}
        </td>
        <td>${o.items.map((i) => `${esc(i.name)}${i.size ? " (" + esc(i.size) + ")" : ""} × ${i.qty}`).join("<br>")}</td>
        <td>${money(o.total)}<div class="muted small">${PAYMENT_LABELS[o.payment] || esc(o.payment)}</div>${paymentStatusHtml(o)}</td>
        <td>${statusSelect("orders", o.id, o.status)}</td>
      </tr>`).join("")
    : `<tr><td colspan="5" class="muted">No orders yet.</td></tr>`;
}

// Payment state under the total. Pay-on-collection orders get a "Mark as paid" button.
function paymentStatusHtml(o) {
  if (o.payment === "collect") {
    if (o.payment_status === "paid") {
      const when = o.paid_at ? " " + new Date(o.paid_at).toLocaleString() : "";
      return `<div class="small" style="color:#2EAD5C;font-weight:600">Paid${esc(when)}</div>`;
    }
    return `<div class="small">Not paid yet</div>
      <button type="button" class="btn" data-mark-paid="${esc(o.id)}">Mark as paid</button>`;
  }
  return `<div class="small">${esc(o.payment_status)}</div>`;
}

// "Mark as paid": the customer paid in person at the station.
$("order-rows").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-mark-paid]");
  if (!btn) return;
  if (!confirm("Mark this order as paid? Only do this once the customer has paid you in person.")) return;
  btn.disabled = true;
  const { error } = await db().rpc("admin_mark_collected_paid", { p_order: btn.dataset.markPaid });
  if (error) {
    showToast("Could not record payment: " + error.message);
    btn.disabled = false;
    return;
  }
  showToast("Payment recorded");
  loadOrders();
});

// ---------- Repair bookings ----------

async function loadRepairs() {
  const { data, error } = await db()
    .from("repair_bookings")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    showToast("Could not load repair bookings: " + error.message);
    return;
  }
  $("repair-rows").innerHTML = data.length
    ? data.map((r) => {
        const b = r.booking;
        const ball = b.ball || {};
        return `
      <tr>
        <td><strong>${esc(r.id)}</strong><div class="muted small">${new Date(r.created_at).toLocaleString()}</div></td>
        <td>${esc(b.name)}<div class="muted small">${esc(b.phone)}${b.email ? " · " + esc(b.email) : ""}</div></td>
        <td>${esc(b.serviceName)}
          <div class="small">${esc(ball.size || "")} · ${esc(ball.type || "")} · ${esc(ball.material || "")} · valve: ${esc(ball.valve || "")}</div>
          <div class="muted small">${esc(AIR_LABELS[ball.airloss] || "")}${ball.age ? " · Age: " + esc(ball.age) : ""}${ball.brand ? " · " + esc(ball.brand) : ""}</div>
        </td>
        <td>${esc(b.item)}${b.notes ? `<div class="muted small">Notes: ${esc(b.notes)}</div>` : ""}</td>
        <td class="small">Drop-off: ${b.method === "pickup" ? "collect from " + esc(b.address) : "customer brings to shop"}<br>
          Return: ${b.returnMethod === "delivery" ? "deliver to " + esc(b.address) : "customer collects"}
          ${b.date ? `<div class="muted">Preferred: ${esc(b.date)}</div>` : ""}
        </td>
        <td>${statusSelect("repairs", r.id, r.status)}</td>
      </tr>`;
      }).join("")
    : `<tr><td colspan="6" class="muted">No repair bookings yet.</td></tr>`;
}

// Status changes from the dropdowns in orders and repair bookings.
$("dash-view").addEventListener("change", async (e) => {
  const sel = e.target.closest("[data-status-kind]");
  if (!sel) return;
  const table = sel.dataset.statusKind === "orders" ? "orders" : "repair_bookings";
  const { error } = await db().from(table).update({ status: sel.value }).eq("id", sel.dataset.id);
  showToast(error ? "Could not update status: " + error.message : "Status updated");
});

document.querySelectorAll("[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b === btn));
    ["products", "orders", "stations", "repairs"].forEach((tab) => {
      $("tab-" + tab).classList.toggle("hidden", tab !== btn.dataset.tab);
    });
  });
});

// ---------- Sign in / out ----------

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("login-error").textContent = "";
  const { error } = await db().auth.signInWithPassword({
    email: $("login-email").value.trim(),
    password: $("login-password").value,
  });
  if (error) {
    $("login-error").textContent = "Sign-in failed: " + error.message;
    return;
  }
  $("login-password").value = "";
  if (!(await enterIfAdmin())) return;
});

// Only shop admins get the dashboard. Station staff sign in at partner.html.
async function enterIfAdmin() {
  const { data } = await db().auth.getSession();
  const session = data.session;
  if (session && session.user.app_metadata?.role !== "admin") {
    await db().auth.signOut();
    $("login-error").textContent = "This account is not an admin account. Station staff sign in at partner.html.";
    showDashboard(false);
    return false;
  }
  showDashboard(Boolean(session));
  if (session) loadAll();
  return Boolean(session);
}

$("logout-btn").addEventListener("click", async () => {
  await db().auth.signOut();
  closeForm();
  showDashboard(false);
});

function loadAll() {
  loadProducts();
  loadOrders();
  loadStations();
  loadRepairs();
}

async function initAdmin() {
  fillCategories();
  if (!backendEnabled()) {
    $("login-form").classList.add("hidden");
    $("login-error").textContent = "The database isn't connected yet. Add the Supabase URL and key to js/config.js.";
    showDashboard(false);
    return;
  }
  await enterIfAdmin();
}

initAdmin();
