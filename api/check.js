// Vercel serverless function: söylenen cevabı Claude ile kontrol eder.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { card, said } = req.body || {};
  if (typeof card !== 'string' || typeof said !== 'string' || card.length > 120 || said.length > 200) {
    return res.status(400).end();
  }
  const prompt =
    `Flashcard check. Card text: "${card}". If the card is English, the learner must say its Turkish meaning; if it is Turkish, its English translation. ` +
    `The learner said (speech-to-text, may contain small recognition errors): "${said}". ` +
    `Accept synonyms and close meanings; reject answers in the same language as the card. ` +
    `Reply only with JSON: {"correct":true or false,"answer":"short correct translation"}`;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-5-5',
        max_tokens: 150,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!r.ok) return res.status(r.status === 429 ? 429 : 502).end();
    const data = await r.json();
    const text = (data.content || []).map(c => c.text || '').join('');
    return res.status(200).json(JSON.parse(text.match(/\{[\s\S]*\}/)[0]));
  } catch (e) {
    return res.status(502).end();
  }
}
