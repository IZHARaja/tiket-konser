'use strict';

/**
 * pdfService.js — Generasi PDF tiket secara server-side.
 *
 * Membuat satu file PDF per tiket (sesuai jumlah/qty), lengkap dengan:
 *  - ID Tiket unik alfanumerik (contoh: TIX-FEST-001-ABCD)
 *  - QR Code unik yang bisa di-scan di venue
 *  - Data pemesan, kategori, tanggal, venue, nomor pesanan
 *
 * Dependency: pdfkit (render PDF) & qrcode (generate QR sebagai buffer PNG).
 */

const PDFDocument = require('pdfkit');
const QRCode      = require('qrcode');

// ── Palet warna (koordinasi dengan tema Retro Ticket) ───────────────────────
const COLORS = {
  navy:      [26, 40, 69],      // #1A2845
  gold:      [201, 145, 58],    // #C9913A
  brick:     [184, 58, 26],     // #B83A1A
  cream:     [244, 238, 221],   // #F4EEDD
  darkCream: [232, 220, 196],   // #E8DCC4
  brown:     [101, 72, 30],     // #65481E
  darkBrown: [50, 30, 5],       // #321E05
  white:     [255, 255, 255],
};

function rgb(c)   { return `rgb(${c[0]},${c[1]},${c[2]})`; }
function rupiah(n){ return 'Rp ' + Number(n).toLocaleString('id-ID'); }
function esc(text) {
   return String(text ?? '—')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
}

function formatEventDate(value) {
   if (!value) return 'Tanggal belum ditentukan';
   const date = new Date(`${value}T00:00:00`);
   if (Number.isNaN(date.getTime())) return value;
   return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
   }).format(date);
}

function resolveTimezoneLabel(zonaWaktu = '', venue = '') {
   const explicit = String(zonaWaktu || '').trim().toUpperCase();
   if (['WIB', 'WITA', 'WIT'].includes(explicit)) return explicit;

   const location = String(venue || '').toUpperCase();
   if (/(MAKASSAR|SULAWESI|DENPASAR|BALI|MATARAM|KUPANG|SAMARINDA|BALIKPAPAN|KENDARI|PALU|MANADO)/.test(location)) {
      return 'WITA';
   }
   if (/(PAPUA|JAYAPURA|AMBON|SORONG|TERNATE|TIDORE)/.test(location)) {
      return 'WIT';
   }
   return 'WIB';
}

function formatEventTime(value, zonaWaktu = '', venue = '') {
   if (!value) return 'Jam belum ditentukan';
   return `${value} ${resolveTimezoneLabel(zonaWaktu, venue)}`;
}

function wrapSvgText(value, maxCharsPerLine, maxLines = 2) {
   const words = String(value || '—').split(/\s+/).filter(Boolean);
   if (!words.length) return ['—'];

   const lines = [];
   let current = '';
   words.forEach((word) => {
      const next = current ? `${current} ${word}` : word;
      if (!current || next.length <= maxCharsPerLine) {
         current = next;
         return;
      }

      lines.push(current);
      current = word;
   });

   if (current) lines.push(current);
   if (lines.length <= maxLines) return lines;

   const trimmed = lines.slice(0, maxLines);
   trimmed[maxLines - 1] = `${trimmed[maxLines - 1].slice(0, Math.max(0, maxCharsPerLine - 1)).trim()}…`;
   return trimmed;
}

/**
 * Membangun ID tiket alfanumerik yang unik per tiket dalam satu pesanan.
 */
function buildTicketId(order, index) {
  const suffix = order.id.replace(/-/g, '').substring(0, 4).toUpperCase();
  return `TIX-FEST-${String(index).padStart(3, '0')}-${suffix}`;
}

/**
 * Menghasilkan satu dokumen PDF tiket landscape (210×75 mm).
 * @returns {Promise<Buffer>} buffer PDF
 */
async function buildSingleTicketPDF(order, index) {
  const ticketId  = buildTicketId(order, index);
  const qrPayload = `${ticketId}|${order.id.toUpperCase()}`;
   const ticketIdLines = wrapSvgText(ticketId, 12, 2);
   const orderIdLines = wrapSvgText(order.id.toUpperCase(), 12, 3);
   const eventTitle = (order.nama_event || order.nama_produk || 'Tiket Konser').trim().toUpperCase();

  // QR code sebagai buffer PNG — resolusi tinggi agar mudah di-scan
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 300, margin: 1, errorCorrectionLevel: 'H',
    color: { dark: '#1a1a1a', light: '#ffffff' },
  });
  const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');

  const W   = 760;
  const H   = 300;
  const doc = new PDFDocument({ size: [W, H], margin: 0 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));

  const SPLIT   = 540;
  const STUB_W  = W - SPLIT;
  const eventDate = formatEventDate(order.tanggal);
   const eventTime = formatEventTime(order.waktu, order.zona_waktu, order.venue);
   const gateInfo = String(order.gate_info || '').trim();
  const venue = order.venue || 'Lokasi belum ditentukan';
   const buyerLines = wrapSvgText(order.nama_pembeli || '—', 22, 2);
   const dateLines = wrapSvgText(eventDate, 22, 2);
   const gateInfoLines = gateInfo ? wrapSvgText(gateInfo, 26, 2) : [];

  // ── Background ───────────────────────────────────────────────────────────
  doc.rect(0, 0, SPLIT, H).fill(rgb(COLORS.cream));
  doc.rect(SPLIT, 0, STUB_W, H).fill(rgb(COLORS.darkCream));

  // ── Header navy ──────────────────────────────────────────────────────────
  doc.rect(0, 0, SPLIT, 92).fill(rgb(COLORS.navy));
  doc.fill(rgb(COLORS.gold)).font('Helvetica-Bold').fontSize(26)
     .text('✦ ADMIT ONE ✦', 28, 28, { width: 220 });

  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(42)
     .text(eventTitle, 24, 28,
           { align: 'center', width: SPLIT - 48, ellipsis: true });

  // Kategori badge
  doc.roundedRect(SPLIT - 190, 22, 152, 42, 8, 8).fill(rgb(COLORS.gold));
  doc.fill(rgb(COLORS.navy)).font('Helvetica-Bold').fontSize(26)
     .text(kategoriOf(order).toUpperCase(), SPLIT - 174, 34, { align: 'center', width: 120 });

  // ── Detail baris ─────────────────────────────────────────────────────────
   const detail = (label, value, x, y, maxW) => {
    doc.fill(rgb(COLORS.brown)).font('Helvetica-Bold').fontSize(16)
       .text(label.toUpperCase(), x, y);
    doc.fill(rgb(COLORS.darkBrown)).font('Helvetica').fontSize(21)
       .text(value || '—', x, y + 24, { width: maxW, lineGap: 2 });
  };

   const detailLines = (label, lines, x, y, maxW, { fontSize = 19, lineHeight = 18 } = {}) => {
      doc.fill(rgb(COLORS.brown)).font('Helvetica-Bold').fontSize(16)
         .text(label.toUpperCase(), x, y);

      doc.fill(rgb(COLORS.darkBrown)).font('Helvetica').fontSize(fontSize);
      lines.forEach((line, idx) => {
         doc.text(line || '—', x, y + 24 + (idx * lineHeight), {
            width: maxW,
            lineBreak: false,
         });
      });
   };

   detailLines('Nama Pembeli', buyerLines, 30, 122, 228, { fontSize: buyerLines.length > 1 ? 17 : 19, lineHeight: 18 });
   detailLines('Tanggal Event', dateLines, 300, 122, 220, { fontSize: dateLines.length > 1 ? 18 : 19, lineHeight: 18 });
  detail('Kategori Tiket', `${kategoriOf(order)} / Standing`, 30, 198, 210);
  detail('Waktu', eventTime, 300, 198, 210);
   if (gateInfoLines.length) {
      detailLines('Gate / Check-in', gateInfoLines, 300, 228, 210, { fontSize: gateInfoLines.length > 1 ? 11 : 12, lineHeight: 12 });
   }
  detail('Lokasi / Venue', venue, 30, 248, 470);

  // ── Bottom strip navy ────────────────────────────────────────────────────
  doc.rect(0, H - 56, SPLIT, 56).fill(rgb(COLORS.navy));
   doc.fill(rgb(COLORS.gold)).font('Courier-Bold').fontSize(24).text(ticketId, 28, H - 34, { width: 280, ellipsis: false });
  doc.fill('#B4A05A').font('Helvetica-Bold').fontSize(10)
       .text('ID PESANAN', SPLIT - 26, H - 44, { align: 'right', width: 220 });
  doc.fill('#D9C07E').font('Courier-Bold').fontSize(9)
       .text(orderIdLines[0], SPLIT - 26, H - 32, { align: 'right', width: 220 });
  if (orderIdLines[1]) {
      doc.text(orderIdLines[1], SPLIT - 26, H - 22, { align: 'right', width: 220 });
   }
   if (orderIdLines[2]) {
      doc.text(orderIdLines[2], SPLIT - 26, H - 12, { align: 'right', width: 220 });
  }
  doc.fill('#A08C50').font('Helvetica').fontSize(12)
     .text(`Tiket ${index} dari ${order.jumlah}`, 30, H - 15, { width: 140 });

  // ── Perforated edge (garis putus-putus + takik) ──────────────────────────
  doc.circle(SPLIT, -2, 18).fill(rgb(COLORS.darkCream)).stroke(rgb(COLORS.brown));
  doc.circle(SPLIT, H + 2, 18).fill(rgb(COLORS.darkCream)).stroke(rgb(COLORS.brown));
  doc.moveTo(SPLIT, 26).dash(6, { space: 5 }).lineTo(SPLIT, H - 26).stroke(rgb(COLORS.brown));
  doc.undash();

  // ── Stub (kanan) + QR ────────────────────────────────────────────────────
  const stubCX = SPLIT + STUB_W / 2;
  doc.rect(SPLIT, 0, STUB_W, 82).fill(rgb(COLORS.navy));
  doc.fill(rgb(COLORS.gold)).font('Helvetica-Bold').fontSize(24)
     .text('SCAN DI VENUE', SPLIT, 28, { align: 'center', width: STUB_W });

  const QR_SIZE = 126;
  const qrX = stubCX - QR_SIZE / 2;
  const qrY = 104;
  doc.rect(qrX - 1.5, qrY - 1.5, QR_SIZE + 3, QR_SIZE + 3)
     .fill('#ffffff').stroke(rgb(COLORS.brown));
  doc.image(qrBuffer, qrX, qrY, { width: QR_SIZE, height: QR_SIZE });

  doc.fill(rgb(COLORS.darkBrown)).font('Courier-Bold').fontSize(15)
     .text(ticketIdLines[0], SPLIT + 18, qrY + QR_SIZE + 18, { align: 'center', width: STUB_W - 36 });
  if (ticketIdLines[1]) {
    doc.text(ticketIdLines[1], SPLIT + 18, qrY + QR_SIZE + 36, { align: 'center', width: STUB_W - 36 });
  }
  doc.fill(rgb(COLORS.brown)).font('Helvetica').fontSize(12)
     .text('Tunjukkan saat masuk venue.', SPLIT + 18, H - 42, { align: 'center', width: STUB_W - 36 });
  doc.text('Tidak dapat digandakan.', SPLIT + 18, H - 24, { align: 'center', width: STUB_W - 36 });

  doc.end();
  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}

/**
 * Menghasilkan array buffer PDF — satu per tiket sesuai order.jumlah.
 */
async function buildTicketsPDFBuffer(order) {
  const buffers = [];
  for (let i = 1; i <= order.jumlah; i++) {
    buffers.push(await buildSingleTicketPDF(order, i));
  }
  return buffers;
}

function kategoriOf(order) {
  return order.kategori || order.nama_produk.split('—')[1]?.trim() || 'Reguler';
}

async function buildTicketSVG(order, index) {
   const ticketId = buildTicketId(order, index);
   const qrPayload = `${ticketId}|${order.id.toUpperCase()}`;
   const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 600,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#1a1a1a', light: '#ffffff' },
   });

   const kategori = kategoriOf(order);
   const eventNameLines = wrapSvgText((order.nama_event || order.nama_produk).trim().toUpperCase(), 24, 2).map(esc);
   const buyerLines = wrapSvgText(order.nama_pembeli || '—', 22, 2).map(esc);
   const tanggalLines = wrapSvgText(formatEventDate(order.tanggal), 22, 2).map(esc);
   const waktu = esc(formatEventTime(order.waktu, order.zona_waktu, order.venue));
   const gateInfoRaw = String(order.gate_info || '').trim();
   const gateInfoLines = gateInfoRaw ? wrapSvgText(gateInfoRaw, 22, 2).map(esc) : [];
   const venueLines = wrapSvgText(order.venue || 'Lokasi belum ditentukan', 36, 3).map(esc);
   const ticketIdLines = wrapSvgText(ticketId, 12, 2).map(esc);
   const orderIdLines = wrapSvgText(order.id.toUpperCase(), 12, 3).map(esc);

   return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1480" height="700" viewBox="0 0 1480 700">
   <rect width="1480" height="700" fill="#E8DCC4"/>
   <rect x="0" y="0" width="1060" height="700" fill="#F4EEDD"/>
   <rect x="0" y="0" width="1060" height="154" fill="#1A2845"/>
   <rect x="0" y="590" width="1060" height="110" fill="#1A2845"/>
   <rect x="1060" y="0" width="420" height="118" fill="#1A2845"/>
   <line x1="1060" y1="34" x2="1060" y2="666" stroke="#65481E" stroke-width="5" stroke-dasharray="12 10"/>
   <circle cx="1060" cy="0" r="32" fill="#E8DCC4" stroke="#65481E" stroke-width="4"/>
   <circle cx="1060" cy="700" r="32" fill="#E8DCC4" stroke="#65481E" stroke-width="4"/>
   <text x="60" y="64" fill="#C9913A" font-size="40" font-family="Helvetica, Arial, sans-serif" font-weight="700">✦ ADMIT ONE ✦</text>
   ${eventNameLines.map((line, idx) => `<text x="530" y="${82 + (idx * 48)}" fill="#ffffff" font-size="64" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700">${line}</text>`).join('')}
   <rect x="728" y="36" width="250" height="66" rx="12" fill="#D59D39"/>
   <text x="853" y="80" fill="#1A2845" font-size="38" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700">${esc(kategori.toUpperCase())}</text>
   <text x="56" y="212" fill="#65481E" font-size="24" font-family="Helvetica, Arial, sans-serif" font-weight="700">NAMA PEMBELI</text>
   ${buyerLines.map((line, idx) => `<text x="56" y="${260 + (idx * 36)}" fill="#321E05" font-size="${buyerLines.length > 1 ? 30 : 34}" font-family="Helvetica, Arial, sans-serif">${line}</text>`).join('')}
   <text x="620" y="212" fill="#65481E" font-size="24" font-family="Helvetica, Arial, sans-serif" font-weight="700">TANGGAL EVENT</text>
   ${tanggalLines.map((line, idx) => `<text x="620" y="${258 + (idx * 34)}" fill="#321E05" font-size="${tanggalLines.length > 1 ? 28 : 32}" font-family="Helvetica, Arial, sans-serif">${line}</text>`).join('')}
   <text x="56" y="340" fill="#65481E" font-size="24" font-family="Helvetica, Arial, sans-serif" font-weight="700">KATEGORI TIKET</text>
   <text x="56" y="388" fill="#321E05" font-size="34" font-family="Helvetica, Arial, sans-serif">${esc(kategori)} / Standing</text>
   <text x="620" y="340" fill="#65481E" font-size="24" font-family="Helvetica, Arial, sans-serif" font-weight="700">WAKTU</text>
   <text x="620" y="388" fill="#321E05" font-size="34" font-family="Helvetica, Arial, sans-serif">${waktu}</text>
   <text x="56" y="424" fill="#65481E" font-size="24" font-family="Helvetica, Arial, sans-serif" font-weight="700">LOKASI / VENUE</text>
   ${venueLines.map((line, idx) => `<text x="56" y="${464 + (idx * 34)}" fill="#321E05" font-size="25" font-family="Helvetica, Arial, sans-serif">${line}</text>`).join('')}
   ${gateInfoLines.length ? `<text x="620" y="424" fill="#65481E" font-size="24" font-family="Helvetica, Arial, sans-serif" font-weight="700">GATE / CHECK-IN</text>` : ''}
   ${gateInfoLines.map((line, idx) => `<text x="620" y="${464 + (idx * 28)}" fill="#321E05" font-size="${gateInfoLines.length > 1 ? 24 : 27}" font-family="Helvetica, Arial, sans-serif">${line}</text>`).join('')}
   ${ticketIdLines.map((line, idx) => `<text x="56" y="${652 + (idx * 34)}" fill="#C9913A" font-size="40" font-family="Courier New, monospace" font-weight="700">${line}</text>`).join('')}
   <text x="56" y="610" fill="#D9C07E" font-size="18" font-family="Helvetica, Arial, sans-serif">TIKET ${index} DARI ${order.jumlah}</text>
   <text x="1020" y="636" fill="#B4A05A" font-size="17" text-anchor="end" font-family="Helvetica, Arial, sans-serif">ID PESANAN</text>
   ${orderIdLines.map((line, idx) => `<text x="1020" y="${658 + (idx * 18)}" fill="#D9C07E" font-size="15" text-anchor="end" font-family="Courier New, monospace">${line}</text>`).join('')}
   <text x="1270" y="72" fill="#C9913A" font-size="34" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700">SCAN DI VENUE</text>
   <rect x="1148" y="152" width="244" height="244" rx="12" fill="#ffffff" stroke="#65481E" stroke-width="4"/>
   <image href="${qrDataUrl}" x="1162" y="166" width="216" height="216" preserveAspectRatio="xMidYMid meet"/>
   ${ticketIdLines.map((line, idx) => `<text x="1270" y="${494 + (idx * 26)}" fill="#321E05" font-size="22" text-anchor="middle" font-family="Courier New, monospace" font-weight="700">${line}</text>`).join('')}
   <text x="1270" y="560" fill="#65481E" font-size="20" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">Tunjukkan saat masuk venue</text>
   <text x="1270" y="590" fill="#65481E" font-size="20" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">Tidak dapat digandakan</text>
</svg>`;
}

function buildStrukSVG(order) {
   const lines = [
      ['ID Pesanan', order.id.toUpperCase()],
      ['Tiket', order.nama_produk],
   ['Tanggal Event', formatEventDate(order.tanggal)],
   ['Jam Event', formatEventTime(order.waktu, order.zona_waktu, order.venue)],
   ['Gate / Check-in', order.gate_info || '—'],
   ['Venue', order.venue || 'Lokasi belum ditentukan'],
      ['Jumlah', `${order.jumlah} tiket`],
      ['Pembeli', order.nama_pembeli],
      ['Email', order.email],
      ['Metode Bayar', (order.metode_pembayaran || '-').toUpperCase()],
      ['Status', order.status],
      ['Total Bayar', rupiah(order.total_harga)],
   ];

   const rows = lines.map(([label, value], idx) => {
   const y = 190 + (idx * 68);
      return `
         <text x="72" y="${y}" fill="#65481E" font-size="24" font-family="Helvetica, Arial, sans-serif">${esc(label)}</text>
      <text x="1110" y="${y}" fill="#1A2845" font-size="26" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-weight="${idx === 0 || idx === lines.length - 1 ? '700' : '400'}">${esc(value)}</text>
      <line x1="72" y1="${y + 16}" x2="1110" y2="${y + 16}" stroke="#B4A064" stroke-width="2" />`;
   }).join('');

   return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="1754" viewBox="0 0 1240 1754">
   <rect width="1240" height="1754" fill="#F4EEDD"/>
   <rect x="0" y="0" width="1240" height="170" fill="#1A2845"/>
   <text x="620" y="66" fill="#C9913A" font-size="50" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700">FESTIVAL STAND UP COMEDY TOUR</text>
   <text x="620" y="108" fill="#D4D4D4" font-size="28" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">STRUK PEMBAYARAN RESMI</text>
   <text x="620" y="142" fill="#D4D4D4" font-size="22" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">${esc(new Date(order.created_at || Date.now()).toLocaleString('id-ID'))}</text>
   <line x1="72" y1="190" x2="1168" y2="190" stroke="#C9913A" stroke-width="5" />
   ${rows}
   <rect x="72" y="920" width="1096" height="140" rx="14" fill="#FFF8EC" stroke="#C9913A" stroke-width="4"/>
   <text x="620" y="982" fill="#1E5A26" font-size="34" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700">✓ PEMBAYARAN TELAH DIKONFIRMASI</text>
   <text x="620" y="1028" fill="#3C3C3C" font-size="22" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">Simpan struk ini sebagai bukti pembelian tiket Anda.</text>
   <text x="620" y="1060" fill="#3C3C3C" font-size="20" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">Tiket resmi tersedia di akun user dalam format PDF maupun image.</text>
   <rect x="0" y="1654" width="1240" height="100" fill="#1A2845"/>
   <text x="620" y="1716" fill="#C9913A" font-size="22" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">Festival Stand Up Comedy Tour · Sistem Pemesanan Tiket Konser</text>
</svg>`;
}

/**
 * Membangun PDF struk pembayaran (format A5 portrait).
 * @returns {Promise<Buffer>} buffer PDF struk
 */
async function buildStrukPDF(order) {
  const doc = new PDFDocument({ size: 'A5', margin: 28 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const W = doc.page.width;
  const H = doc.page.height;
  const pageMargin = 28;
  const lineRight = W - pageMargin;
  const eventDate = formatEventDate(order.tanggal);
   const eventTime = formatEventTime(order.waktu, order.zona_waktu, order.venue);

  // Header navy
  doc.rect(0, 0, W, 92).fill(rgb(COLORS.navy));
  doc.fill(rgb(COLORS.gold)).font('Helvetica-Bold').fontSize(20)
     .text('FESTIVAL STAND UP COMEDY TOUR', 0, 26, { align: 'center', width: W });
  doc.fill('#C8C8C8').font('Helvetica').fontSize(10)
     .text('STRUK PEMBAYARAN RESMI', 0, 52, { align: 'center', width: W });
  doc.fill('#C8C8C8').font('Helvetica').fontSize(9)
     .text(new Date(order.created_at || Date.now()).toLocaleString('id-ID'), 0, 68, { align: 'center', width: W });

  // Gold rule
  doc.moveTo(pageMargin, 110).lineTo(lineRight, 110).lineWidth(2).stroke(rgb(COLORS.gold));

  let y = 130;
  const row = (label, value, bold = false) => {
    const textValue = String(value ?? '—');
    const availableWidth = W - (pageMargin * 2) - 100;
    doc.fill(rgb(COLORS.brown)).font('Helvetica-Bold').fontSize(9).text(label.toUpperCase(), pageMargin, y);
    doc.fill(rgb(COLORS.navy)).font(bold ? 'Helvetica-Bold' : 'Helvetica')
       .fontSize(bold ? 10.5 : 9.5)
       .text(textValue, pageMargin + 100, y - 1, { align: 'right', width: availableWidth });
    const rowHeight = Math.max(24, doc.heightOfString(textValue, { width: availableWidth, align: 'right' }) + 10);
    doc.moveTo(pageMargin, y + rowHeight).lineTo(lineRight, y + rowHeight).lineWidth(1).stroke('#B4A064');
    y += rowHeight + 12;
  };

  row('ID Pesanan', order.id.toUpperCase());
  row('Tiket', order.nama_produk, true);
  row('Tanggal Event', eventDate);
  row('Jam Event', eventTime);
  row('Venue', order.venue || 'Lokasi belum ditentukan');
  row('Jumlah', `${order.jumlah} tiket`);
  row('Pembeli', order.nama_pembeli);
  row('Email', order.email);
  row('Metode Bayar', (order.metode_pembayaran || '-').toUpperCase());
  row('Status', order.status);
  row('Total Bayar', rupiah(order.total_harga), true);

  // Confirmed box
  y += 10;
  doc.roundedRect(pageMargin, y, W - (pageMargin * 2), 74, 10, 10).fill(rgb(COLORS.cream)).stroke(rgb(COLORS.gold));
  doc.fill('#1E5A26').font('Helvetica-Bold').fontSize(13)
     .text('✓ PEMBAYARAN TELAH DIKONFIRMASI', pageMargin, y + 20, { align: 'center', width: W - (pageMargin * 2) });
  doc.fill('#3C3C3C').font('Helvetica').fontSize(9.5)
     .text('Simpan struk ini sebagai bukti pembelian tiket Anda. Tiket resmi tersedia di akun user dan siap digunakan saat masuk venue.', pageMargin + 16, y + 42, { align: 'center', width: W - ((pageMargin + 16) * 2) });

  // Footer
  doc.rect(0, H - 16, W, 16).fill(rgb(COLORS.navy));
  doc.fill(rgb(COLORS.gold)).font('Helvetica').fontSize(7)
     .text('Festival Stand Up Comedy Tour · Sistem Pemesanan Tiket Konser', W / 2, H - 10, { align: 'center', width: W });

  doc.end();
  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}

module.exports = {
  buildTicketId,
  buildSingleTicketPDF,
  buildTicketsPDFBuffer,
   buildTicketSVG,
  buildStrukPDF,
   buildStrukSVG,
  rupiah,
};
