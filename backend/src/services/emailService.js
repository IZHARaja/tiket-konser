'use strict';

const nodemailer = require('nodemailer');
const QRCode = require('qrcode');
const pdfService = require('./pdfService');

let _transporter = null;

function normalizeSmtpValue(value) {
  return String(value || '').trim();
}

function normalizeSmtpPassword(value) {
  return normalizeSmtpValue(value).replace(/\s+/g, '');
}

function buildFromAddress() {
  const smtpUser = normalizeSmtpValue(process.env.SMTP_USER);
  const fromEmail = normalizeSmtpValue(process.env.SMTP_FROM_EMAIL) || smtpUser || 'no-reply@festival-ticket.com';
  const fromName = normalizeSmtpValue(process.env.SMTP_FROM_NAME) || 'Festival Tiket Konser';
  return `"${fromName}" <${fromEmail}>`;
}

// Lazy-init: pakai Ethereal (test) jika tidak ada SMTP di env
async function getTransporter() {
  if (_transporter) return _transporter;

  if (process.env.SMTP_HOST) {
    _transporter = nodemailer.createTransport({
      host:   normalizeSmtpValue(process.env.SMTP_HOST),
      port:   Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth:   {
        user: normalizeSmtpValue(process.env.SMTP_USER),
        pass: normalizeSmtpPassword(process.env.SMTP_PASS),
      },
    });
  } else {
    // Auto test account — email muncul di console sebagai link Ethereal
    const testAccount = await nodemailer.createTestAccount();
    _transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email', port: 587, secure: false,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    console.log('  📧 Email mode: Ethereal (test) — link preview muncul di console');
  }

  return _transporter;
}

const INSTR = {
  bank: 'Transfer Bank ke Rekening: <strong>507201029098535</strong> a.n. <strong>IZHAR</strong>',
  dana: 'Transfer DANA ke: <strong>082154108080</strong> a.n. <strong>IZHAR</strong>',
  qris: 'Scan QRIS (lihat barcode di halaman Bukti Pembayaran)',
};

function rupiahFormat(n) {
  return 'Rp ' + Number(n).toLocaleString('id-ID');
}

function escapeHtml(text) {
  return String(text ?? '')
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
  if (/(MAKASSAR|SULAWESI|DENPASAR|BALI|MATARAM|KUPANG|SAMARINDA|BALIKPAPAN|KENDARI|PALU|MANADO)/.test(location)) return 'WITA';
  if (/(PAPUA|JAYAPURA|AMBON|SORONG|TERNATE|TIDORE)/.test(location)) return 'WIT';
  return 'WIB';
}

function formatEventTime(value, zonaWaktu = '', venue = '') {
  if (!value) return 'Jam belum ditentukan';
  return `${value} ${resolveTimezoneLabel(zonaWaktu, venue)}`;
}

function formatPurchaseDate(value) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(value || Date.now()));
}

function buildHtml(order) {
  const instr = INSTR[order.metode_pembayaran] || 'Lihat instruksi di halaman Bukti Pembayaran';
  const eventTitle = escapeHtml(order.nama_event || order.nama_produk);
  return `
<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:32px 16px;background:#f4f4f4;font-family:Arial,sans-serif;color:#222">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:6px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.1)">

  <!-- Header -->
  <div style="background:#1A2845;padding:28px 32px;text-align:center">
    <div style="font-size:1.25rem;font-weight:700;color:#C9913A;letter-spacing:.05em;margin-bottom:6px">
      ${eventTitle}
    </div>
    <div style="font-size:1.5rem;font-weight:700;color:#ffffff;letter-spacing:.08em">KONFIRMASI PESANAN</div>
  </div>

  <!-- Body -->
  <div style="padding:28px 32px">

    <p style="font-size:.95rem;margin:0 0 20px;line-height:1.7;color:#333">
      Halo <strong>${order.nama_pembeli}</strong>,<br><br>
      Pesanan Anda telah berhasil dibuat. Silakan selesaikan pembayaran agar tiket dapat segera diproses.
    </p>

    <!-- Section heading -->
    <div style="font-size:1rem;font-weight:700;color:#1A2845;border-bottom:2px solid #C9913A;padding-bottom:6px;margin-bottom:14px">
      DETAIL PESANAN
    </div>

    <!-- Bullet list -->
    <table style="width:100%;border-collapse:collapse;font-size:.9rem">
      <tr style="border-bottom:1px solid #eee">
        <td style="padding:9px 4px;color:#666;width:44%">Event</td>
        <td style="padding:9px 4px;font-weight:700;color:#1A2845">${eventTitle}</td>
      </tr>
      <tr style="border-bottom:1px solid #eee">
        <td style="padding:9px 4px;color:#666">Paket Tiket</td>
        <td style="padding:9px 4px;color:#333">${escapeHtml(order.nama_produk)}</td>
      </tr>
      <tr style="border-bottom:1px solid #eee">
        <td style="padding:9px 4px;color:#666">Jumlah</td>
        <td style="padding:9px 4px;color:#333">${order.jumlah} tiket</td>
      </tr>
      <tr style="border-bottom:2px solid #C9913A">
        <td style="padding:9px 4px;color:#666;font-weight:700">Total Pembayaran</td>
        <td style="padding:9px 4px;font-weight:700;font-size:1.05rem;color:#B83A1A">${rupiahFormat(order.total_harga)}</td>
      </tr>
    </table>

    <!-- Instruksi pembayaran -->
    <div style="background:#fdf6e3;border-left:4px solid #C9913A;padding:14px 16px;margin:20px 0;border-radius:0 4px 4px 0">
      <div style="font-size:.78rem;font-weight:700;letter-spacing:.06em;color:#9B8055;margin-bottom:6px">INSTRUKSI PEMBAYARAN</div>
      <div style="font-size:.92rem;color:#1A2845;line-height:1.7">${instr}</div>
    </div>

    <p style="font-size:.82rem;color:#888;line-height:1.6;margin:0">
      Setelah melakukan transfer, upload bukti pembayaran melalui halaman konfirmasi di website kami.<br>
      Admin akan memverifikasi dalam <strong>1×24 jam</strong>.
    </p>

    <hr style="border:none;border-top:1px solid #eee;margin:24px 0">
    <p style="font-size:.72rem;color:#aaa;text-align:center;margin:0">
      Festival Stand Up Comedy Tour &nbsp;·&nbsp; Sistem Pemesanan Tiket Konser
    </p>
  </div>
</div>
</body></html>`;
}

async function sendOrderConfirmation(order) {
  try {
    const t    = await getTransporter();
    const html = buildHtml(order);

    const info = await t.sendMail({
      from:    buildFromAddress(),
      to:      order.email,
      subject: `[Pesanan #${order.id.substring(0, 8).toUpperCase()}] Konfirmasi Pemesanan — ${order.nama_produk}`,
      html,
      replyTo: normalizeSmtpValue(process.env.SMTP_USER) || undefined,
    });

    const preview = nodemailer.getTestMessageUrl(info);
    if (preview) {
      console.log(`\n  📧 Email preview → ${preview}\n`);
    } else {
      console.log(`  📧 Email terkirim ke: ${order.email} (${info.messageId})`);
      console.log(`  ↳ accepted=${JSON.stringify(info.accepted || [])} rejected=${JSON.stringify(info.rejected || [])}`);
      console.log(`  ↳ response=${info.response || 'n/a'}`);
    }

    const accepted = Array.isArray(info.accepted) ? info.accepted : [];
    const rejected = Array.isArray(info.rejected) ? info.rejected : [];
    return {
      success: accepted.length > 0 && rejected.length === 0,
      messageId: info.messageId,
      preview,
      accepted,
      rejected,
      response: info.response || null,
    };
  } catch (err) {
    console.error('[EMAIL ERROR]', err.message);
    return { success: false, error: err.message };
  }
}

async function sendETicket(order) {
  try {
    const t = await getTransporter();
    const eventName = escapeHtml(order.nama_event || order.nama_produk || 'Tiket Konser');
    const venue = escapeHtml(order.venue || 'Lokasi belum ditentukan');
    const purchaseDate = escapeHtml(formatPurchaseDate(order.created_at));
    const eventDate = escapeHtml(formatEventDate(order.tanggal));
    const eventTime = escapeHtml(formatEventTime(order.waktu, order.zona_waktu, order.venue));
    const ticketRefs = Array.isArray(order.ticket_files) && order.ticket_files.length
      ? order.ticket_files.map((ticket) => ({ index: ticket.index, ticketId: ticket.ticket_id }))
      : Array.from({ length: Math.max(1, Number(order.jumlah) || 1) }, (_item, idx) => ({
        index: idx + 1,
        ticketId: pdfService.buildTicketId(order, idx + 1),
      }));

    const qrRefs = await Promise.all(ticketRefs.map(async (ticket) => {
      const qrPayload = `${ticket.ticketId}|${order.id.toUpperCase()}`;
      const cid = `ticket-reference-${order.id}-${ticket.index}@festival-ticket`;
      const buffer = await QRCode.toBuffer(qrPayload, {
        width: 240,
        margin: 1,
        errorCorrectionLevel: 'H',
        color: { dark: '#1a1a1a', light: '#ffffff' },
      });

      return {
        ...ticket,
        cid,
        buffer,
      };
    }));

    const ticketIdListHtml = qrRefs.map((ticket) => `
      <div style="font-family:monospace;font-size:.76rem;line-height:1.6;color:#65481E">${escapeHtml(ticket.ticketId)}</div>`).join('');

    const qrRows = [];
    for (let i = 0; i < qrRefs.length; i += 2) {
      qrRows.push(qrRefs.slice(i, i + 2));
    }

    const qrGridHtml = qrRows.map((row) => `
      <tr>
        ${row.map((ticket) => `
          <td style="width:50%;padding:8px;vertical-align:top;text-align:center">
            <div style="background:#fff;border:1px solid #C9913A;border-radius:6px;padding:8px 8px 10px">
              <img src="cid:${ticket.cid}" alt="QR tiket ${ticket.ticketId}" width="120" height="120" style="display:block;margin:0 auto 8px;border:1px solid #C9913A;border-radius:4px;background:#fff;padding:6px">
              <div style="font-size:.68rem;line-height:1.5;color:#7D6030;font-family:monospace;word-break:break-word">${escapeHtml(ticket.ticketId)}</div>
            </div>
          </td>`).join('')}
        ${row.length === 1 ? '<td style="width:50%;padding:8px"></td>' : ''}
      </tr>`).join('');

    const html = `
<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:24px;background:#E8E0CC;font-family:Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;background:#FFF8EC;border:3px solid #A0863A;border-radius:6px;overflow:hidden">
  <div style="background:#1A2845;padding:20px 24px;text-align:center;border-bottom:3px solid #C9913A">
    <div style="font-size:.7rem;letter-spacing:.2em;color:rgba(255,255,255,.58);margin-bottom:4px">NOTIFIKASI PEMBAYARAN</div>
    <div style="font-size:1.2rem;font-weight:700;letter-spacing:.05em;color:#C9913A">${eventName}</div>
    <div style="font-size:.75rem;color:rgba(255,255,255,.68);letter-spacing:.1em;margin-top:4px">PEMBAYARAN DISETUJUI ✓</div>
  </div>
  <div style="padding:24px 28px">
    <p style="color:#3D2B1A;font-size:.95rem;margin:0 0 12px">
      Halo <strong>${order.nama_pembeli}</strong>,<br>
      Pembayaran tiket Anda telah disetujui admin dan pesanan Anda sudah selesai diproses.
    </p>
    <table style="width:100%;border-collapse:collapse;font-size:.87rem;margin:16px 0">
      <tr style="background:#1A2845"><th style="padding:8px 12px;color:#C9913A;text-align:left;font-weight:400">DETAIL PESANAN</th><th style="padding:8px 12px;color:#C9913A;text-align:right;font-weight:400">INFO</th></tr>
      <tr style="background:#fff;border-bottom:1px dashed #A0863A"><td style="padding:7px 12px;color:#9B8055">ID Pesanan</td><td style="padding:7px 12px;text-align:right;font-size:.78rem;font-family:monospace">${order.id}</td></tr>
      <tr style="background:#fdf9f0;border-bottom:1px dashed #A0863A"><td style="padding:7px 12px;color:#9B8055">Event</td><td style="padding:7px 12px;text-align:right;font-weight:700;color:#1A2845">${eventName}</td></tr>
      <tr style="background:#fff;border-bottom:1px dashed #A0863A"><td style="padding:7px 12px;color:#9B8055">Jumlah</td><td style="padding:7px 12px;text-align:right">${order.jumlah} tiket</td></tr>
      <tr style="background:#fdf9f0;border-bottom:1px dashed #A0863A"><td style="padding:7px 12px;color:#9B8055;vertical-align:top">ID Tiket</td><td style="padding:7px 12px;text-align:right">${ticketIdListHtml}</td></tr>
      <tr style="background:#fdf9f0;border-bottom:1px dashed #A0863A"><td style="padding:7px 12px;color:#9B8055">Lokasi Event</td><td style="padding:7px 12px;text-align:right">${venue}</td></tr>
      <tr style="background:#fff;border-bottom:1px dashed #A0863A"><td style="padding:7px 12px;color:#9B8055">Tanggal Event</td><td style="padding:7px 12px;text-align:right">${eventDate}</td></tr>
      <tr style="background:#fdf9f0;border-bottom:1px dashed #A0863A"><td style="padding:7px 12px;color:#9B8055">Jam Event</td><td style="padding:7px 12px;text-align:right">${eventTime}</td></tr>
      <tr style="background:#fff;border-bottom:1px dashed #A0863A"><td style="padding:7px 12px;color:#9B8055">Tanggal Pembelian</td><td style="padding:7px 12px;text-align:right">${purchaseDate}</td></tr>
      <tr style="background:#fdf9f0;border-bottom:2px solid #C9913A"><td style="padding:7px 12px;font-weight:700;color:#9B8055">TOTAL BAYAR</td><td style="padding:7px 12px;text-align:right;font-weight:700;font-size:1.05rem;color:#B83A1A">${rupiahFormat(order.total_harga)}</td></tr>
    </table>
    <div style="background:#e8f5e9;border:2px solid #2d6e3a;border-radius:4px;padding:14px 16px;margin:16px 0;color:#1a3a1a;font-size:.9rem">
      ✅ <strong>Status: PEMBAYARAN DIKONFIRMASI</strong><br>
      Notifikasi ini menandakan pesanan selesai dan valid.
    </div>
    <div style="text-align:center;background:#fffdf8;border:1px dashed #C9913A;border-radius:6px;padding:14px 16px;margin:16px 0">
      <div style="font-size:.78rem;font-weight:700;letter-spacing:.08em;color:#7D6030;margin-bottom:10px">QR TIKET RESMI</div>
      <table role="presentation" style="width:100%;border-collapse:collapse;margin:0 auto">
        <tbody>
          ${qrGridHtml}
        </tbody>
      </table>
      <div style="font-size:.74rem;color:#7D6030;line-height:1.6;margin-top:10px">QR di email ini sama dengan QR pada tiket resmi di akun Anda. Untuk penggunaan masuk venue, tetap gunakan file tiket resmi dari akun user.</div>
    </div>
    <p style="font-size:.82rem;color:#65481E;line-height:1.7;margin:12px 0 0">
      Tiket dan struk resmi tidak dikirim sebagai lampiran email. Silakan masuk ke akun Anda untuk mengunduh tiket atau struk dalam format PDF maupun image kapan saja.
    </p>
    <p style="font-size:.72rem;color:#9B8055;text-align:center;margin:0">Festival Stand Up Comedy Tour · Sistem Pemesanan Tiket Konser</p>
  </div>
</div>
</body></html>`;

    const text = [
      `Halo ${order.nama_pembeli},`,
      '',
      'Pembayaran tiket Anda telah disetujui admin dan pesanan Anda sudah selesai diproses.',
      '',
      `Event            : ${order.nama_produk}`,
      `ID Pesanan       : ${order.id}`,
      `Jumlah Tiket     : ${order.jumlah}`,
      `ID Tiket         : ${ticketRefs.map((ticket) => ticket.ticketId).join(', ')}`,
      `Lokasi Event     : ${order.venue || 'Lokasi belum ditentukan'}`,
      `Tanggal Event    : ${formatEventDate(order.tanggal)}`,
      `Jam Event        : ${formatEventTime(order.waktu, order.zona_waktu, order.venue)}`,
      `Tanggal Pembelian: ${formatPurchaseDate(order.created_at)}`,
      `Total Bayar      : ${rupiahFormat(order.total_harga)}`,
      '',
      'Tiket dan struk resmi tidak dikirim sebagai lampiran email.',
      'Silakan masuk ke akun Anda untuk mengunduh tiket atau struk dalam format PDF maupun image kapan saja.',
    ].join('\n');

    const info = await t.sendMail({
      from:    buildFromAddress(),
      to:      order.email,
      subject: `Konfirmasi Pembayaran Disetujui - ${order.nama_produk} [#${order.id.substring(0, 8).toUpperCase()}]`,
      html,
      text,
      replyTo: normalizeSmtpValue(process.env.SMTP_USER) || undefined,
      envelope: {
        from: normalizeSmtpValue(process.env.SMTP_USER),
        to: order.email,
      },
      attachments: qrRefs.map((ticket) => ({
        filename: `${ticket.ticketId}.png`,
        content: ticket.buffer,
        contentType: 'image/png',
        cid: ticket.cid,
        contentDisposition: 'inline',
      })),
      headers: {
        'X-Auto-Response-Suppress': 'OOF, AutoReply',
      },
    });

    const preview = nodemailer.getTestMessageUrl(info);
    if (preview) console.log(`\n  📬 Notifikasi pembayaran preview → ${preview}\n`);
    else {
      console.log(`  📬 Notifikasi pembayaran terkirim ke: ${order.email}`);
      console.log(`  ↳ accepted=${JSON.stringify(info.accepted || [])} rejected=${JSON.stringify(info.rejected || [])}`);
      console.log(`  ↳ response=${info.response || 'n/a'}`);
    }

    const accepted = Array.isArray(info.accepted) ? info.accepted : [];
    const rejected = Array.isArray(info.rejected) ? info.rejected : [];
    return {
      success: accepted.length > 0 && rejected.length === 0,
      accepted,
      rejected,
      response: info.response || null,
      messageId: info.messageId || null,
      preview,
    };
  } catch (err) {
    console.error('[EMAIL PAYMENT NOTICE ERROR]', err.message);
    return { success: false, error: err.message };
  }
}

module.exports = { sendOrderConfirmation, sendETicket };
