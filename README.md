# The SYK Atelier · India — website and internship certificates

Static website (HTML5, CSS3, vanilla JavaScript) with Supabase (database, authentication,
storage), jsPDF certificates, QRCode.js verification codes, hosted on Netlify.
No build step and no npm install: every library is included in `/vendor`.

## Pages

| Page | URL | What it does |
| --- | --- | --- |
| Homepage | `/` | Hero from the client reference, menu, Shop Now / Cart, Explore Yojan Store, Internship Opportunities |
| Internship Opportunities | `/internships.html` | Completed-student directory (name, internship, completion date, View Certificate) |
| Yojan Store | `/store.html` | Products added in the admin: photos, name, price, details. Display only, no cart or checkout |
| Certificate view | modal on the directory | Shows the **saved original PDF**, certificate ID, valid status, Download |
| Verification (QR target) | `/certificate/SYK-2026-0001` | Valid / invalid status, details, saved PDF, Download. Never regenerates anything |
| Admin | `/admin/` | Email + password login, dashboard, student records, Add New Student |

## How issuing works

1. Admin fills the 14 fields of **Add New Student** (Ms./Mr., student, father's name, course,
   semester, roll no., college, internship name, start and completion dates, hours ≥ 120,
   academic year, signatory name and designation) and confirms the details.
2. The record is saved as **draft**; the database assigns the ID `SYK-<year>-<0001>`.
3. The browser builds the certificate PDF (A4 landscape, `js/certificate-pdf.js`) with a QR code
   for `SITE_URL/certificate/<ID>`.
4. The PDF is uploaded to the private Supabase Storage bucket `certificates`.
5. Only after the upload succeeds is the record switched to **published**, so it appears on the
   public Internship page. If step 4 fails, the record stays private and the admin can press
   **Finish issuing** in Student Records.

Published certificates can't be edited, so the stored PDF stays the original.

## Products

**Admin → Products** adds, edits, hides and deletes store products. Each has 1 to 4 photos (reduced to
1600 px in the browser before upload), a name and a price, plus optional old price, category, size,
colour, material, description and availability. A saved product appears in the store straight away
unless "Show this product on the website" is off. "Order Now" is shown as "Coming soon".

This needs [`supabase/products.sql`](supabase/products.sql) to be run once in the Supabase SQL Editor.

## Security

- Only the public **anon** key goes in `js/config.js`. Never put the service-role key in any file here.
- RLS: the `certificates` and `admins` tables are admin-only. Visitors read through two functions
  that return **published** certificates only and leave out father's name, roll number and
  college (those appear only on the certificate PDF itself).
- Storage bucket is **private**. A visitor can download a PDF only if its certificate is published.
- Products: visitors can read only visible products. Photos are in the **public** `products` bucket;
  only admins can upload or delete them.
- Admin actions require a Supabase user listed in `public.admins`. Turn off public sign-ups.

## Setup

### 1. Supabase
1. Create a project at supabase.com.
2. **SQL Editor → New query** → paste [`supabase/schema.sql`](supabase/schema.sql) → Run.
   Then do the same with [`supabase/products.sql`](supabase/products.sql).
   Both files are safe to run again after an update; run the new version **before** deploying the site.
3. **Authentication → Sign In / Providers**: turn off "Allow new users to sign up".
4. **Authentication → Users → Add user**: create the admin (email, password, auto-confirm).
5. Make that user an admin (SQL editor):
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'admin@example.com';
   ```

### 2. `js/config.js`
| Setting | Value |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
| `SITE_URL` | `https://thesykatelier.com`. **Printed in every QR code**, so the domain must stay active |
| `STORE_URL`, `CART_URL` | Store page (`/store.html`) and cart link. While one is empty, its button is shown but goes nowhere |
| `ORG_ADDRESS`, `ORG_CONTACT` | Optional lines under the letterhead on certificates |
| `SIGNATURE_IMAGE` | Transparent PNG of the stamp and signature, printed on every new certificate. The signatory name and designation are fixed in `admin/index.html` so they always match the signature |

### 3. Logo
The logo is used from two transparent, square PNGs. To change it, replace both files under the same
names: `assets/images/logo.png` (480 px: certificates, large logo on pages) and
`assets/images/logo-small.png` (192 px: header, admin, browser tab). Issued certificates keep the logo
they were made with.

### 4. Hero photo
Replace `assets/images/hero.jpg` with the client's original photo (landscape, at least 2000 px
wide, model on the right). The current file is cropped from the design reference.

### 5. Netlify
Drag this folder into Netlify (or connect the GitHub repo, publish directory `.`, no build
command). `netlify.toml` already rewrites `/certificate/*` to the verification page and sets
security headers. Then add the Netlify address to Supabase → Authentication → URL Configuration.

### Local preview
Without Supabase keys the site runs as a **design preview** with sample students; the admin
login offers "Open dashboard preview", where submitting the form builds the PDF but saves
nothing. Serve the folder with any static server, e.g. `npx serve .` (the pretty
`/certificate/<ID>` link needs Netlify; locally use `/certificate.html?id=SYK-2026-0001`).

## Certificate format

The certificate uses the wording of the official "Certificate of Internship" format (NEP 2020
Undergraduate Curriculum) supplied by the client. Keep that wording when changing the design.

- **Filled in from the form:** Ms./Mr. (which also sets D/o or S/o), student, father's name, course,
  semester, roll number, college, academic year, start and completion dates, signing authority.
- **Website only, not printed:** internship name and exact hours. The format has a fixed
  "minimum 120 hours".
- **Added to the format:** letterhead. The certificate number is not printed; it is in the admin panel, the
  website and the QR link.
- **Left out:** the format's notes to the institute, such as "(may be more than one)" and
  "(Static QR Code will not accepted)".

A certificate issued earlier keeps its saved PDF. A new design applies only to new certificates.
The site does not claim any University affiliation.

## Files

```
index.html, store.html, internships.html, certificate.html, admin/index.html
css/styles.css              design system (palette, type, components)
js/config.js                settings (keys, URLs, signature/stamp)
js/common.js                header/menu, data access, PDF viewer, sample data
js/internships.js, js/verify.js, js/store.js
js/admin.js, js/admin-products.js
js/certificate-pdf.js       certificate template (jsPDF + QRCode.js)
supabase/schema.sql         tables, RLS, functions, storage bucket and policies
supabase/products.sql       store products: table, RLS, photo bucket
vendor/                     supabase-js 2.119.2, jsPDF 2.5.2, QRCode.js 1.0.0, pdf.js 4.10.38
fonts/                      Playfair Display, DM Sans (self-hosted; fonts/ttf is used inside the PDF)
netlify.toml                redirects + headers 
```
