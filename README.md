# WA Sender + Bot AI — Belajar Fonnte API

Dua hal dalam satu project belajar:

1. **WA Sender** — form web untuk kirim pesan WA manual.
2. **Bot AI** — balas pesan WA masuk otomatis memakai Z.ai (GLM).

```
public/                    ← file statis yang di-host (index.html, app.js, style.css)
functions/
├── send-message.js        ← proxy kirim pesan (untuk form manual)
└── webhook.js             ← BOT: terima pesan masuk → tanya AI → balas
netlify.toml               ← konfigurasi Netlify
.env                       ← semua key/token (LOKAL saja, tidak di-deploy)
test-send.mjs              ← skrip test mandiri
```

## Cara kerja

**Form manual** → `app.js` POST ke `/.netlify/functions/send-message` → function
kirim ke Fonnte → tampilkan status.

**Bot AI** → Fonnte POST pesan masuk ke `/.netlify/functions/webhook` → function
ambil `sender`+`message` → tanya Z.ai (GLM) → kirim balasan via Fonnte `/send`.

Kenapa lewat function, bukan langsung dari HTML? Agar **token tidak bocor** ke
browser dan terhindar dari **masalah CORS** Fonnte.

---

## Bagian 1 — Form kirim manual (sudah jalan)

```bash
netlify dev      # buka http://localhost:8888
```

## Bagian 2 — Bot AI balas otomatis

### Langkah A. Dapatkan API key Z.ai

1. Daftar / login di **https://z.ai**
2. Buka **https://z.ai/manage-apikey/apikey-list** → **Add API Key** → salin.
3. Tempel ke `.env`:
   ```
   ZAI_API_KEY=api-key-yang-tadi-disalin
   ZAI_MODEL=glm-4.5     # hemat: glm-4.5-air, cerdas: glm-4.6
   ```
4. **Jalankan ulang `netlify dev`** (env hanya dibaca saat startup).

### Langkah B. Buat URL publik dengan cloudflared (untuk dev lokal)

Fonnte tidak bisa memanggil `localhost`. Kita "keluarkan" server lokal ke URL
publik sementara memakai tunnel gratis cloudflared.

1. Install cloudflared (sekali saja):
   ```bash
   winget install --id Cloudflare.cloudflared
   ```
   (atau unduh dari https://github.com/cloudflare/cloudflared/releases)
2. Pastikan `netlify dev` sudah jalan di `http://localhost:8888`.
3. Jalankan tunnel di terminal lain:
   ```bash
   cloudflared tunnel --url http://localhost:8888
   ```
4. cloudflared mencetak URL seperti `https://xxxx.trycloudflare.com` — **catat**.
   (URL ini berubah setiap kali cloudflared dijalankan ulang.)

### Langkah C. Pasang webhook di dashboard Fonnte

1. Login ke **https://dashboard.fonnte.com**
2. **Device** → pilih device → **edit**.
3. Aktifkan **Webhook** dan isi URL:
   ```
   https://xxxx.trycloudflare.com/.netlify/functions/webhook
   ```
   (tambahkan `?token=RAHASIA` di akhir jika kamu mengisi `WEBHOOK_TOKEN` di `.env`)
4. **PENTING:** matikan fitur **autoreply** bawaan Fonnte (autoreply tidak jalan
   bersamaan dengan webhook).
5. Simpan. Pastikan device **connected**.

### Langkah D. Tes!

Kirim WA dari HP lain (atau nomor beda) ke nomor device Fonnte kamu. Bot akan
membalas dengan jawaban AI. Log prosesnya terlihat di terminal `netlify dev`
(baris `📩 Webhook masuk: ...` dan `✅ Balasan terkirim ...`).

> **Tes tanpa HP:** kirim POST manual ke webhook untuk simulasi:
> ```bash
> curl -X POST "http://localhost:8888/.netlify/functions/webhook" \
>   -H "Content-Type: application/json" \
>   -d "{\"sender\":\"62812XXXXXXXX\",\"message\":\"halo, siapa kamu?\"}"
> ```
> (Ini benar-benar mengirim WA ke `sender` — pakai nomor sendiri agar aman.)

---

## Variabel environment (di `.env`)

| Variabel | Wajib | Keterangan |
|---|---|---|
| `FONNTE_TOKEN` | ya | token Fonnte |
| `ZAI_API_KEY` | ya (bot) | API key Z.ai |
| `ZAI_MODEL` | – | default `glm-4.5` |
| `WEBHOOK_TOKEN` | – | rahasia di `?token=` agar endpoint aman |
| `FONNTE_DEVICE` | – | nomor device; pesan dari nomor ini diabaikan |
| `REPLY_IN_GROUPS` | – | `true` untuk balas pesan grup (default DM saja) |
| `BOT_THINKING` | – | `true` aktifkan reasoning (default: mati = cepat & hemat) |
| `BOT_SYSTEM_PROMPT` | – | ganti persona/karakter bot |

## Deploy ke Netlify (production)

1. Push ke GitHub (`.env` tidak ikut — sudah di `.gitignore`).
2. Netlify: **Add new site → Import from Git**.
3. Tambahkan **environment variables** di Site settings: `FONNTE_TOKEN`,
   `ZAI_API_KEY`, `ZAI_MODEL`, dst (sama persis isi `.env`).
4. Deploy. Webhook URL produksi:
   `https://NAMASITE.netlify.app/.netlify/functions/webhook`
   Set ini di dashboard Fonnte (ganti URL cloudflared). Tidak perlu tunnel lagi.

## Catatan & batasan (untuk belajar)

- Bot ini **stateless / single-turn**: tiap pesan dibalas tanpa ingat obrolan
  sebelumnya. (Bisa dikembangkan: simpan riwayat per-nomor memakai Netlify Blobs.)
- Pesan **gambar/file/lokasi** dibalas catatan karena bot hanya baca teks.
- Default hanya membalas **chat personal**, bukan grup (`REPLY_IN_GROUPS=false`).

## ⚠️ Keamanan

- Token/key = seperti password. Jangan di-commit ke git atau ditulis di frontend.
- Token Fonnte pernah dibagikan — **buat token baru** di dashboard setelah belajar.
- Pakai `WEBHOOK_TOKEN` agar URL webhook tidak bisa dipicu sembarang orang.
