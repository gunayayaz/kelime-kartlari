// Vercel serverless function: kısa ses kaydını OpenAI ile yazıya çevirir.
// OPENAI_API_KEY sadece sunucuda durur.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { audio, mime, lang } = req.body || {};
  if (typeof audio !== 'string' || audio.length < 100 || audio.length > 5500000) {
    return res.status(400).end();
  }
  const language = lang === 'en' ? 'en' : 'tr';
  const type = String(mime || 'audio/mp4').split(';')[0];
  const ext = type.includes('webm') ? 'webm' : type.includes('wav') ? 'wav' : 'mp4';
  try {
    const fd = new FormData();
    fd.append('file', new Blob([Buffer.from(audio, 'base64')], { type }), 'audio.' + ext);
    fd.append('model', 'whisper-1');
    fd.append('language', language);
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY },
      body: fd,
    });
    if (!r.ok) return res.status(r.status === 429 ? 429 : 502).end();
    const data = await r.json();
    return res.status(200).json({ text: data.text || '' });
  } catch (e) {
    return res.status(502).end();
  }
}
