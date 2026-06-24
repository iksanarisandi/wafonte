// =============================================================================
// Frontend logic — vanilla JavaScript.
// =============================================================================
// Kita TIDAK memanggil Fonnte langsung dari sini. Kita POST ke serverless
// function kita sendiri, yang kemudian meneruskan ke Fonnte (token aman di
// server). Ini menghindari masalah CORS + kebocoran token.
// =============================================================================

const FUNCTION_URL = "/.netlify/functions/send-message";

const form = document.getElementById("send-form");
const result = document.getElementById("result");
const submitBtn = document.getElementById("submit");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  setLoading(true);
  showResult("⏳ Mengirim pesan...", "loading");

  const body = {
    target: document.getElementById("target").value,
    message: document.getElementById("message").value,
    countryCode: document.getElementById("countryCode").value || "62",
  };

  try {
    const res = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await res.json();

    if (res.ok && data.ok) {
      const targets = (data.target || []).join(", ") || "-";
      const ids = (data.id || []).join(", ") || "-";
      showResult(
        `✅ ${data.detail || "Berhasil dikirim!"}\nTarget: ${targets}\nID: ${ids}`,
        "success"
      );
    } else {
      showResult(`❌ ${data.reason || data.error || "Gagal mengirim."}`, "error");
    }
  } catch (err) {
    showResult("❌ Error koneksi ke server: " + err.message, "error");
  } finally {
    setLoading(false);
  }
});

function setLoading(loading) {
  submitBtn.disabled = loading;
  submitBtn.textContent = loading ? "Mengirim..." : "Kirim Pesan";
}

function showResult(text, type) {
  result.hidden = false;
  result.textContent = text;
  result.className = "result " + type;
}
