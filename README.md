# Rihlah Iman — Pakej Vercel (100% Percuma & Tanpa Lencana)

## Cara Terbitkan Tanpa Lencana "Powered by Netlify"
1. Muat naik semua fail dalam pakej ini ke repositori GitHub anda (gantikan fail lama atau cipta repositori baharu). Pastikan `index.html`, `vercel.json`, dan folder `api/gemini.js` berada di peringkat utama (*root*).
2. Log masuk ke **Vercel** (`https://vercel.com`) menggunakan akaun GitHub anda → tekan **Add New... → Project** → pilih repositori **Rihlah-Iman** → tekan **Import**.
3. Di bahagian **Environment Variables**, tambah:
   - **Key:** `GEMINI_API_KEY`
   - **Value:** *(tampal Kunci API Gemini `AQ.` baharu anda dari Google AI Studio)*
4. Tekan **Deploy**.

Siap! Laman `https://...vercel.app` anda tidak akan memaparkan sebarang lencana di penjuru bawah, menyokong **Install** sebagai aplikasi skrin penuh (PWA), dan terus menjana **Tadabbur AI** serta **Doa AI** untuk semua pengguna.
