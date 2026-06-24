// =============================================================================
// Serverless Function (Netlify Function) — PROXY ke API Fonnte.
// =============================================================================
// Kenapa perlu proxy? Karena:
//   1. Token WA TIDAK boleh diekspos ke browser. Di sini token dibaca dari
//      environment variable, jadi user tidak pernah melihatnya.
//   2. Fonnte (seperti API messaging pada umumnya) tidak mengizinkan CORS dari
//      browser, jadi panggilan langsung dari HTML akan gagal.
//
// Endpoint: POST  /.netlify/functions/send-message
// Body (JSON): { "target": "0812xxx", "message": "halo", "countryCode": "62" }
//
// Dokumentasi Fonnte: https://docs.fonnte.com/api-send-message/
// =============================================================================

const FONNTE_ENDPOINT = "https://api.fonnte.com/send";

exports.handler = async (event) => {
  // 1. Hanya izinkan POST.
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Method tidak diizinkan. Gunakan POST." });
  }

  // 2. Pastikan token sudah diset di environment Netlify.
  const token = process.env.FONNTE_TOKEN;
  if (!token) {
    return json(500, { error: "FONNTE_TOKEN belum diset di environment." });
  }

  // 3. Parse body JSON dari frontend.
  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { error: "Body bukan JSON valid." });
  }

  const target = (payload.target || "").toString().trim();
  const message = (payload.message || "").toString();
  const countryCode = (payload.countryCode || "62").toString();

  if (!target) {
    return json(400, { error: "Nomor tujuan (target) wajib diisi." });
  }

  // 4. Bangun body FORM (application/x-www-form-urlencoded) sesuai format Fonnte.
  const form = new URLSearchParams();
  form.append("target", target);
  form.append("message", message);
  form.append("countryCode", countryCode);

  // 5. Kirim ke Fonnte.
  try {
    const res = await fetch(FONNTE_ENDPOINT, {
      method: "POST",
      headers: {
        // Fonnte: token langsung, TANPA prefix "Bearer".
        Authorization: token,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return json(502, { error: "Respon Fonnte bukan JSON.", raw: text });
    }

    // Fonnte: status:true = sukses, status:false = gagal (lengkap dengan reason).
    // Catatan: ada beberapa respon yang pakai "Status" kapital, jadi cek dua-duanya.
    const ok = data.status === true || data.Status === true;

    if (!ok) {
      return json(422, {
        ok: false,
        reason: data.reason || data.detail || "Gagal mengirim (alasan tidak diketahui).",
        raw: data,
      });
    }

    // Sukses — kembalikan info penting ke frontend.
    return json(200, {
      ok: true,
      detail: data.detail,
      id: data.id,
      target: data.target,
      process: data.process,
    });
  } catch (err) {
    return json(502, { error: "Tidak bisa menghubungi Fonnte: " + err.message });
  }
};

// Helper: bungkus response jadi format Netlify Function.
function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}
