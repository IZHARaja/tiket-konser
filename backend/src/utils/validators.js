'use strict';

/**
 * Validates product creation/update payload.
 * Rules: nama_event, nama_produk, kategori, tanggal, waktu, venue required; harga > 0; stok integer >= 0.
 */
const validateProduct = (data) => {
  const errors = [];
  const validStatus = ['DRAFT', 'PUBLISHED'];
  const validTimezones = ['WIB', 'WITA', 'WIT'];

  if (!data.nama_event || String(data.nama_event).trim() === '') {
    errors.push('nama_event wajib diisi');
  }
  if (!data.nama_produk || String(data.nama_produk).trim() === '') {
    errors.push('nama_produk wajib diisi');
  }
  if (!data.kategori || String(data.kategori).trim() === '') {
    errors.push('kategori wajib diisi');
  }
  if (!data.tanggal || String(data.tanggal).trim() === '') {
    errors.push('tanggal wajib diisi');
  }
  if (!data.waktu || String(data.waktu).trim() === '') {
    errors.push('waktu wajib diisi');
  }
  if (data.zona_waktu && !validTimezones.includes(String(data.zona_waktu).trim().toUpperCase())) {
    errors.push(`zona_waktu tidak valid. Pilihan: ${validTimezones.join(', ')}`);
  }
  if (!data.venue || String(data.venue).trim() === '') {
    errors.push('venue wajib diisi');
  }
  if (!data.status || String(data.status).trim() === '') {
    errors.push('status wajib diisi');
  } else if (!validStatus.includes(String(data.status).trim().toUpperCase())) {
    errors.push(`status tidak valid. Pilihan: ${validStatus.join(', ')}`);
  }
  if (!data.sales_start_at || String(data.sales_start_at).trim() === '') {
    errors.push('sales_start_at wajib diisi');
  }
  if (!data.sales_end_at || String(data.sales_end_at).trim() === '') {
    errors.push('sales_end_at wajib diisi');
  }
  if (data.sales_start_at && data.sales_end_at) {
    const start = new Date(String(data.sales_start_at));
    const end = new Date(String(data.sales_end_at));
    if (Number.isNaN(start.getTime())) errors.push('sales_start_at tidak valid');
    if (Number.isNaN(end.getTime())) errors.push('sales_end_at tidak valid');
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end <= start) {
      errors.push('sales_end_at harus lebih besar dari sales_start_at');
    }
  }

  if (data.harga === undefined || data.harga === null) {
    errors.push('harga wajib diisi');
  } else if (typeof data.harga !== 'number' || Number.isNaN(data.harga)) {
    errors.push('harga harus berupa angka');
  } else if (data.harga <= 0) {
    errors.push('harga harus lebih dari 0');
  }

  if (data.stok === undefined || data.stok === null) {
    errors.push('stok wajib diisi');
  } else if (typeof data.stok !== 'number' || Number.isNaN(data.stok)) {
    errors.push('stok harus berupa angka');
  } else if (data.stok < 0) {
    errors.push('stok tidak boleh negatif');
  } else if (!Number.isInteger(data.stok)) {
    errors.push('stok harus berupa bilangan bulat');
  }

  return { valid: errors.length === 0, errors };
};

/**
 * Validates order checkout payload.
 * Rules: buyer info required; jumlah integer 1–10.
 */
const validateOrderCheckout = (data) => {
  const errors = [];

  if (!data.product_id) errors.push('product_id wajib diisi');

  if (!data.nama_pembeli || String(data.nama_pembeli).trim() === '') {
    errors.push('nama_pembeli wajib diisi');
  }
  if (!data.telepon || String(data.telepon).trim() === '') {
    errors.push('telepon wajib diisi');
  }

  if (!data.email || String(data.email).trim() === '') {
    errors.push('email wajib diisi');
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.email))) {
    errors.push('format email tidak valid');
  }

  const jumlah = data.jumlah;
  if (jumlah === undefined || jumlah === null) {
    errors.push('jumlah wajib diisi');
  } else if (typeof jumlah !== 'number' || Number.isNaN(jumlah)) {
    errors.push('jumlah harus berupa angka bulat');
  } else if (!Number.isInteger(jumlah)) {
    errors.push('jumlah tidak boleh berupa pecahan');
  } else if (jumlah <= 0) {
    errors.push('jumlah minimal adalah 1 tiket');
  } else if (jumlah > 10) {
    errors.push('jumlah maksimal adalah 10 tiket per transaksi');
  }

  return { valid: errors.length === 0, errors };
};

module.exports = { validateProduct, validateOrderCheckout };
