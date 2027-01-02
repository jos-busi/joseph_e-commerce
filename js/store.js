// Shared helpers: cart storage, formatting, header badge, footer details.

const CART_KEY = "sporthub_cart";
const ORDERS_KEY = "sporthub_orders";
const REPAIRS_KEY = "sporthub_repairs";

function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function money(amount) {
  return STORE.currency + Number(amount).toFixed(2);
}

const PAYMENT_LABELS = {
  mpesa: "M-Pesa (paid now)",
  transfer: "Bank transfer (paid now)",
  collect: "M-Pesa when collecting",
  paystack: "Paid online (Paystack)",
};

// Kenya time (UTC+3, no daylight saving), e.g. "Mon 28 Dec, 14:30".
function formatKenyaTime(iso) {
  const d = new Date(new Date(iso).getTime() + 3 * 60 * 60 * 1000);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}, ${hh}:${mm}`;
}

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function findProduct(id) {
  return PRODUCTS.find((p) => p.id === id);
}

// ---------- Cart ----------

// Raw cart: [{ id, size, qty }]
function getCart() {
  return readJSON(CART_KEY, []);
}

function saveCart(cart) {
  writeJSON(CART_KEY, cart);
  updateCartBadge();
}

// Stock limit for a product, or null when the catalogue doesn't track stock.
function stockLimit(product) {
  return product && typeof product.stock === "number" ? product.stock : null;
}

// Returns false (and leaves the cart alone) when the quantity would exceed stock.
function addToCart(productId, size = "", qty = 1) {
  const cart = getCart();
  const product = findProduct(productId);
  const limit = stockLimit(product);
  const line = cart.find((i) => i.id === productId && i.size === size);
  const newQty = (line ? line.qty : 0) + qty;
  if (limit !== null && newQty > limit) return false;
  if (line) line.qty = newQty;
  else cart.push({ id: productId, size, qty });
  saveCart(cart);
  return true;
}

// Cart lines joined with product data. `index` refers to the raw cart array.
function cartDetailed() {
  return getCart()
    .map((line, index) => {
      const product = findProduct(line.id);
      return product
        ? { ...line, index, product, lineTotal: product.price * line.qty }
        : null;
    })
    .filter(Boolean);
}

function cartTotals() {
  const lines = cartDetailed();
  const items = lines.reduce((sum, l) => sum + l.qty, 0);
  const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  return { items, subtotal };
}

function updateCartBadge() {
  const badge = document.getElementById("cart-count");
  if (badge) badge.textContent = cartTotals().items;
}

// ---------- UI helpers ----------

let toastTimer;
function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
}

// Kenyan phone number in international form for tel: links, e.g. 0768255754 -> +254768255754.
function telNumber(phone) {
  const digits = String(phone).replace(/\D/g, "");
  return digits.startsWith("0") ? "+254" + digits.slice(1) : "+" + digits;
}

function whatsappLink(message) {
  if (!STORE.whatsapp) return null;
  return `https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(message)}`;
}

// Fill in business details wherever the page has matching placeholders.
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-store]").forEach((el) => {
    const key = el.dataset.store;
    if (key === "year") el.textContent = new Date().getFullYear();
    else if (STORE[key] !== undefined) el.textContent = STORE[key];
  });
  document.querySelectorAll("[data-store-href]").forEach((el) => {
    const key = el.dataset.storeHref;
    if (key === "phone") el.href = "tel:" + telNumber(STORE.phone);
    if (key === "email") el.href = "mailto:" + STORE.email;
    if (key === "whatsapp") {
      const link = whatsappLink("Hello GMP SHOP, I'd like to ask about a product.");
      if (link) el.href = link;
      else el.classList.add("hidden");
    }
  });
  // Social icons show only for the links that are filled in.
  document.querySelectorAll("[data-social]").forEach((el) => {
    const url = (STORE.social || {})[el.dataset.social];
    if (url) el.href = url;
    else el.classList.add("hidden");
  });
  updateCartBadge();
});
