# language: id
Feature: Fitur Login Pengguna
  Sebagai pengunjung situs Festival Stand Up Comedy Tour,
  Saya ingin dapat masuk ke sistem dengan akun saya,
  Supaya saya dapat mengakses halaman pemesanan tiket.

  Background:
    Given pengguna berada di halaman login

  # ── Skenario Positif ──────────────────────────────────────────────────────

  Scenario: Login berhasil dengan kredensial valid
    When pengguna memasukkan email "user@festival.com"
    And pengguna memasukkan password "password123"
    And pengguna menekan tombol login
    Then pengguna diarahkan ke halaman produk
    And informasi pengguna ditampilkan di navigasi

  Scenario: Login berhasil sebagai admin
    When pengguna memasukkan email "105841109023@student.unismuh.ac.id"
    And pengguna memasukkan password "admin123"
    And pengguna menekan tombol login
    Then pengguna diarahkan ke halaman produk

  # ── Skenario Negatif ──────────────────────────────────────────────────────

  Scenario: Login gagal dengan password salah
    When pengguna memasukkan email "user@festival.com"
    And pengguna memasukkan password "password_salah"
    And pengguna menekan tombol login
    Then pesan error login ditampilkan
    And pengguna tetap berada di halaman login

  Scenario: Login gagal dengan email tidak terdaftar
    When pengguna memasukkan email "tidakterdaftar@email.com"
    And pengguna memasukkan password "password123"
    And pengguna menekan tombol login
    Then pesan error login ditampilkan
    And pengguna tetap berada di halaman login

  Scenario: Login gagal dengan email kosong
    When pengguna memasukkan email ""
    And pengguna memasukkan password "password123"
    And pengguna menekan tombol login
    Then pesan error login ditampilkan
    And pengguna tetap berada di halaman login

  Scenario: Login gagal dengan password kosong
    When pengguna memasukkan email "user@festival.com"
    And pengguna memasukkan password ""
    And pengguna menekan tombol login
    Then pesan error login ditampilkan
    And pengguna tetap berada di halaman login

  Scenario: Login gagal dengan format email tidak valid
    When pengguna memasukkan email "bukanemail"
    And pengguna memasukkan password "password123"
    And pengguna menekan tombol login
    Then pesan error "format email" ditampilkan
    And pengguna tetap berada di halaman login

  # ── Logout ────────────────────────────────────────────────────────────────

  Scenario: Logout berhasil dan kembali ke halaman login
    Given pengguna sudah login sebagai "user@festival.com" dengan password "password123"
    When pengguna menekan tombol logout
    Then pengguna diarahkan kembali ke halaman login
