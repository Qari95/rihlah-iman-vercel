// Vercel Serverless Function: Peringatan Waktu Solat & Ayat Harian Automatik ke Telegram
// Tetapkan Environment Variables di Vercel:
//   TELEGRAM_BOT_TOKEN  (dari @BotFather)
//   TELEGRAM_CHAT_ID    (ID pengguna / saluran / kumpulan Telegram)
//   JAKIM_ZONE_CODE     (pilihan, lalai: WLY01)
//   CRON_SECRET         (pilihan, untuk keselamatan panggilan manual/cron-job.org)

const DAILY_HADITHS = [
  { bm: 'Amalan yang paling dicintai Allah ialah amalan yang berterusan walaupun sedikit.', src: 'HR Bukhari & Muslim' },
  { bm: 'Sesungguhnya setiap amalan bergantung pada niat.', src: 'HR Bukhari & Muslim' },
  { bm: 'Sebaik-baik kalian ialah yang mempelajari Al-Quran dan mengajarkannya.', src: 'HR Bukhari' },
  { bm: 'Senyumanmu di hadapan saudaramu adalah sedekah.', src: 'HR Tirmizi' },
  { bm: 'Allah sentiasa menolong seorang hamba selama hamba itu menolong saudaranya.', src: 'HR Muslim' },
  { bm: 'Sesiapa yang beriman kepada Allah dan Hari Akhirat, hendaklah berkata baik atau diam.', src: 'HR Bukhari & Muslim' }
];

const DAILY_VERSES = [
  { ar: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ', bm: 'Ketahuilah, dengan mengingati Allah hati akan menjadi tenang.', ref: 'Ar-Ra’d 13:28' },
  { ar: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا', bm: 'Maka sesungguhnya bersama kesulitan itu ada kemudahan.', ref: 'Asy-Syarh 94:5' },
  { ar: 'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا', bm: 'Allah tidak memberati seseorang melainkan apa yang terdaya olehnya.', ref: 'Al-Baqarah 2:286' },
  { ar: 'وَاصْبِرْ وَمَا صَبْرُكَ إِلَّا بِاللَّهِ', bm: 'Dan bersabarlah; tiadalah kesabaranmu itu melainkan dengan pertolongan Allah.', ref: 'An-Nahl 16:127' },
  { ar: 'رَبِّ زِدْنِي عِلْمًا', bm: 'Wahai Tuhanku, tambahkanlah ilmu kepadaku.', ref: 'Taha 20:114' },
  { ar: 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ', bm: 'Cukuplah Allah bagi kami dan Dialah sebaik-baik pelindung.', ref: 'Ali ‘Imran 3:173' },
  { ar: 'إِنَّ اللَّهَ مَعَ الصَّابِرِينَ', bm: 'Sesungguhnya Allah bersama orang-orang yang sabar.', ref: 'Al-Baqarah 2:153' }
];

module.exports = async function handler(req, res) {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  const zone = ((req.query && req.query.zone) || process.env.JAKIM_ZONE_CODE || 'WLY01').toString().trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'WLY01';
  const secret = (process.env.CRON_SECRET || '').trim();

  if (secret && req.headers.authorization !== `Bearer ${secret}` && req.query.secret !== secret) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (!token || !chatId) {
    return res.status(500).json({
      error: 'Sila tetapkan TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID dalam Vercel Environment Variables.'
    });
  }

  try {
    const solatResp = await fetch(`https://api.waktusolat.app/v2/solat/${encodeURIComponent(zone)}`);
    if (!solatResp.ok) throw new Error('Gagal mendapatkan jadual waktu solat');
    const solatJson = await solatResp.json();

    const nowMY = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kuala_Lumpur' }));
    const dayNum = nowMY.getDate();
    const todayData = (solatJson.prayers || []).find((p) => Number(p.day) === dayNum) || (solatJson.prayers || [])[0];
    if (!todayData) throw new Error('Tiada data waktu solat hari ini');

    const fmt = (unixSec) => {
      if (!unixSec) return '--:--';
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kuala_Lumpur',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date(unixSec * 1000));
    };

    const dateLabel = new Intl.DateTimeFormat('ms-MY', {
      timeZone: 'Asia/Kuala_Lumpur',
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(new Date());

    const dayIdx = Math.floor(nowMY.getTime() / 86400000) % DAILY_VERSES.length;
    const v = DAILY_VERSES[dayIdx];
    const hd = DAILY_HADITHS[Math.floor(nowMY.getTime() / 86400000) % DAILY_HADITHS.length];

    const text = [
      `🕌 <b>Rihlah Iman — Peringatan Harian</b>`,
      `📅 ${dateLabel}`,
      `📍 Zon JAKIM: <b>${zone}</b>`,
      ``,
      `<b>Waktu Solat Hari Ini:</b>`,
      `• Imsak: <code>${fmt(todayData.fajr - 600)}</code>`,
      `• Subuh: <code>${fmt(todayData.fajr)}</code>`,
      `• Syuruk: <code>${fmt(todayData.syuruk)}</code>`,
      `• Zohor: <code>${fmt(todayData.dhuhr)}</code>`,
      `• Asar: <code>${fmt(todayData.asr)}</code>`,
      `• Maghrib: <code>${fmt(todayData.maghrib)}</code>`,
      `• Isyak: <code>${fmt(todayData.isha)}</code>`,
      ``,
      `📖 <b>Ayat Pilihan (${v.ref}):</b>`,
      `${v.ar}`,
      `<i>"${v.bm}"</i>`,
      ``,
      `🌟 <b>Hadis Hari Ini:</b> <i>"${hd.bm}"</i> (${hd.src})`,
      ``,
      `✨ Semoga hari ini dipenuhi keberkatan & ketenangan.`
    ].join('\n');

    const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      })
    });

    const tgData = await tgResp.json();
    if (!tgResp.ok || !tgData.ok) {
      return res.status(502).json({ error: 'Telegram API ralat', details: tgData });
    }

    return res.status(200).json({ ok: true, zone, sentAt: new Date().toISOString() });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Ralat tidak diketahui' });
  }
};
