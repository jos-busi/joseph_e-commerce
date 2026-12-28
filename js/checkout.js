// Checkout page: validate the form, save the order, show confirmation.
//
// With the database connected, orders are saved by place_order() (supabase/schema.sql and
// supabase/pickup-stations.sql), which also sets fees and the ready time. Without it, orders are
// stored in the browser (localStorage) and handed to the shop owner via WhatsApp or email.

const form = document.getElementById("checkout-form");
const errorEl = document.getElementById("form-error");
const addressField = document.getElementById("address-field");
const addressInput = document.getElementById("address");
const stationField = document.getElementById("station-field");
const stationSelect = document.getElementById("station-area");
const stationNote = document.getElementById("station-note");
const collectOption = document.getElementById("collect-option");

let stations = [];
let homeStation = null; // the station that delivers to homes (null when none is open)

function selectedValue(name) {
  return form.querySelector(`input[name="${name}"]:checked`).value;
}

// Area chosen in the pickup list: { station, area } or null.
function selectedArea() {
  const option = stationSelect.selectedOptions[0];
  if (!option || !option.value) return null;
  const station = stations.find((s) => s.id === option.dataset.station);
  const area = station ? station.areas.find((a) => a.name === option.value) : null;
  return station && area ? { station, area } : null;
}

// Delivery fee for the current choice.
function currentFee() {
  const method = selectedValue("delivery");
  if (method === "delivery") return homeStation ? homeStation.homeDeliveryFee : 0;
  if (method === "station") return selectedArea()?.area.fee ?? 0;
  return 0;
}

function renderSummary() {
  const lines = cartDetailed();
  const { subtotal } = cartTotals();
  const fee = lines.length ? currentFee() : 0;

  document.getElementById("order-items").innerHTML = lines
    .map((l) => `<li><span>${esc(l.product.name)}${l.size ? " (" + esc(l.size) + ")" : ""} × ${l.qty}</span><span>${money(l.lineTotal)}</span></li>`)
    .join("");
  document.getElementById("sum-subtotal").textContent = money(subtotal);
  document.getElementById("sum-delivery").textContent = money(fee);
  document.getElementById("sum-total").textContent = money(subtotal + fee);
}

function renderStationNote() {
  const picked = selectedArea();
  stationNote.textContent = picked
    ? `Ready within ${picked.station.readyHours} hours, during working hours (8am–4pm, Kenya time).`
    : "";
}

// Shows the fields that match the delivery choice, and the payment options that go with it.
function toggleDeliveryFields() {
  const method = selectedValue("delivery");
  const isDelivery = method === "delivery";
  const isStation = method === "station";

  addressField.classList.toggle("hidden", !isDelivery);
  addressInput.required = isDelivery;
  stationField.classList.toggle("hidden", !isStation);
  stationSelect.required = isStation;

  collectOption.classList.toggle("hidden", !isStation);
  if (!isStation && selectedValue("payment") === "collect") {
    form.querySelector('input[name="payment"][value="mpesa"]').checked = true;
  }

  renderStationNote();
  renderSummary();
}

// Fills the area list with the stations that are open for orders, and sets up home delivery.
function renderStations() {
  homeStation = stations.find((s) => s.homeDeliveryFee !== null && s.homeDeliveryFee !== undefined) || null;
  const homeOption = document.getElementById("home-option");
  const homeRadio = homeOption.querySelector("input");
  if (homeStation) {
    document.getElementById("home-option-text").textContent =
      `Home delivery (${homeStation.name.replace(/ station$/i, "")} only, ${money(homeStation.homeDeliveryFee)})`;
  } else {
    homeOption.classList.add("hidden");
    homeRadio.disabled = true;
    homeRadio.checked = false;
  }

  const radio = form.querySelector('input[name="delivery"][value="station"]');
  if (!stations.length) {
    radio.disabled = true;
    radio.parentElement.classList.add("muted");
    radio.parentElement.append(" (not available right now)");
  }
  if (!homeStation && !stations.length) {
    form.querySelector('input[name="delivery"][value="pickup"]').checked = true;
  } else if (!homeStation) {
    radio.checked = true;
  }
  if (!stations.length) return;
  stationSelect.innerHTML = `<option value="">Choose your area</option>` + stations
    .map((s) => `<optgroup label="${esc(s.name)}">${s.areas
      .map((a) => `<option value="${esc(a.name)}" data-station="${esc(s.id)}">${esc(a.name)} — ${a.fee ? money(a.fee) : "Free"}</option>`)
      .join("")}</optgroup>`)
    .join("");
}

function validate(data) {
  if (!data.name.trim()) return "Please enter your name.";
  if (!/^[+\d\s()-]{7,}$/.test(data.phone.trim())) return "Please enter a valid phone number.";
  if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) return "Please enter a valid email address.";
  if (data.delivery === "delivery" && !data.address.trim()) return "Please enter a delivery address.";
  if (data.delivery === "station" && !data.area) return "Please choose your pickup area.";
  return "";
}

const DELIVERY_LABELS = {
  delivery: (o) => "Home delivery to " + o.customer.address,
  station: (o) => `Pickup station: ${o.area}`,
  pickup: () => "Pick up at shop",
};
function buildOrderText(order) {
  const lines = order.items
    .map((i) => `- ${i.name}${i.size ? " (" + i.size + ")" : ""} x${i.qty} = ${money(i.lineTotal)}`)
    .join("\n");
  return [
    `New order ${order.id}`,
    `Name: ${order.customer.name}`,
    `Phone: ${order.customer.phone}`,
    order.customer.email ? `Email: ${order.customer.email}` : null,
    `Method: ${DELIVERY_LABELS[order.delivery](order)}`,
    order.readyBy ? `Ready by: ${formatKenyaTime(order.readyBy)}` : null,
    `Payment: ${PAYMENT_LABELS[order.payment]}`,
    order.customer.notes ? `Notes: ${order.customer.notes}` : null,
    "",
    lines,
    "",
    `Subtotal: ${money(order.subtotal)}`,
    `Delivery / pickup: ${money(order.deliveryFee)}`,
    `Total: ${money(order.total)}`,
  ].filter((l) => l !== null).join("\n");
}

function showConfirmation(order) {
  document.getElementById("checkout-section").classList.add("hidden");
  const conf = document.getElementById("confirmation");
  conf.classList.remove("hidden");

  document.getElementById("conf-name").textContent = order.customer.name.split(" ")[0];
  document.getElementById("conf-id").textContent = order.id;

  let next;
  if (order.delivery === "delivery") {
    next = "We'll deliver to the address you gave.";
    if (order.readyBy) next += ` Ready by ${formatKenyaTime(order.readyBy)}.`;
  } else if (order.delivery === "station") {
    next = `We'll text you when your order is ready for collection at ${order.area} (${order.stationName}).`;
    if (order.readyBy) next += ` Ready by ${formatKenyaTime(order.readyBy)}.`;
  } else {
    next = "We'll let you know when your order is ready for pickup at the shop.";
  }
  const payNote = order.payment === "collect" ? " Pay by M-Pesa when you collect." : "";
  document.getElementById("conf-next").textContent = `${next}${payNote} Total: ${money(order.total)}.`;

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
  if (e.target.name === "delivery") toggleDeliveryFields();
  if (e.target.name === "payment") renderSummary();
  if (e.target.name === "area") renderStationNote();
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  const picked = selectedArea();
  const data = {
    name: fd.get("name") || "",
    phone: fd.get("phone") || "",
    email: (fd.get("email") || "").trim(),
    address: fd.get("address") || "",
    notes: (fd.get("notes") || "").trim(),
    delivery: selectedValue("delivery"),
    payment: selectedValue("payment"),
    area: picked ? picked.area.name : "",
  };

  const problem = validate(data);
  if (problem) {
    errorEl.textContent = problem;
    return;
  }
  if (data.payment === "collect" && data.delivery !== "station") {
    errorEl.textContent = "Pay by M-Pesa when collecting is only available with a pickup station.";
    return;
  }

  const lines = cartDetailed();
  if (lines.length === 0) {
    errorEl.textContent = "Your cart is empty.";
    return;
  }

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const deliveryFee = currentFee();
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
    stationId: picked ? picked.station.id : data.delivery === "delivery" && homeStation ? homeStation.id : null,
    stationName: picked ? picked.station.name : homeStation ? homeStation.name : "",
    area: data.area,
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

  order.readyBy = result.readyBy;
  saveCart([]);
  showConfirmation(order);
});

// Initial render, once the catalogue and pickup stations have loaded
Promise.all([loadCatalog(), loadPickupStations()]).then(([, loadedStations]) => {
  stations = loadedStations;
  renderStations();
  if (cartDetailed().length === 0) {
    document.getElementById("checkout-empty").classList.remove("hidden");
    document.getElementById("checkout-layout").classList.add("hidden");
  } else {
    toggleDeliveryFields();
  }
});
