// QR kart: veri, geometri ve dosya çıktıları

export function vcardEsc(s) {
  return String(s || "").trim().replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,");
}

export function buildPayload(mode, f) {
  if (mode === "text") return String(f.text || "").trim();
  if (mode === "wifi") {
    const e = (s) => String(s || "").replace(/([\\;,:"])/g, "\\$1");
    const auth = f.wifiAuth || "WPA";
    return `WIFI:T:${auth};S:${e(f.ssid)};${auth === "nopass" ? "" : `P:${e(f.wifiPass)};`}${f.wifiHidden ? "H:true;" : ""};`;
  }
  const L = ["BEGIN:VCARD", "VERSION:3.0"];
  const ad = vcardEsc(f.ad), soyad = vcardEsc(f.soyad), unvan = vcardEsc(f.unvan);
  L.push(`N:${soyad};${ad}${unvan ? `;;${unvan}` : ""}`);
  L.push(`FN:${[f.unvan, f.ad, f.soyad].map((s) => String(s || "").trim()).filter(Boolean).join(" ")}`);
  if (f.kurum || f.birim) L.push(`ORG:${vcardEsc(f.kurum)}${f.birim ? ";" + vcardEsc(f.birim) : ""}`);
  if (f.gorev) L.push(`TITLE:${vcardEsc(f.gorev)}`);
  if (f.cep) L.push(`TEL;TYPE=CELL:${f.cep.replace(/[^\d+]/g, "")}`);
  if (f.istel) L.push(`TEL;TYPE=WORK:${f.istel.replace(/[^\d+]/g, "")}`);
  if (f.eposta) L.push(`EMAIL:${f.eposta.trim()}`);
  if (f.web) L.push(`URL:${f.web.trim()}`);
  L.push("END:VCARD");
  return L.join("\n");
}

// QR matrisini üret (UTF-8, sürüm otomatik)
export function makeMatrix(qrcode, text, ecl = "L") {
  qrcode.stringToBytes = (s) => Array.from(new TextEncoder().encode(s));
  const q = qrcode(0, ecl);
  q.addData(text, "Byte");
  q.make();
  const n = q.getModuleCount();
  const m = [];
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(q.isDark(r, c));
    m.push(row);
  }
  return { matrix: m, n, version: (n - 17) / 4 };
}

// Kart yerleşimi: QR kartın kısa kenarına sığar, ortalanır
export function layout(n, o) {
  const side = Math.min(o.width, o.height);
  const mod = side / (n + 2 * o.quiet);
  const qr = mod * n;
  return { mod, qr, x0: (o.width - qr) / 2, y0: (o.height - qr) / 2 };
}

export function buildCard(M, matrix, o) {
  const { CrossSection, Manifold } = M;
  const n = matrix.length;
  const { mod, x0, y0 } = layout(n, o);
  const g = 0.01; // çapraz değen kareler birleşsin diye küçük taşma
  const mirror = o.face === "bottom"; // alttan bakınca düz okunsun
  const polys = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!matrix[r][c]) continue;
      let x = x0 + c * mod;
      const y = o.height - (y0 + (r + 1) * mod);
      if (mirror) x = o.width - x - mod;
      polys.push([[x - g, y - g], [x + mod + g, y - g], [x + mod + g, y + mod + g], [x - g, y + mod + g]]);
    }
  }
  const rad = Math.max(0.01, Math.min(o.radius, o.width / 2 - 0.1, o.height / 2 - 0.1));
  const cardCS = CrossSection.square([o.width - 2 * rad, o.height - 2 * rad])
    .translate([rad, rad]).offset(rad, "Round", 2, 48);
  const darkCS = new CrossSection(polys, "Positive").intersect(cardCS);
  let black = darkCS.extrude(o.qrDepth);
  if (o.face === "top") black = black.translate([0, 0, o.thickness - o.qrDepth]);
  const slab = cardCS.extrude(o.thickness);
  const white = slab.subtract(black);
  return { white: white.getMesh(), black: black.getMesh(), mod };
}

// İkili STL
export function toSTL(mesh) {
  const { vertProperties: v, triVerts: t, numProp: p } = mesh;
  const nt = t.length / 3;
  const buf = new ArrayBuffer(84 + nt * 50);
  const dv = new DataView(buf);
  dv.setUint32(80, nt, true);
  let o = 84;
  for (let i = 0; i < nt; i++) {
    const a = t[3 * i] * p, b = t[3 * i + 1] * p, c = t[3 * i + 2] * p;
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
    const wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true);
    o += 12;
    for (const k of [a, b, c]) {
      dv.setFloat32(o, v[k], true); dv.setFloat32(o + 4, v[k + 1], true); dv.setFloat32(o + 8, v[k + 2], true);
      o += 12;
    }
    o += 2;
  }
  return new Uint8Array(buf);
}

function meshXML(mesh, id, name) {
  const { vertProperties: v, triVerts: t, numProp: p } = mesh;
  const out = [`<object id="${id}" name="${name}" type="model"><mesh><vertices>`];
  for (let i = 0; i < v.length; i += p)
    out.push(`<vertex x="${v[i].toFixed(4)}" y="${v[i + 1].toFixed(4)}" z="${v[i + 2].toFixed(4)}"/>`);
  out.push("</vertices><triangles>");
  for (let i = 0; i < t.length; i += 3)
    out.push(`<triangle v1="${t[i]}" v2="${t[i + 1]}" v3="${t[i + 2]}"/>`);
  out.push("</triangles></mesh></object>");
  return out.join("");
}

// Tek nesne, iki parça (beyaz + siyah)
export function to3MF(white, black, o) {
  const cx = 128 - o.width / 2, cy = 128 - o.height / 2;
  const model = '<?xml version="1.0" encoding="UTF-8"?>' +
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">' +
    "<resources>" + meshXML(white, 1, "beyaz") + meshXML(black, 2, "siyah") +
    '<object id="3" name="qr_kart" type="model"><components><component objectid="1"/><component objectid="2"/></components></object>' +
    `</resources><build><item objectid="3" transform="1 0 0 0 1 0 0 0 1 ${cx.toFixed(3)} ${cy.toFixed(3)} 0"/></build></model>`;
  return zip([
    ["[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'],
    ["_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'],
    ["3D/3dmodel.model", model],
  ]);
}

// Sıkıştırmasız ZIP
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function zip(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let off = 0;
  for (const [name, content] of files) {
    const nb = enc.encode(name);
    const data = typeof content === "string" ? enc.encode(content) : content;
    const crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
    h.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(h.buffer), nb, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const csize = central.reduce((s, a) => s + a.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, csize, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
  let p = 0;
  for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}
