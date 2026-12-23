/* THE SYK ATELIER — admin panel: Yojan Store products (list, add, edit, show/hide, delete). */
(function () {
  "use strict";
  const { db, esc, photoUrl, formatPrice, AVAILABILITY, PRODUCT_BUCKET } = window.SYK;
  const $ = (id) => document.getElementById(id);

  const MAX_PHOTOS = 4;
  const MAX_SIDE = 1600; // px; phone photos are reduced to this before upload
  const TEXT_FIELDS = ["name", "category", "description", "sizes", "colours", "material", "availability"];

  let preview = false; // design preview: nothing is saved
  let products = [];
  let editing = null; // product being edited, or null for a new one
  let photos = []; // [{ path }] already stored, or [{ blob, url }] waiting to be uploaded
  let formToken = 0; // changes whenever another form is opened

  const message = (err) => (err && err.message ? err.message : String(err));
  const srcOf = (photo) => photo.url || photoUrl(photo.path);

  /* ---------------- List ---------------- */
  async function load() {
    if (preview) return;
    const { data, error } = await db().from("products").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    products = data;
  }

  async function showList() {
    const box = $("products-table");
    if (!products.length) box.innerHTML = '<p class="muted" style="padding:28px 24px">Loading…</p>';
    try {
      await load();
    } catch (err) {
      console.error(err);
      box.innerHTML = `<div class="empty flat"><h3>Could not load products</h3><p>${esc(message(err))}</p><p>If the products table has not been created yet, run supabase/products.sql in the Supabase SQL Editor.</p></div>`;
      return;
    }
    box.innerHTML = table();
  }

  function table() {
    if (!products.length) {
      return `<div class="empty flat"><h3>No products yet</h3><p>Add your first product to show it in the Yojan Store.</p><p style="margin-top:20px"><a class="btn btn-sm" href="#/product">+ Add Product</a></p></div>`;
    }
    return `
      <table class="records products">
        <thead><tr><th>Product</th><th>Price</th><th>Availability</th><th>Website</th><th style="text-align:right">Actions</th></tr></thead>
        <tbody>
          ${products.map((p) => `
            <tr>
              <td><div class="person"><img class="thumb" src="${esc(photoUrl(p.photos[0]))}" alt="" /><div><span class="name">${esc(p.name)}</span>${p.category ? `<br /><span class="muted" style="font-size:13px">${esc(p.category)}</span>` : ""}</div></div></td>
              <td>${esc(formatPrice(p.price))}${p.mrp ? `<br /><s class="muted" style="font-size:13px">${esc(formatPrice(p.mrp))}</s>` : ""}</td>
              <td>${esc(AVAILABILITY[p.availability])}</td>
              <td><span class="pill ${p.is_visible ? "published" : "draft"}">${p.is_visible ? "Showing" : "Hidden"}</span></td>
              <td><div class="actions">
                <a class="btn btn-sm" href="#/product?id=${encodeURIComponent(p.id)}">Edit</a>
                <button class="btn btn-sm btn-ghost" type="button" data-toggle-product="${esc(p.id)}">${p.is_visible ? "Hide" : "Show"}</button>
                <button class="btn btn-sm btn-ghost danger" type="button" data-delete-product="${esc(p.id)}" aria-label="Delete ${esc(p.name)}">Delete</button>
              </div></td>
            </tr>`).join("")}
        </tbody>
      </table>`;
  }

  $("products-table").addEventListener("click", async (e) => {
    const toggle = e.target.closest("[data-toggle-product]");
    const del = e.target.closest("[data-delete-product]");
    if (del) openDelete(products.find((p) => p.id === del.dataset.deleteProduct), del);
    if (!toggle) return;
    const p = products.find((x) => x.id === toggle.dataset.toggleProduct);
    toggle.disabled = true;
    try {
      await saveRow({ is_visible: !p.is_visible }, p.id);
      await showList();
    } catch (err) {
      console.error(err);
      toggle.disabled = false;
      window.alert(`Could not change the product: ${message(err)}`);
    }
  });

  /* ---------------- Save ---------------- */
  /** Inserts a new product, or updates the one with the given id. */
  async function saveRow(values, id) {
    if (preview) {
      if (id) products = products.map((p) => (p.id === id ? { ...p, ...values } : p));
      else products.unshift({ is_visible: true, ...values });
      return;
    }
    const query = id ? db().from("products").update(values).eq("id", id) : db().from("products").insert(values);
    const { data, error } = await query.select("id");
    if (error) throw error;
    if (!data.length) throw new Error("Nothing was saved. The product may have been deleted, or this login is not an administrator.");
  }

  async function uploadPhoto(productId, blob) {
    const path = `${productId}/${crypto.randomUUID()}.jpg`;
    const { error } = await db().storage.from(PRODUCT_BUCKET).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) throw error;
    return path;
  }

  async function removeFiles(paths) {
    if (preview || !paths.length) return;
    const { error } = await db().storage.from(PRODUCT_BUCKET).remove(paths);
    if (error) console.warn("Some photos could not be removed from storage:", error);
  }

  /* ---------------- Photos ---------------- */
  /** Turns the photo upright, reduces it to MAX_SIDE and converts it to JPEG. */
  async function preparePhoto(file) {
    let bitmap;
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch (err) {
      throw new Error(`"${file.name}" could not be opened. Please use a JPG, PNG or WebP photo.`);
    }
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; // behind transparent PNGs
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob) throw new Error(`"${file.name}" could not be converted. Please try another photo.`);
    return { blob, url: URL.createObjectURL(blob) };
  }

  function renderPhotos() {
    $("photo-list").innerHTML = photos
      .map((photo, i) => `
        <li>
          <img src="${esc(srcOf(photo))}" alt="Photo ${i + 1}" />
          ${i === 0 ? '<span class="photo-tag">Main photo</span>' : `<button class="photo-main" type="button" data-main="${i}">Make main</button>`}
          <button class="photo-x" type="button" data-remove="${i}" aria-label="Remove photo ${i + 1}">×</button>
        </li>`)
      .join("");
    $("photo-add").hidden = photos.length >= MAX_PHOTOS;
  }

  $("photo-list").addEventListener("click", (e) => {
    const main = e.target.closest("[data-main]");
    const remove = e.target.closest("[data-remove]");
    if (main) photos.unshift(...photos.splice(Number(main.dataset.main), 1));
    if (remove) photos.splice(Number(remove.dataset.remove), 1);
    if (main || remove) renderPhotos();
  });

  $("p-photos").addEventListener("change", async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    setError("photos", "");
    const token = formToken;
    const problems = [];
    $("product-save").disabled = true;
    for (const file of files) {
      if (photos.length >= MAX_PHOTOS) {
        problems.push(`Only ${MAX_PHOTOS} photos can be added to one product.`);
        break;
      }
      try {
        const photo = await preparePhoto(file);
        if (token !== formToken) return; // another form was opened meanwhile
        photos.push(photo);
        renderPhotos();
      } catch (err) {
        problems.push(message(err));
      }
    }
    if (token !== formToken) return;
    $("product-save").disabled = false;
    setError("photos", problems.join(" "));
  });

  /* ---------------- Form ---------------- */
  function setError(field, text) {
    const box = $(`p-${field}`).closest(".field");
    box.classList.toggle("has-error", Boolean(text));
    const old = box.querySelector(".error");
    if (old) old.remove();
    if (text) box.insertAdjacentHTML("beforeend", `<span class="error" role="alert">${esc(text)}</span>`);
  }

  async function showForm(id) {
    const token = ++formToken;
    const form = $("product-form");
    form.hidden = true;
    $("product-missing").hidden = true;
    editing = null;
    if (id) {
      try {
        if (!products.some((p) => p.id === id)) await load();
      } catch (err) {
        console.error(err);
      }
      if (token !== formToken) return;
      editing = products.find((p) => p.id === id) || null;
      if (!editing) {
        $("product-missing").hidden = false;
        return;
      }
    }
    form.reset();
    ["photos", "name", "price", "mrp"].forEach((f) => setError(f, ""));
    $("product-error").hidden = true;
    $("product-save").disabled = false;
    $("product-save").textContent = editing ? "Save changes" : "Add product";
    $("product-title").innerHTML = editing ? 'Edit <span class="accent-text">product</span>' : 'Add a <span class="accent-text">product</span>';
    photos = editing ? editing.photos.map((path) => ({ path })) : [];
    if (editing) {
      TEXT_FIELDS.forEach((f) => ($(`p-${f}`).value = editing[f]));
      $("p-price").value = editing.price;
      $("p-mrp").value = editing.mrp || "";
      $("p-is_visible").checked = editing.is_visible;
    }
    renderPhotos();
    form.hidden = false;
  }

  function readForm() {
    const v = {};
    TEXT_FIELDS.forEach((f) => (v[f] = $(`p-${f}`).value.trim()));
    v.price = Number($("p-price").value);
    v.mrp = $("p-mrp").value === "" ? null : Number($("p-mrp").value);
    v.is_visible = $("p-is_visible").checked;
    return v;
  }

  function validate(v) {
    const errors = {
      photos: photos.length ? "" : "Add at least one photo.",
      name: v.name.length >= 2 ? "" : "Enter the product name.",
      price: v.price > 0 && v.price < 1e7 ? "" : "Enter the price in rupees.",
      mrp: v.mrp === null || (v.mrp > v.price && v.mrp < 1e7) ? "" : "The old price must be higher than the price.",
    };
    Object.entries(errors).forEach(([field, text]) => setError(field, text));
    const first = Object.keys(errors).find((f) => errors[f]);
    if (first) $(`p-${first}`).focus();
    return !first;
  }

  $("product-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("product-save");
    if (btn.disabled) return;
    const values = readForm();
    if (!validate(values)) return;

    const token = formToken;
    const target = editing;
    const chosen = [...photos];
    const label = btn.textContent;
    const uploaded = [];
    $("product-error").hidden = true;
    btn.disabled = true;
    try {
      const id = target ? target.id : crypto.randomUUID();
      values.photos = [];
      for (const [i, photo] of chosen.entries()) {
        if (photo.blob && !preview) {
          btn.textContent = `Uploading photo ${i + 1} of ${chosen.length}…`;
          const path = await uploadPhoto(id, photo.blob);
          uploaded.push(path);
          values.photos.push(path);
        } else {
          values.photos.push(photo.path || photo.url);
        }
      }
      btn.textContent = "Saving…";
      await saveRow(target ? values : { id, ...values }, target && target.id);
    } catch (err) {
      console.error(err);
      await removeFiles(uploaded); // the product was not saved, so don't leave its photos behind
      if (token !== formToken) return;
      $("product-error").textContent = `Could not save the product: ${message(err)}`;
      $("product-error").hidden = false;
      btn.disabled = false;
      btn.textContent = label;
      return;
    }
    if (target) await removeFiles(target.photos.filter((path) => !values.photos.includes(path)));
    if (token === formToken) location.hash = "#/products";
  });

  /* ---------------- Delete ---------------- */
  let deleting = null;
  let returnFocus = null;

  function openDelete(p, trigger) {
    deleting = p;
    returnFocus = trigger;
    $("pdel-name").textContent = p.name;
    $("pdel-error").hidden = true;
    $("product-delete-modal").hidden = false;
    $("pdel-cancel").focus();
  }

  function closeDelete() {
    if ($("pdel-confirm").disabled) return;
    $("product-delete-modal").hidden = true;
    if (returnFocus && document.body.contains(returnFocus)) returnFocus.focus();
  }

  $("pdel-cancel").addEventListener("click", closeDelete);
  $("product-delete-modal").addEventListener("click", (e) => e.target.matches("[data-close]") && closeDelete());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("product-delete-modal").hidden) closeDelete();
  });
  $("pdel-confirm").addEventListener("click", async () => {
    const btn = $("pdel-confirm");
    btn.disabled = true;
    btn.textContent = "Deleting…";
    try {
      if (preview) {
        products = products.filter((p) => p.id !== deleting.id);
      } else {
        const { error, count } = await db().from("products").delete({ count: "exact" }).eq("id", deleting.id);
        if (error) throw error;
        if (!count) throw new Error("The product was not deleted. Refresh the page and try again.");
        await removeFiles(deleting.photos);
      }
      btn.disabled = false;
      closeDelete();
      await showList();
    } catch (err) {
      console.error(err);
      $("pdel-error").textContent = `Could not delete: ${message(err)}`;
      $("pdel-error").hidden = false;
    }
    btn.disabled = false;
    btn.textContent = "Delete product";
  });

  window.SYKAdminProducts = { showList, showForm, setPreview: (on) => (preview = on) };
})();
