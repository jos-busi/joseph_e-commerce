// Shop page: category filter, search, sorting, add-to-cart.

let activeCategory = "all";

const chipsEl = document.getElementById("category-chips");
const gridEl = document.getElementById("product-grid");
const searchEl = document.getElementById("search");
const sortEl = document.getElementById("sort");
const countEl = document.getElementById("result-count");

// Placeholder cards shown while the products load from the database.
function renderSkeleton(count = 8) {
  const card = `
    <div class="card skeleton-card" aria-hidden="true">
      <div class="card-img skeleton-block"></div>
      <div class="card-body">
        <div class="skeleton-line short"></div>
        <div class="skeleton-line"></div>
        <div class="skeleton-line"></div>
        <div class="skeleton-line short"></div>
        <div class="skeleton-btn"></div>
      </div>
    </div>`;
  gridEl.setAttribute("aria-busy", "true");
  gridEl.innerHTML = card.repeat(count);
  countEl.textContent = "Loading products…";
}

function renderChips() {
  const all = [{ id: "all", name: "All", icon: "🛍️" }, ...CATEGORIES];
  chipsEl.innerHTML = all
    .map((c) => `<button class="chip ${c.id === activeCategory ? "active" : ""}" data-cat="${c.id}">${c.icon} ${esc(c.name)}</button>`)
    .join("");
}

function visibleProducts() {
  const query = searchEl.value.trim().toLowerCase();
  let list = PRODUCTS.filter((p) => {
    const inCategory = activeCategory === "all" || p.category === activeCategory;
    const categoryName = CATEGORIES.find((c) => c.id === p.category)?.name || "";
    const matchesQuery =
      !query ||
      p.name.toLowerCase().includes(query) ||
      (p.desc || "").toLowerCase().includes(query) ||
      (p.brand || "").toLowerCase().includes(query) ||
      categoryName.toLowerCase().includes(query);
    return inCategory && matchesQuery;
  });

  switch (sortEl.value) {
    case "price-asc":  list = [...list].sort((a, b) => a.price - b.price); break;
    case "price-desc": list = [...list].sort((a, b) => b.price - a.price); break;
    case "name":       list = [...list].sort((a, b) => a.name.localeCompare(b.name)); break;
  }
  return list;
}

// Photo if one has been uploaded, otherwise the category icon.
function productMedia(p) {
  if (p.images && p.images.length) {
    return `<img src="${esc(p.images[0])}" alt="${esc(p.name)}" loading="lazy" decoding="async">`;
  }
  return `<span aria-hidden="true">${p.icon}</span>`;
}

function productCard(p) {
  const categoryName = CATEGORIES.find((c) => c.id === p.category)?.name || "";
  const inStock = p.stock !== 0; // undefined (built-in catalogue) counts as in stock
  const sizeControl = p.sizes.length
    ? `<div class="size-row">
         <label for="size-${p.id}" style="margin:0">Size</label>
         <select id="size-${p.id}" data-size-for="${p.id}">
           ${p.sizes.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}
         </select>
       </div>`
    : "";
  const details = [p.brand, p.colour, p.material].filter(Boolean).map(esc).join(" · ");

  return `
    <article class="card">
      <div class="card-img" style="background:${p.color}">
        ${productMedia(p)}
        ${p.badge ? `<span class="tag">${esc(p.badge)}</span>` : ""}
        ${inStock ? "" : `<span class="tag out">Out of stock</span>`}
      </div>
      <div class="card-body">
        <p class="cat">${esc(categoryName)}</p>
        <h3>${esc(p.name)}</h3>
        ${details ? `<p class="details">${details}</p>` : ""}
        <p class="desc">${esc(p.desc)}</p>
        <div class="price">${money(p.price)}</div>
        ${sizeControl}
        <button class="btn add-btn" data-add="${p.id}" ${inStock ? "" : "disabled"}>${inStock ? "Add to cart" : "Sold out"}</button>
      </div>
    </article>`;
}

function renderProducts() {
  const list = visibleProducts();
  gridEl.removeAttribute("aria-busy");
  gridEl.innerHTML = list.length
    ? list.map(productCard).join("")
    : `<p class="empty">No products match your search. Try a different keyword or category.</p>`;
  countEl.textContent = `Showing ${list.length} of ${PRODUCTS.length} products`;
}

chipsEl.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-cat]");
  if (!btn) return;
  activeCategory = btn.dataset.cat;
  renderChips();
  renderProducts();
});

gridEl.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-add]");
  if (!btn || btn.disabled) return;
  const id = btn.dataset.add;
  const product = findProduct(id);
  const sizeSelect = gridEl.querySelector(`[data-size-for="${id}"]`);
  const size = sizeSelect ? sizeSelect.value : "";
  if (!addToCart(id, size, 1)) {
    showToast(`Only ${product.stock} left in stock`);
    return;
  }
  showToast(`Added ${product.name}${size ? " (" + size + ")" : ""} to cart`);
});

searchEl.addEventListener("input", renderProducts);
sortEl.addEventListener("change", renderProducts);

// Show the categories and placeholder cards at once; the real products replace the placeholders.
renderChips();
renderSkeleton();
loadCatalog().then(() => {
  renderChips();
  renderProducts();
});
