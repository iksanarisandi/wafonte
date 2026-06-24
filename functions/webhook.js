// =============================================================================
// Webhook Function — BOT WA yang balas pesan otomatis pakai AI (Z.ai GLM).
// =============================================================================
// Cara kerja:
//   1. Fonnte meng-POST pesan masuk ke URL ini (URL di-set di dashboard Fonnte).
//   2. Kita ambil `sender` + `message`, lalu minta balasan ke Z.ai (model GLM).
//   3. Balasan AI dikirim kembali ke pengirim lewat API /send Fonnte.
//
// Endpoint:  POST  /.netlify/functions/webhook?token=RAHASIA
//
// Environment yang dipakai:
//   FONNTE_TOKEN      — token Fonnte (wajib, sudah ada)
//   ZAI_API_KEY       — API key Z.ai (WAJIB — isi sendiri)
//   ZAI_MODEL         — model, default "glm-4.5"
//   WEBHOOK_TOKEN     — (opsional) rahasia di query ?token= untuk mencegah
//                       orang asing memicu endpoint
//   FONNTE_DEVICE     — (opsional) nomor device kamu; pesan dari nomor ini
//                       diabaikan supaya bot tidak membalas pesan sendiri
//   REPLY_IN_GROUPS   — (opsional) "true" agar juga membalas pesan grup.
//                       Default: false (hanya chat personal / DM)
//   BOT_SYSTEM_PROMPT — (opsional) ganti persona/karakter bot
// =============================================================================

const FONNTE_SEND = "https://api.fonnte.com/send";
const ZAI_CHAT = "https://api.z.ai/api/paas/v4/chat/completions";

// Persona default: asisten serba bisa (bisa diganti via BOT_SYSTEM_PROMPT).
const SYSTEM_PROMPT =
  process.env.BOT_SYSTEM_PROMPT ||
  "Kamu adalah asisten AI yang ramah dan membantu. " +
    "Balas dalam Bahasa Indonesia, singkat, jelas, dan sopan — seperti membalas chat WhatsApp biasa. " +
    "JANGAN gunakan format markdown (tidak ada **, #, atau daftar bertanda) karena pesan dikirim lewat WhatsApp. " +
    "Cukup teks polos, gunakan baris baru bila perlu.";

exports.handler = async (event) => {
  // --- 0. Hanya izinkan POST ---
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Method tidak diizinkan. Gunakan POST." });
  }

  // --- 1. (Opsional) cek token rahasia di query ?token= ---
  const expectedToken = process.env.WEBHOOK_TOKEN;
  if (expectedToken) {
    const t = event.queryStringParameters && event.queryStringParameters.token;
    if (t !== expectedToken) {
      return json(401, { error: "Token webhook tidak valid." });
    }
  }

  // --- 2. Cek env wajib ---
  const fonnteToken = process.env.FONNTE_TOKEN;
  const zaiKey = process.env.ZAI_API_KEY;
  if (!fonnteToken || !zaiKey) {
    console.error("❌ FONNTE_TOKEN atau ZAI_API_KEY belum diset.");
    return json(500, { error: "Konfigurasi belum lengkap (FONNTE_TOKEN / ZAI_API_KEY)." });
  }
  const model = process.env.ZAI_MODEL || "glm-4.5";

  // --- 3. Parse payload dari Fonnte ---
  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { error: "Body bukan JSON valid." });
  }
  console.log("📩 Webhook masuk:", JSON.stringify(body));

  const sender = (body.sender || "").toString();
  const message = (body.message || "").toString().trim();
  const name = (body.name || "").toString();
  const isGroup = Boolean(body.member); // ada field "member" => pesan dari grup

  // --- 4. Kondisi untuk TIDAK membalas ---
  if (!sender) return json(200, { ok: true, skipped: "no-sender" });

  // Abaikan pesan dari device sendiri (mis. pesan keluar) bila FONNTE_DEVICE diset.
  if (process.env.FONNTE_DEVICE && sender === process.env.FONNTE_DEVICE) {
    return json(200, { ok: true, skipped: "own-device" });
  }
  // Default: lewati pesan grup supaya tidak spam. Aktifkan via REPLY_IN_GROUPS=true.
  if (isGroup && process.env.REPLY_IN_GROUPS !== "true") {
    return json(200, { ok: true, skipped: "group" });
  }

  // --- 5. Tentukan isi balasan ---
  let reply;
  if (!message) {
    // Pesan tanpa teks (gambar/file/lokasi/sticker) — kasih catatan ramah.
    reply = "Maaf, untuk saat ini aku hanya bisa membalas pesan teks 😊";
  } else {
    try {
      reply = await askAI(zaiKey, model, message);
    } catch (err) {
      console.error("⚠️ AI error:", err.message);
      reply = "Maaf, ada gangguan sebentar saat memproses pesanmu. Coba lagi ya 🙏";
    }
  }

  // --- 6. Kirim balasan via Fonnte ---
  try {
    const sent = await sendFonnte(fonnteToken, { target: sender, message: reply });
    console.log(`✅ Balasan terkirim ke ${sender}: ${reply.slice(0, 60)}...`);
    return json(200, { ok: true, replied: true, reply, fonnte: sent });
  } catch (err) {
    console.error("⚠️ Kirim Fonnte gagal:", err.message);
    return json(502, { ok: false, error: "Gagal kirim balasan: " + err.message });
  }
};

// ----------------------------------------------------------------------------
// Tanya ke Z.ai (GLM). Format OpenAI-compatible.
// ----------------------------------------------------------------------------
async function askAI(apiKey, model, userMessage) {
  const res = await fetch(ZAI_CHAT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMessage },
      ],
      // GLM-4.5/4.6 adalah model "reasoning". Tanpa ini, output sering masuk ke
      // reasoning_content dan content (teks balasan) bisa kosong/terpotong.
      // Default: thinking DIMATIKAN supaya balasan WA cepat & andal.
      // Set BOT_THINKING=true di .env untuk jawaban lebih mendalam (lebih lambat & boros token).
      thinking: { type: process.env.BOT_THINKING === "true" ? "enabled" : "disabled" },
      temperature: 0.7,
      max_tokens: 1024,
    }),
    signal: AbortSignal.timeout(9000), // jangan hang lebih dari 9 detik
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Z.ai HTTP ${res.status}: ${txt.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  const clean = (text || "").trim();
  if (!clean) throw new Error("Z.ai tidak mengembalikan teks.");
  return clean;
}

// ----------------------------------------------------------------------------
// Kirim pesan balasan ke Fonnte (API /send).
// ----------------------------------------------------------------------------
async function sendFonnte(token, payload) {
  const form = new URLSearchParams();
  form.append("target", payload.target);
  form.append("message", payload.message);

  const res = await fetch(FONNTE_SEND, {
    method: "POST",
    headers: {
      Authorization: token, // Fonnte: token TANPA "Bearer"
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
    signal: AbortSignal.timeout(9000),
  });

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

// ----------------------------------------------------------------------------
function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}
