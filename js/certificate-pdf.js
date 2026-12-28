/*
 * THE SYK ATELIER — internship certificate template (A4 landscape, print-ready).
 * Used by the admin panel to create the ONE original PDF that is stored in Supabase.
 * Requires: jsPDF (window.jspdf) and QRCode.js (window.QRCode).
 *
 * WORDING: the text follows the official "Certificate of Internship" format (NEP 2020
 * Undergraduate Curriculum) line by line. Change the design freely, but not the wording.
 */
(function () {
  "use strict";

  const INK = [33, 30, 27];        // #211E1B
  const INK_2 = [98, 88, 78];      // #62584E
  const CARAMEL = [138, 106, 74];  // #8A6A4A
  const CARAMEL_D = [94, 69, 48];  // #5E4530
  const CARAMEL_L = [192, 155, 116];
  const TINT = [246, 239, 229];
  const PAPER = [255, 253, 249];
  const W = 297;
  const H = 210;
  const M = 28; // content margin (mm)

  // Ms./Mr. decides the "S/o / D/o" wording of the official format.
  const RELATION = { "Ms.": "D/o", "Mr.": "S/o" };

  function fmtDate(iso) {
    if (!iso) return "";
    const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
      day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
    });
  }

  /* ---------- assets ---------- */
  function qrDataUrl(text) {
    const holder = document.createElement("div");
    holder.style.cssText = "position:fixed;left:-9999px;top:0;";
    document.body.appendChild(holder);
    // eslint-disable-next-line no-new
    new window.QRCode(holder, {
      text, width: 480, height: 480, colorDark: "#211E1B", colorLight: "#FFFFFF",
      correctLevel: window.QRCode.CorrectLevel.M,
    });
    const url = holder.querySelector("canvas").toDataURL("image/png");
    holder.remove();
    return url;
  }

  async function fileDataUrl(src) {
    if (!src) return null;
    try {
      const res = await fetch(src);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => resolve(null);
        r.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  /**
   * Signature for the certificate. An issued certificate is permanent, so a picture that
   * fails to load stops the certificate instead of being left out silently.
   */
  async function requiredImage(src) {
    if (!src) return null;
    const data = await fileDataUrl(src);
    if (!data) throw new Error(`Could not load ${src}. Check the internet connection and try again.`);
    return data;
  }

  // Playfair Display (self-hosted TTF). Falls back to Times if a file can't be loaded.
  const FONT_FILES = {
    normal: "/fonts/ttf/playfair-display-latin-400-normal.ttf",
    italic: "/fonts/ttf/playfair-display-latin-400-italic.ttf",
    semibold: "/fonts/ttf/playfair-display-latin-600-normal.ttf",
    bold: "/fonts/ttf/playfair-display-latin-700-normal.ttf",
  };
  let fontCache = null;
  async function loadFonts() {
    if (!fontCache) {
      fontCache = Promise.all(
        Object.entries(FONT_FILES).map(async ([style, url]) => {
          const data = await fileDataUrl(url);
          return data ? [style, data.split(",")[1]] : null;
        }),
      ).then((list) => list.filter(Boolean));
    }
    return fontCache;
  }
  async function registerFonts(doc) {
    const fonts = await loadFonts();
    fonts.forEach(([style, b64]) => {
      doc.addFileToVFS(`Playfair-${style}.ttf`, b64);
      doc.addFont(`Playfair-${style}.ttf`, "Playfair", style);
    });
    const have = new Set(fonts.map(([s]) => s));
    // display(style) → [family, style] with Times fallback
    return (style) => (have.has(style) ? ["Playfair", style] : ["times", style === "italic" ? "italic" : style === "normal" ? "normal" : "bold"]);
  }

  /* ---------- drawing helpers ---------- */
  function tracked(doc, text, x, y, charSpace, align) {
    const w = doc.getTextWidth(text) + charSpace * (text.length - 1);
    const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    doc.text(text, left, y, { charSpace });
    return w;
  }

  function diamond(doc, x, y, r, color) {
    doc.setFillColor(...color);
    doc.triangle(x - r, y, x, y - r, x + r, y, "F");
    doc.triangle(x - r, y, x, y + r, x + r, y, "F");
  }

  function ornamentRule(doc, cx, y, half, gap) {
    doc.setDrawColor(...CARAMEL);
    doc.setLineWidth(0.3);
    doc.line(cx - half, y, cx - gap, y);
    doc.line(cx + gap, y, cx + half, y);
    diamond(doc, cx, y, 1.3, CARAMEL);
    diamond(doc, cx - gap + 0.2, y, 0.55, CARAMEL_L);
    diamond(doc, cx + gap - 0.2, y, 0.55, CARAMEL_L);
  }

  /** Draws an image centred on (x, y), as large as fits maxW × maxH, never stretched. */
  function placeImage(doc, img, x, y, maxW, maxH) {
    const { width, height } = doc.getImageProperties(img);
    const scale = Math.min(maxW / width, maxH / height);
    const w = width * scale;
    const h = height * scale;
    doc.addImage(img, "PNG", x - w / 2, y - h / 2, w, h, undefined, "FAST");
  }

  function hexPoints(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return pts;
  }
  function polygon(doc, pts, style) {
    const [x0, y0] = pts[0];
    const rel = pts.slice(1).map(([x, y], i) => [x - pts[i][0], y - pts[i][1]]);
    doc.lines(rel, x0, y0, [1, 1], style, true);
  }

  /** Hexagonal emblem with a crochet flower — matches the website emblem. */
  function emblem(doc, cx, cy, r) {
    doc.setFillColor(...CARAMEL);
    polygon(doc, hexPoints(cx, cy, r), "F");
    doc.setDrawColor(...CARAMEL_L);
    doc.setLineWidth(0.25);
    polygon(doc, hexPoints(cx, cy, r * 0.89), "S");
    doc.setFillColor(...INK);
    polygon(doc, hexPoints(cx, cy, r * 0.76), "F");
    doc.setFillColor(...CARAMEL_L);
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      doc.circle(cx + Math.cos(a) * r * 0.4, cy + Math.sin(a) * r * 0.4, r * 0.15, "F");
    }
    doc.setDrawColor(...CARAMEL_L);
    doc.setLineWidth(0.35);
    doc.circle(cx, cy, r * 0.16, "S");
  }

  function corner(doc, x, y, sx, sy) {
    doc.setDrawColor(...CARAMEL);
    doc.setLineWidth(0.5);
    doc.line(x, y, x + sx * 14, y);
    doc.line(x, y, x, y + sy * 14);
    doc.setLineWidth(0.2);
    doc.line(x + sx * 2.2, y + sy * 2.2, x + sx * 8, y + sy * 2.2);
    doc.line(x + sx * 2.2, y + sy * 2.2, x + sx * 2.2, y + sy * 8);
    diamond(doc, x, y, 1.4, CARAMEL);
  }

  /**
   * Splits runs of plain and bold text into centred lines. A run with `keep` (dates, roll
   * numbers) stays on one line, and punctuation never separates from the word before it.
   */
  function layoutRuns(doc, runs, width, size) {
    doc.setFontSize(size);
    // Letter by letter: getTextWidth() applies kerning to longer strings, but doc.text() doesn't draw it.
    const measure = (text, bold) => {
      doc.setFont("times", bold ? "bold" : "normal");
      return [...text].reduce((sum, ch) => sum + doc.getTextWidth(ch), 0);
    };
    const words = [];
    let word = null;
    runs.forEach(({ text, bold = false, keep = false }) => {
      const parts = keep ? [String(text)] : String(text).split(/(\s+)/);
      parts.filter(Boolean).forEach((part) => {
        if (!keep && /^\s+$/.test(part)) {
          word = null;
          return;
        }
        if (!word) words.push((word = { parts: [], width: 0 }));
        const w = measure(part, bold);
        word.parts.push({ text: part, bold, width: w });
        word.width += w;
      });
    });

    const space = measure(" ", false);
    const lines = [];
    let line = null;
    words.forEach((w) => {
      if (!line || line.width + space + w.width > width) lines.push((line = { words: [], width: -space }));
      line.words.push(w);
      line.width += space + w.width;
    });
    return { lines, space, size };
  }

  function drawLines(doc, { lines, space, size }, cx, y, lineH) {
    doc.setFontSize(size);
    lines.forEach((line) => {
      let x = cx - line.width / 2;
      line.words.forEach((w) => {
        w.parts.forEach((p) => {
          doc.setFont("times", p.bold ? "bold" : "normal");
          doc.text(p.text, x, y);
          x += p.width;
        });
        x += space;
      });
      y += lineH;
    });
    return y;
  }

  /* ---------- certificate ---------- */
  async function build(rec, verifyUrl) {
    const relation = RELATION[rec.salutation];
    if (!relation) {
      throw new Error("This record has no Ms./Mr., which the certificate needs. Delete it and add the student again.");
    }
    const cfg = window.SYK_CONFIG || {};
    const org = cfg.ORG_NAME || "The SYK Atelier";
    const place = cfg.ORG_PLACE || "India";
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
    const display = await registerFonts(doc);
    const font = (style) => doc.setFont(...display(style));
    doc.setProperties({
      title: `Certificate of Internship ${rec.certificate_id} – ${rec.student_name}`,
      subject: "Certificate of Internship",
      author: org,
      creator: `${org} Certificates`,
    });
    const cx = W / 2;

    // Paper + frame
    doc.setFillColor(...PAPER);
    doc.rect(0, 0, W, H, "F");
    doc.setDrawColor(...CARAMEL_D);
    doc.setLineWidth(1.1);
    doc.rect(6, 6, W - 12, H - 12);
    doc.setDrawColor(...CARAMEL);
    doc.setLineWidth(0.3);
    doc.rect(8.4, 8.4, W - 16.8, H - 16.8);
    corner(doc, 11.5, 11.5, 1, 1);
    corner(doc, W - 11.5, 11.5, -1, 1);
    corner(doc, 11.5, H - 11.5, 1, -1);
    corner(doc, W - 11.5, H - 11.5, -1, -1);

    // Letterhead
    emblem(doc, cx, 20.5, 7);
    doc.setTextColor(...INK);
    font("semibold");
    doc.setFontSize(17);
    tracked(doc, org.toUpperCase(), cx, 35.5, 1.0, "center");
    doc.setFont("times", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...CARAMEL);
    tracked(doc, place.toUpperCase(), cx, 40, 1.6, "center");
    let y = 40;
    doc.setTextColor(...INK_2);
    [cfg.ORG_ADDRESS, cfg.ORG_CONTACT].filter(Boolean).forEach((l) => {
      y += 3.8;
      doc.setFontSize(8);
      doc.text(String(l), cx, y, { align: "center" });
    });
    y += 4;
    ornamentRule(doc, cx, y, 78, 6);

    // Title
    y += 15.5;
    doc.setTextColor(...INK);
    font("bold");
    doc.setFontSize(30);
    tracked(doc, "Certificate of Internship", cx, y, 0.5, "center");

    // Recipient
    y += 11;
    font("italic");
    doc.setFontSize(13);
    doc.setTextColor(...INK_2);
    doc.text("This is to certify that", cx, y, { align: "center" });
    y += 12;
    const name = `${rec.salutation} ${rec.student_name}`;
    let nameSize = 27;
    doc.setFontSize(nameSize);
    while (nameSize > 12 && doc.getTextWidth(name) > W - 2 * M) doc.setFontSize(--nameSize);
    doc.setTextColor(...INK);
    doc.text(name, cx, y, { align: "center" });
    y += 4;
    doc.setDrawColor(...CARAMEL);
    doc.setLineWidth(0.35);
    doc.line(cx - 62, y, cx + 62, y);
    diamond(doc, cx - 64, y, 0.9, CARAMEL);
    diamond(doc, cx + 64, y, 0.9, CARAMEL);

    // Official wording, with the student's details in bold
    y += 9;
    const paragraphs = [
      [
        { text: `${relation} ` },
        { text: rec.father_name, bold: true },
        { text: ", a student of " },
        { text: rec.course_name, bold: true },
        { text: " Course, Semester " },
        { text: rec.semester, bold: true, keep: true },
        { text: " Roll No. " },
        { text: rec.roll_number, bold: true, keep: true },
        { text: " at " },
        { text: rec.college_name, bold: true },
        { text: " has successfully completed the compulsory internship of minimum 120 hours during the academic year " },
        { text: rec.academic_year, bold: true, keep: true },
        { text: ", in partial fulfillment of the requirements of the NEP 2020 Undergraduate Curriculum." },
      ],
      [
        { text: "The internship was carried out at " },
        { text: `${org}, ${place}`, bold: true },
        { text: " from " },
        { text: fmtDate(rec.start_date), bold: true, keep: true },
        { text: " to " },
        { text: fmtDate(rec.end_date), bold: true, keep: true },
        { text: ". During the internship period, the student was assigned duties and responsibilities relevant to the objectives of the internship and demonstrated sincerity, discipline, and satisfactory performance." },
      ],
    ];
    // Long names and colleges: reduce the text size until the wording clears the QR and signature row.
    const bodyBottom = 154;
    const gap = 3;
    let size = 14;
    let blocks;
    let lineH;
    do {
      size -= 0.5;
      lineH = size * 0.54;
      blocks = paragraphs.map((runs) => layoutRuns(doc, runs, W - 2 * M, size));
    } while (size > 9 && y + blocks.reduce((n, b) => n + b.lines.length, 0) * lineH + gap - lineH > bodyBottom);
    doc.setTextColor(...INK);
    blocks.forEach((block) => {
      y = drawLines(doc, block, cx, y, lineH) + gap;
    });

    // Bottom row: QR | signing authority
    const qr = 27;
    const qx = M;
    const qy = 160;
    doc.setFillColor(...TINT);
    doc.setDrawColor(...CARAMEL);
    doc.setLineWidth(0.3);
    doc.roundedRect(qx - 2, qy - 2, qr + 4, qr + 4, 2, 2, "FD");
    doc.addImage(qrDataUrl(verifyUrl), "PNG", qx, qy, qr, qr);
    const tx = qx + qr + 6;
    doc.setTextColor(...INK);
    font("semibold");
    doc.setFontSize(11);
    doc.text(["Scan QR Code", "for verification link"], tx, qy + 7);
    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...INK_2);
    doc.text("Certificate No.", tx, qy + 20);
    doc.setFont("times", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...INK);
    doc.text(rec.certificate_id, tx, qy + 24.6);

    // Signing authority: stamp and signature together, above the line
    const sigW = 66;
    const sigX = W - M - sigW / 2;
    const lineY = qy + 17;
    const sigImg = await requiredImage(cfg.SIGNATURE_IMAGE);
    if (sigImg) placeImage(doc, sigImg, sigX, lineY - 9.8, 56, 18.4);
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.3);
    doc.line(sigX - sigW / 2, lineY, sigX + sigW / 2, lineY);
    doc.setTextColor(...INK);
    font("semibold");
    doc.setFontSize(11);
    doc.text("(SIGNING AUTHORITY)", sigX, lineY + 5, { align: "center" });
    doc.setFontSize(10);
    doc.text("Signature with Seal", sigX, lineY + 9.6, { align: "center" });
    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...INK_2);
    const signatory = [rec.signatory_name, rec.signatory_designation].filter(Boolean).join(", ");
    doc.text(doc.splitTextToSize(signatory, sigW + 6).slice(0, 3), sigX, lineY + 14, { align: "center" });

    return doc.output("blob");
  }

  window.SYKCertificate = { build, fmtDate };
})();
