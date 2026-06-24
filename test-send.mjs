// =============================================================================
// Skrip test MANDIRI — verifikasi token & API Fonnte TANPA web/function.
// Bergus untuk mengecek apakah token valid sebelum menyentuh web.
//
// Cara pakai:
//   node test-send.mjs 6281234567890 "Halo dari test script"
//
// Token dibaca dari file .env (FONNTE_TOKEN).
// =============================================================================

import { readFileSync, existsSync } from "node:fs";

// --- muat .env sederhana (tanpa dependency) ---
if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

const token = process.env.FONNTE_TOKEN;
const target = process.argv[2];
const message = process.argv[3] || "Pesan tes dari script — belajar Fonnte API 🚀";

if (!token) {
  console.error("❌ FONNTE_TOKEN tidak ditemukan. Buat file .env dulu (lihat .env.example).");
  process.exit(1);
}
if (!target) {
  console.error("❌ Kasih nomor tujuan:  node test-send.mjs 6281234567890 \"halo\"");
  process.exit(1);
}

const form = new URLSearchParams({ target, message, countryCode: "62" });

console.log(`→ Mengirim ke ${target} ...`);
const res = await fetch("https://api.fonnte.com/send", {
  method: "POST",
  headers: {
    Authorization: token,
    "Content-Type": "application/x-www-form-urlencoded",
  },
  body: form.toString(),
});

const data = await res.json();
console.log(JSON.stringify(data, null, 2));
console.log(data.status === true || data.Status === true ? "\n✅ Sukses!" : "\n❌ Gagal.");
