# language: id
Feature: Fitur Checkout Pemesanan Tiket
  Sebagai pengguna yang sudah login,
  Saya ingin dapat melakukan checkout tiket,
  Supaya pesanan saya dapat diproses oleh sistem.

  Background:
    Given pengguna sudah login sebagai "user@festival.com" dengan password "password123"
    And pengguna telah menambahkan tiket "prod-003" ke keranjang

  # ── Skenario Positif ──────────────────────────────────────────────────────

  Scenario: Checkout berhasil dengan semua data lengkap
    Given pengguna berada di halaman checkout
    When pengguna mengisi nama "Budi Santoso"
    And pengguna mengisi telepon "081234567890"
    And pengguna mengisi email checkout "budi@email.com"
    And pengguna menekan tombol konfirmasi pesanan
    Then pengguna diarahkan ke halaman sukses pesanan
    And ID pesanan ditampilkan di halaman sukses

  # ── Validasi Data Pembeli ─────────────────────────────────────────────────

  Scenario: Checkout gagal dengan nama kosong
    Given pengguna berada di halaman checkout
    When pengguna mengisi nama ""
    And pengguna mengisi telepon "081234567890"
    And pengguna mengisi email checkout "budi@email.com"
    And pengguna menekan tombol konfirmasi pesanan
    Then pesan error checkout "nama" ditampilkan
    And pengguna tetap berada di halaman checkout

  Scenario: Checkout gagal dengan format email tidak valid
    Given pengguna berada di halaman checkout
    When pengguna mengisi nama "Budi Santoso"
    And pengguna mengisi telepon "081234567890"
    And pengguna mengisi email checkout "bukan-email"
    And pengguna menekan tombol konfirmasi pesanan
    Then pesan error checkout "email" ditampilkan
    And pengguna tetap berada di halaman checkout

  Scenario: Checkout gagal dengan telepon kosong
    Given pengguna berada di halaman checkout
    When pengguna mengisi nama "Budi Santoso"
    And pengguna mengisi telepon ""
    And pengguna mengisi email checkout "budi@email.com"
    And pengguna menekan tombol konfirmasi pesanan
    Then pesan error checkout "telepon" ditampilkan

  # ── Batas Pembelian (Boundary Value Analysis) ─────────────────────────────

  Scenario: Checkout berhasil dengan jumlah minimum 1 tiket
    Given pengguna mengatur jumlah tiket "prod-003" menjadi 1 di keranjang
    And pengguna berada di halaman checkout
    When pengguna mengisi nama "Budi Santoso"
    And pengguna mengisi telepon "081234567890"
    And pengguna mengisi email checkout "budi@email.com"
    And pengguna menekan tombol konfirmasi pesanan
    Then pengguna diarahkan ke halaman sukses pesanan

  Scenario: Checkout berhasil dengan jumlah maksimum 10 tiket
    Given pengguna mengatur jumlah tiket "prod-003" menjadi 10 di keranjang
    And pengguna berada di halaman checkout
    When pengguna mengisi nama "Budi Santoso"
    And pengguna mengisi telepon "081234567890"
    And pengguna mengisi email checkout "budi@email.com"
    And pengguna menekan tombol konfirmasi pesanan
    Then pengguna diarahkan ke halaman sukses pesanan
