/* Yojan Store: product grid + product details. Display only; there is no cart or checkout. */
(function () {
  "use strict";
  const { api, esc, trapFocus, photoUrl, formatPrice, AVAILABILITY } = window.SYK;
  const $ = (id) => document.getElementById(id);

  const list = $("products");
  const count = $("count");
  const modal = $("product-modal");
  let products = [];
  let releaseFocus = null;
  let lastTrigger = null;

  function priceHTML(p) {
    return `<span class="price">${esc(formatPrice(p.price))}</span>${p.mrp ? ` <s class="mrp"><span class="sr-only">Old price </span>${esc(formatPrice(p.mrp))}</s>` : ""}`;
  }

  function card(p) {
    return `
      <li>
        <article class="product-card">
          <div class="photo">
            <img src="${esc(photoUrl(p.photos[0]))}" alt="${esc(p.name)}" loading="lazy" />
            ${p.availability === "in_stock" ? "" : `<span class="photo-tag">${esc(AVAILABILITY[p.availability])}</span>`}
          </div>
          <div class="body">
            ${p.category ? `<p class="training">${esc(p.category)}</p>` : ""}
            <h3>${esc(p.name)}</h3>
            <p class="price-row">${priceHTML(p)}</p>
            <div class="spacer"></div>
            <button class="btn" type="button" data-product="${esc(p.id)}" aria-label="View ${esc(p.name)}">View Product <span class="arrow" aria-hidden="true">→</span></button>
          </div>
        </article>
      </li>`;
  }

  function showPhoto(p, index) {
    $("pm-photo").src = photoUrl(p.photos[index]);
    $("pm-photo").alt = `${p.name}, photo ${index + 1} of ${p.photos.length}`;
    $("pm-thumbs").querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
  }

  function setAddress(id) {
    history.replaceState(null, "", id ? `?product=${encodeURIComponent(id)}` : location.pathname);
  }

  function open(p, trigger) {
    lastTrigger = trigger || null;
    $("pm-category").textContent = p.category || "Handmade crochet";
    $("pm-name").textContent = p.name;
    $("pm-price").innerHTML = priceHTML(p);
    $("pm-availability").innerHTML = `<span class="pill ${p.availability === "sold_out" ? "draft" : "published"}">${esc(AVAILABILITY[p.availability])}</span>`;
    $("pm-desc").textContent = p.description;
    $("pm-desc").hidden = !p.description;
    const facts = [["Size", p.sizes], ["Colour", p.colours], ["Material", p.material]].filter(([, v]) => v);
    $("pm-facts").hidden = !facts.length;
    $("pm-facts").innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
    $("pm-thumbs").hidden = p.photos.length < 2;
    $("pm-thumbs").innerHTML = p.photos
      .map((path, i) => `<button type="button" data-photo="${i}" aria-label="Show photo ${i + 1}"><img src="${esc(photoUrl(path))}" alt="" /></button>`)
      .join("");
    $("pm-thumbs").onclick = (e) => {
      const b = e.target.closest("[data-photo]");
      if (b) showPhoto(p, Number(b.dataset.photo));
    };
    showPhoto(p, 0);
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    modal.querySelector(".modal-dialog").focus();
    releaseFocus = trapFocus(modal, close);
    setAddress(p.id);
  }

  function close() {
    modal.hidden = true;
    document.body.style.overflow = "";
    if (releaseFocus) releaseFocus();
    releaseFocus = null;
    setAddress(null);
    if (lastTrigger) lastTrigger.focus();
  }

  function empty(title, text) {
    list.outerHTML = `<div class="empty"><h3>${title}</h3><p>${text}</p></div>`;
    count.hidden = true;
  }

  async function load() {
    try {
      products = await api.listProducts();
    } catch (err) {
      console.error(err);
      return empty("Could not load the store", "Please refresh the page in a moment.");
    }
    list.setAttribute("aria-busy", "false");
    if (!products.length) return empty("New pieces are on the way", "Our handmade products will appear here soon.");
    count.textContent = `${products.length} ${products.length === 1 ? "product" : "products"}`;
    list.innerHTML = products.map(card).join("");
    // A shared product link (?product=...) opens that product directly.
    const shared = products.find((p) => p.id === new URLSearchParams(location.search).get("product"));
    if (shared) open(shared);
  }

  list.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-product]");
    if (btn) open(products.find((p) => p.id === btn.dataset.product), btn);
  });
  modal.addEventListener("click", (e) => e.target.closest("[data-close]") && close());
  document.addEventListener("DOMContentLoaded", load);
})();
