# language: id
Feature: Fitur Keranjang Belanja
  Sebagai pengguna yang sudah login,
  Saya ingin dapat mengelola keranjang belanja,
  Supaya saya dapat memilih tiket yang ingin dibeli.

  Background:
    Given pengguna sudah login sebagai "user@festival.com" dengan password "password123"

  Scenario: Menambah tiket ke keranjang
    Given pengguna berada di halaman produk
    When pengguna menekan tombol tambah keranjang pada tiket "prod-003"
    Then badge keranjang menunjukkan jumlah yang bertambah
    And tiket tersebut tersedia di halaman keranjang

  Scenario: Mengubah jumlah tiket di keranjang
    Given pengguna telah menambahkan tiket "prod-003" ke keranjang
    And pengguna berada di halaman keranjang
    When pengguna mengubah jumlah tiket "prod-003" menjadi 3
    Then jumlah tiket di baris tersebut adalah 3
    And total harga keranjang diperbarui

  Scenario: Menghapus tiket dari keranjang
    Given pengguna telah menambahkan tiket "prod-003" ke keranjang
    And pengguna berada di halaman keranjang
    When pengguna menekan tombol hapus pada tiket "prod-003"
    Then tiket tersebut tidak lagi ada di keranjang
    And pesan keranjang kosong ditampilkan

  Scenario: Tidak bisa checkout jika keranjang kosong
    Given pengguna berada di halaman keranjang
    When pengguna menekan tombol lanjut checkout
    Then pesan keranjang kosong ditampilkan

  Scenario: Jumlah tiket tidak boleh melebihi 10
    Given pengguna telah menambahkan tiket "prod-003" ke keranjang
    And pengguna berada di halaman keranjang
    When pengguna mencoba mengubah jumlah tiket "prod-003" menjadi 11
    Then jumlah tiket tidak boleh melebihi 10
