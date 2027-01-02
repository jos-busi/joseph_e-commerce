// Checkout page: validate the form, save the order, show confirmation.
//
// With the database connected, orders are saved by place_order() (supabase/*.sql), which checks
// stock, sets fees and works out the ready time. Without it, orders are stored in the browser
// (localStorage) and handed to the shop owner via WhatsApp or email.

const form = document.getElementById("checkout-form");
const errorEl = document.getElementById("form-error");
const addressField = document.getElementById("address-field");
const addressInput = document.getElementById("address");
const stationField = document.getElementById("station-field");
const stationSelect = document.getElementById("station-area");
const stationNote = document.getElementById("station-note");
const collectOption = document.getElementById("collect-option");

let stations = [];   // pickup stations that are switched on (one per village or Kakuma area)
let homeStation = null; // the Kalobeyei station that delivers to homes; home delivery stays on when stations are off

function selectedValue(name) {
  return form.querySelector(`input[name="${name}"]:checked`).value;
}

// The pickup station picked in the list, or null.
function selectedStation() {
  return stations.find((s) => s.id === stationSelect.value) || null;
}

// Delivery fee for the current choice.
function currentFee() {
  const method = selectedValue("delivery");
  if (method === "delivery") return homeStation ? homeStation.homeDeliveryFee : 0;
  if (method === "station") return selectedStation()?.fee ?? 0;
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
  const picked = selectedStation();
  stationNote.textContent = picked
    ? `Ready within ${picked.readyHours} hours, during working hours (8am–4pm, Kenya time).`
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

  // Pay on collection is only offered with a pickup station.
  collectOption.classList.toggle("hidden", !isStation);
  if (!isStation && selectedValue("payment") === "collect") {
    form.querySelector('input[name="payment"][value="paystack"]').checked = true;
  }

  renderStationNote();
  renderSummary();
}

// Fills the pickup list (grouped by village or town) and sets up home delivery.
function renderStations(allStations) {
  document.getElementById("paystack-option").classList.toggle("hidden", !PAYSTACK.publicKey);
  if (PAYSTACK.publicKey) {
    // Pay online is the default when it's available.
    form.querySelector('input[name="payment"][value="paystack"]').checked = true;
  }
  const homeCandidates = allStations.filter((s) => s.homeDeliveryFee !== null && s.homeDeliveryFee !== undefined);
  homeStation = homeCandidates.find((s) => s.active) || homeCandidates[0] || null;

  const homeOption = document.getElementById("home-option");
  const homeRadio = homeOption.querySelector("input");
  if (homeStation) {
    homeOption.classList.remove("hidden");
    homeRadio.disabled = false;
    document.getElementById("home-option-text").textContent =
      `Home delivery (Kalobeyei only, ${money(homeStation.homeDeliveryFee)})`;
  } else {
    homeOption.classList.add("hidden");
    homeRadio.disabled = true;
    homeRadio.checked = false;
  }

  const stationRadio = form.querySelector('input[name="delivery"][value="station"]');
  if (!stations.length) {
    stationRadio.disabled = true;
    stationRadio.parentElement.classList.add("muted");
    stationRadio.parentElement.append(" (not available right now)");
  }

  if (!homeStation) {
    (stations.length ? stationRadio : form.querySelector('input[name="delivery"][value="pickup"]')).checked = true;
  }
  if (!stations.length) return;

  const groups = [...new Set(stations.map((s) => s.group))];
  stationSelect.innerHTML = `<option value="">Choose your area</option>` + groups
    .map((g) => `<optgroup label="${esc(g)}">${stations
      .filter((s) => s.group === g)
      .map((s) => `<option value="${esc(s.id)}">${esc(s.name)} — ${s.fee ? money(s.fee) : "Free"}</option>`)
      .join("")}</optgroup>`)
    .join("");
}

function validate(data) {
  if (!data.name.trim()) return "Please enter your name.";
  if (!/^[+\d\s()-]{7,}$/.test(data.phone.trim())) return "Please enter a valid phone number.";
  if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) return "Please enter a valid email address.";
  if (data.delivery === "delivery" && !data.address.trim()) return "Please enter a delivery address.";
  if (data.delivery === "station" && !data.stationId) return "Please choose your pickup area.";
  return "";
}

const DELIVERY_LABELS = {
  delivery: (o) => "Home delivery to " + o.customer.address,
  station: (o) => `Pickup station: ${o.stationName}`,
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
  } else if (order.delivery === "station") {
    next = `We'll text you when your order is ready for collection at ${order.stationName}.`;
  } else {
    next = "We'll let you know when your order is ready for pickup at the shop.";
  }
  if (order.readyBy && order.delivery !== "pickup") next += ` Ready by ${formatKenyaTime(order.readyBy)}.`;
  const payNote = order.payment === "collect" ? " Pay by M-Pesa when you collect." : "";
  document.getElementById("conf-next").textContent = `${next}${payNote} Total: ${money(order.total)}.`;

  if (order.payment === "paystack") {
    document.getElementById("paid-note").classList.remove("hidden");
  } else if (order.payment === "transfer") {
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
  if (e.target.name === "area") renderStationNote();
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  const picked = selectedStation();
  const method = selectedValue("delivery");
  // Home delivery is served by the Kalobeyei station that is open.
  const servingStation = method === "station" ? picked : method === "delivery" ? homeStation : null;

  const data = {
    name: fd.get("name") || "",
    phone: fd.get("phone") || "",
    email: (fd.get("email") || "").trim(),
    address: fd.get("address") || "",
    notes: (fd.get("notes") || "").trim(),
    delivery: method,
    payment: selectedValue("payment"),
    stationId: servingStation ? servingStation.id : "",
  };

  const problem = validate(data);
  if (problem) {
    errorEl.textContent = problem;
    return;
  }
  if (data.payment === "paystack" && !data.email) {
    errorEl.textContent = "Please enter your email address to pay online.";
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
    stationId: servingStation ? servingStation.id : null,
    stationName: servingStation ? servingStation.name : "",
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

  // Online payment: the order is confirmed only after Paystack reports the payment as successful.
  if (order.payment === "paystack") {
    payOnline(order);
    return;
  }
  finishOrder(order);
});

// Shows the confirmation, empties the cart and sends the emails. Called once the order is paid or placed.
function finishOrder(order) {
  saveCart([]);
  showConfirmation(order);

  const orderText = buildOrderText(order);
  notifyShopOwner(`New order ${order.id}`, orderText, order.customer.email);
  notifyCustomer(order.customer.email, `Your order ${order.id}`,
    `Thank you for your order at ${STORE.name}.\n\n${orderText}`);
}

// ---------- Paystack (online payment) ----------

function payOnline(order) {
  if (!window.PaystackPop) {
    showPaymentPending(order, "The payment window could not load. Check your connection and try again.");
    return;
  }
  const handler = PaystackPop.setup({
    key: PAYSTACK.publicKey,
    email: order.customer.email,
    amount: Math.round(order.total * 100), // Paystack takes the amount in cents
    currency: "KES",
    ref: order.id,
    callback: (response) => confirmOnlinePayment(order, response.reference),
    onClose: () => showPaymentPending(order, "Payment was not completed."),
  });
  handler.openIframe();
}

// Asks the server to check the payment with Paystack. Only then is the order confirmed.
async function confirmOnlinePayment(order, reference) {
  errorEl.textContent = "Confirming your payment…";
  try {
    const res = await fetch(`${BACKEND.url}/functions/v1/paystack-verify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: BACKEND.anonKey,
        Authorization: `Bearer ${BACKEND.anonKey}`,
      },
      body: JSON.stringify({ reference }),
    });
    const result = await res.json();
    if (res.ok && result.ok) {
      errorEl.textContent = "";
      removeRetry();
      finishOrder(order);
      return;
    }
    showPaymentPending(order, result.error || "We could not confirm your payment yet.");
  } catch (err) {
    console.error(err);
    showPaymentPending(order, "We could not reach the payment check. Please try again.");
  }
}

// The order is held for 30 minutes so the customer can pay again.
function showPaymentPending(order, message) {
  errorEl.textContent = `${message} Your order ${order.id} is held for 30 minutes.`;
  let retry = document.getElementById("retry-payment");
  if (!retry) {
    retry = document.createElement("button");
    retry.id = "retry-payment";
    retry.type = "button";
    retry.className = "btn full";
    retry.style.marginTop = "10px";
    retry.textContent = "Pay now";
    retry.addEventListener("click", () => payOnline(order));
    errorEl.insertAdjacentElement("afterend", retry);
  }
}

function removeRetry() {
  document.getElementById("retry-payment")?.remove();
}

// Initial render, once the catalogue and pickup stations have loaded
Promise.all([loadCatalog(), loadPickupStations()]).then(([, loadedStations]) => {
  stations = loadedStations.filter((s) => s.active);
  renderStations(loadedStations);
  if (cartDetailed().length === 0) {
    document.getElementById("checkout-empty").classList.remove("hidden");
    document.getElementById("checkout-layout").classList.add("hidden");
  } else {
    toggleDeliveryFields();
  }
});
