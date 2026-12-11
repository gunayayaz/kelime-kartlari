// Vercel serverless function: kısa ses kaydını OpenAI ile yazıya çevirir.
// "card" gelirse cevabı aynı çağrıda Claude ile de kontrol eder (tek gidiş-dönüş, daha hızlı).
// Gerekli: OPENAI_API_KEY (ses), ANTHROPIC_API_KEY (kontrol).
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { audio, mime, lang, card } = req.body || {};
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
    const text = String(data.text || '').trim();
    const out = { text };

    if (typeof card === 'string' && card && card.length <= 120 && text && text.length <= 200 && process.env.ANTHROPIC_API_KEY) {
      try {
        const prompt =
          `Flashcard check. Card text: "${card}". If the card is English, the learner must say its Turkish meaning; if it is Turkish, its English translation. ` +
          `The learner said (speech-to-text, may contain small recognition errors): "${text}". ` +
          `Accept synonyms and close meanings; reject answers in the same language as the card. ` +
          `Reply only with JSON: {"correct":true or false,"answer":"short correct translation"}`;
        const c = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': process.env.ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: 'claude-haiku-5-5',
            max_tokens: 80,
            messages: [{ role: 'user', content: prompt }],
          }),
        });
        if (c.ok) {
          const d = await c.json();
          const t = (d.content || []).map(x => x.text || '').join('');
          const m = t.match(/\{[\s\S]*\}/);
          if (m) {
            const j = JSON.parse(m[0]);
            if (typeof j.correct === 'boolean') {
              out.correct = j.correct;
              out.answer = String(j.answer || '').slice(0, 80);
            }
          }
        }
      } catch (e) {
        // Kontrol başarısız olursa sadece yazı döner, sayfa /api/check'e geri düşer.
      }
    }
    return res.status(200).json(out);
  } catch (e) {
    return res.status(502).end();
  }
}
