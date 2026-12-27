// Football repairs page: service list and bookings with ball details.
// Bookings are saved in the browser and passed to the shop via WhatsApp or email.

const serviceSelect = document.getElementById("r-service");
const repairForm = document.getElementById("repair-form");
const repairError = document.getElementById("repair-error");
const methodSelect = document.getElementById("r-method");
const addressField = document.getElementById("r-address-field");
const addressInput = document.getElementById("r-address");
const dateInput = document.getElementById("r-date");
const returnSelect = document.getElementById("r-return");
const addressLabel = document.getElementById("r-address-label");
const addressHelp = document.getElementById("r-address-help");

// Used when the customer is not sure which repair they need.
const NOT_SURE_SERVICE = { id: "not-sure", name: "Not sure (we'll advise after inspection)", price: 0 };

function renderServiceOptions() {
  serviceSelect.innerHTML =
    `<option value="">Choose a repair…</option>` +
    REPAIR_SERVICES.map((s) => `<option value="${s.id}">${esc(s.name)} (from ${money(s.price)})</option>`).join("") +
    `<option value="${NOT_SURE_SERVICE.id}">${esc(NOT_SURE_SERVICE.name)}</option>`;
}

function findService(id) {
  if (id === NOT_SURE_SERVICE.id) return NOT_SURE_SERVICE;
  return REPAIR_SERVICES.find((s) => s.id === id);
}

function validateBooking(d) {
  if (!d.name.trim()) return "Please enter your name.";
  if (!/^[+\d\s()-]{7,}$/.test(d.phone.trim())) return "Please enter a valid phone number.";
  if (d.email && !/^\S+@\S+\.\S+$/.test(d.email)) return "Please enter a valid email address.";
  if (!d.size) return "Please choose the ball size.";
  if (!d.type) return "Please choose the ball type.";
  if (!d.material) return "Please choose the cover material.";
  if (!d.valve) return "Please choose the valve type.";
  if (!d.airloss) return "Please tell us how the ball loses air.";
  if (!d.service) return "Please choose a repair.";
  if (!d.item.trim()) return "Please describe the damage.";
  if (!d.returnMethod) return "Please choose how you'd like your ball returned.";
  if ((d.method === "pickup" || d.returnMethod === "delivery") && !d.address.trim()) {
    return "Please enter your address.";
  }
  return "";
}

const AIRLOSS_LABELS = {
  fast: "Goes flat quickly",
  slow: "Loses air slowly",
  never: "Won't hold air at all",
  none: "Not losing air",
};

function bookingText(b) {
  return [
    `New football repair booking ${b.id}`,
    `Name: ${b.name}`,
    `Phone: ${b.phone}`,
    b.email ? `Email: ${b.email}` : null,
    "",
    "Ball details:",
    `- Size: ${b.ball.size}`,
    `- Type: ${b.ball.type}`,
    `- Cover: ${b.ball.material}`,
    `- Valve: ${b.ball.valve}`,
    b.ball.brand ? `- Brand/model: ${b.ball.brand}` : null,
    b.ball.age ? `- Age: ${b.ball.age}` : null,
    `- Air loss: ${AIRLOSS_LABELS[b.ball.airloss]}`,
    "",
    b.servicePrice
      ? `Repair: ${b.serviceName} (from ${money(b.servicePrice)})`
      : `Repair: ${b.serviceName}`
    `Damage: ${b.item}`,
    b.date ? `Preferred drop-off date: ${b.date}` : null,
    `Drop-off: ${b.method === "pickup" ? "Collect from " + b.address : "Customer brings ball to shop"}`,
    `Return: ${b.returnMethod === "delivery" ? "Deliver to " + b.address : "Customer picks up from shop"}`,
    b.notes ? `Notes: ${b.notes}` : null,
  ].filter((l) => l !== null).join("\n");
}

// The address box is needed when the ball is collected from the customer
// or when it is delivered back to them.
function updateAddressField() {
  const collect = methodSelect.value === "pickup";
  const deliver = returnSelect.value === "delivery";
  const needed = collect || deliver;

  addressField.classList.toggle("hidden", !needed);
  addressInput.required = needed;

  if (collect && deliver) {
    addressLabel.textContent = "Your address *";
    addressHelp.textContent = "We'll collect your ball from here and deliver it back here.";
  } else if (collect) {
    addressLabel.textContent = "Collection address *";
    addressHelp.textContent = "We'll collect your ball from this address.";
  } else if (deliver) {
    addressLabel.textContent = "Delivery address *";
    addressHelp.textContent = "We'll deliver your repaired ball to this address.";
  }
}

methodSelect.addEventListener("change", updateAddressField);
returnSelect.addEventListener("change", updateAddressField);

repairForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(repairForm);
  const data = {
    name: fd.get("name") || "",
    phone: fd.get("phone") || "",
    email: (fd.get("email") || "").trim(),
    size: fd.get("size") || "",
    type: fd.get("type") || "",
    material: fd.get("material") || "",
    valve: fd.get("valve") || "",
    brand: (fd.get("brand") || "").trim(),
    age: fd.get("age") || "",
    airloss: fd.get("airloss") || "",
    service: fd.get("service") || "",
    item: fd.get("item") || "",
    date: fd.get("date") || "",
    method: fd.get("method") || "shop",
    returnMethod: fd.get("returnMethod") || "",
    address: fd.get("address") || "",
    notes: (fd.get("notes") || "").trim(),
  };

  const problem = validateBooking(data);
  if (problem) {
    repairError.textContent = problem;
    return;
  }

  const service = findService(data.service);
  const booking = {
    id: "RP-" + Date.now().toString(36).toUpperCase(),
    createdAt: new Date().toISOString(),
    name: data.name.trim(),
    phone: data.phone.trim(),
    email: data.email,
    ball: {
      size: data.size,
      type: data.type,
      material: data.material,
      valve: data.valve,
      brand: data.brand,
      age: data.age,
      airloss: data.airloss,
    },
    serviceId: service.id,
    serviceName: service.name,
    servicePrice: service.price,
    item: data.item.trim(),
    date: data.date,
    method: data.method,
    returnMethod: data.returnMethod,
    address: data.address.trim(),
    notes: data.notes,
    status: "pending",
  };

  const result = await saveRepairBooking(booking);
  if (!result.ok) {
    repairError.textContent = result.error;
    return;
  }

  showConfirmation(booking);
});

function showConfirmation(booking) {
  document.getElementById("booking-section").classList.add("hidden");
  const conf = document.getElementById("repair-confirmation");
  conf.classList.remove("hidden");
  document.getElementById("rc-id").textContent = booking.id;
  document.getElementById("rc-phone").textContent = booking.phone;

  const wa = whatsappLink(bookingText(booking));
  const waBtn = document.getElementById("rc-wa");
  if (wa) {
    waBtn.href = wa;
    waBtn.classList.remove("hidden");
  }
  conf.scrollIntoView({ behavior: "smooth", block: "center" });
}

// Don't allow picking a past date.
dateInput.min = new Date().toISOString().split("T")[0];

renderServiceOptions();
