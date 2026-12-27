// Checkout page: validate the form, save the order, show confirmation.
//
// This is a front-end-only build, so orders are stored in the browser
// (localStorage) and handed to the shop owner via WhatsApp or email.
// Connect a backend or payment provider before taking card payments.

const form = document.getElementById("checkout-form");
const errorEl = document.getElementById("form-error");
const addressField = document.getElementById("address-field");
const addressInput = document.getElementById("address");

function selectedValue(name) {
  return form.querySelector(`input[name="${name}"]:checked`).value;
}

function renderSummary() {
  const lines = cartDetailed();
  const { subtotal } = cartTotals();
  const delivery = selectedValue("delivery") === "delivery" && lines.length ? STORE.deliveryFee : 0;

  document.getElementById("order-items").innerHTML = lines
    .map((l) => `<li><span>${esc(l.product.name)}${l.size ? " (" + esc(l.size) + ")" : ""} × ${l.qty}</span><span>${money(l.lineTotal)}</span></li>`)
    .join("");
  document.getElementById("sum-subtotal").textContent = money(subtotal);
  document.getElementById("sum-delivery").textContent = money(delivery);
  document.getElementById("sum-total").textContent = money(subtotal + delivery);
}

function toggleAddress() {
  const isDelivery = selectedValue("delivery") === "delivery";
  addressField.classList.toggle("hidden", !isDelivery);
  addressInput.required = isDelivery;
  renderSummary();
}

function validate(data) {
  if (!data.name.trim()) return "Please enter your name.";
  if (!/^[+\d\s()-]{7,}$/.test(data.phone.trim())) return "Please enter a valid phone number.";
  if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) return "Please enter a valid email address.";
  if (data.delivery === "delivery" && !data.address.trim()) return "Please enter a delivery address.";
  return "";
}

function buildOrderText(order) {
  const lines = order.items
    .map((i) => `- ${i.name}${i.size ? " (" + i.size + ")" : ""} x${i.qty} = ${money(i.lineTotal)}`)
    .join("\n");
  return [
    `New order ${order.id}`,
    `Name: ${order.customer.name}`,
    `Phone: ${order.customer.phone}`,
    order.customer.email ? `Email: ${order.customer.email}` : null,
    `Method: ${order.delivery === "delivery" ? "Delivery to " + order.customer.address : "Pick up at shop"}`,
    `Payment: ${order.payment === "transfer" ? "Bank transfer" : "M-Pesa"}`,
    order.customer.notes ? `Notes: ${order.customer.notes}` : null,
    "",
    lines,
    "",
    `Subtotal: ${money(order.subtotal)}`,
    `Delivery: ${money(order.deliveryFee)}`,
    `Total: ${money(order.total)}`,
  ].filter((l) => l !== null).join("\n");
}

function showConfirmation(order) {
  document.getElementById("checkout-section").classList.add("hidden");
  const conf = document.getElementById("confirmation");
  conf.classList.remove("hidden");

  document.getElementById("conf-name").textContent = order.customer.name.split(" ")[0];
  document.getElementById("conf-id").textContent = order.id;
  document.getElementById("conf-ref").textContent = order.id;
  document.getElementById("conf-next").textContent = order.delivery === "delivery"
    ? "We'll contact you to confirm delivery. Total due: " + money(order.total) + "."
    : "We'll let you know when your order is ready for pickup. Total due: " + money(order.total) + ".";

  if (order.payment === "transfer") {
    document.getElementById("bank-details").classList.remove("hidden");
    document.getElementById("conf-ref").textContent = order.id;
  } else {
    document.getElementById("mpesa-details").classList.remove("hidden");
    document.getElementById("conf-ref-mpesa").textContent = order.id;
  }

  const message = buildOrderText(order);
  const wa = whatsappLink(message);
  const waBtn = document.getElementById("wa-btn");
  if (wa) {
    waBtn.href = wa;
    waBtn.classList.remove("hidden");
  }

  const mailBtn = document.getElementById("mail-btn");
  mailBtn.href = `mailto:${STORE.email}?subject=${encodeURIComponent("Order " + order.id)}&body=${encodeURIComponent(message)}`;
  mailBtn.classList.remove("hidden");
}

form.addEventListener("change", (e) => {
  if (e.target.name === "delivery") toggleAddress();
  if (e.target.name === "payment") renderSummary();
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  const data = {
    name: fd.get("name") || "",
    phone: fd.get("phone") || "",
    email: (fd.get("email") || "").trim(),
    address: fd.get("address") || "",
    notes: (fd.get("notes") || "").trim(),
    delivery: selectedValue("delivery"),
    payment: selectedValue("payment"),
  };

  const problem = validate(data);
  if (problem) {
    errorEl.textContent = problem;
    return;
  }

  const lines = cartDetailed();
  if (lines.length === 0) {
    errorEl.textContent = "Your cart is empty.";
    return;
  }

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const deliveryFee = data.delivery === "delivery" ? STORE.deliveryFee : 0;
  const order = {
    id: "SH-" + Date.now().toString(36).toUpperCase(),
    date: new Date().toISOString(),
    customer: {
      name: data.name.trim(),
      phone: data.phone.trim(),
      email: data.email,
      address: data.address.trim(),
      notes: data.notes,
    },
    delivery: data.delivery,
    payment: data.payment,
    items: lines.map((l) => ({
      id: l.id,
      name: l.product.name,
      size: l.size,
      qty: l.qty,
      unitPrice: l.product.price,
      lineTotal: l.lineTotal,
    })),
    subtotal,
    deliveryFee,
    total: subtotal + deliveryFee,
    status: "pending",
  };

  const result = await saveOrder(order);
  if (!result.ok) {
    errorEl.textContent = result.error;
    return;
  }

  saveCart([]);
  showConfirmation(order);
});

// Initial render, once the catalogue has loaded
loadCatalog().then(() => {
if (cartDetailed().length === 0) {
  document.getElementById("checkout-empty").classList.remove("hidden");
  document.getElementById("checkout-layout").classList.add("hidden");
} else {
  toggleAddress();
}
});
