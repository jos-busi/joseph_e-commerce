// Cart page: list lines, change quantities, remove items, show totals.

const itemsEl = document.getElementById("cart-items");
const layoutEl = document.getElementById("cart-layout");
const emptyEl = document.getElementById("empty-cart");

function renderCart() {
  const lines = cartDetailed();

  if (lines.length === 0) {
    layoutEl.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    updateCartBadge();
    return;
  }

  layoutEl.classList.remove("hidden");
  emptyEl.classList.add("hidden");

  itemsEl.innerHTML = lines
    .map((l) => `
      <div class="cart-line">
        <div class="cart-thumb" style="background:${l.product.color}" aria-hidden="true">${
          l.product.images && l.product.images.length
            ? `<img src="${esc(l.product.images[0])}" alt="">`
            : l.product.icon
        }</div>
        <div class="cart-info">
          <h3>${esc(l.product.name)}</h3>
          <div class="muted" style="font-size:0.9rem">
            ${l.size ? "Size: " + esc(l.size) + " · " : ""}${money(l.product.price)} each
          </div>
          <div class="qty" style="margin-top:8px">
            <button data-action="dec" data-index="${l.index}" aria-label="Decrease quantity">−</button>
            <span>${l.qty}</span>
            <button data-action="inc" data-index="${l.index}" aria-label="Increase quantity" ${stockLimit(l.product) !== null && l.qty >= stockLimit(l.product) ? "disabled" : ""}>+</button>
          </div>
          <button class="remove" data-action="remove" data-index="${l.index}">Remove</button>
        </div>
        <div class="line-total">${money(l.lineTotal)}</div>
      </div>`)
    .join("");

  const { items, subtotal } = cartTotals();
  document.getElementById("sum-items").textContent = items;
  document.getElementById("sum-subtotal").textContent = money(subtotal);
  document.getElementById("sum-total").textContent = money(subtotal);
  updateCartBadge();
}

function changeLine(index, action) {
  const cart = getCart();
  const line = cart[index];
  if (!line) return;

  if (action === "inc") {
    const limit = stockLimit(findProduct(line.id));
    if (limit !== null && line.qty >= limit) {
      showToast(`Only ${limit} left in stock`);
      return;
    }
    line.qty += 1;
  }
  if (action === "dec") line.qty -= 1;
  if (action === "remove" || line.qty < 1) cart.splice(index, 1);

  saveCart(cart);
  renderCart();
}

itemsEl.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  changeLine(Number(btn.dataset.index), btn.dataset.action);
});

loadCatalog().then(renderCart);
