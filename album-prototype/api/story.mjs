// Album de groupe : the trip story, written by Gemini (same setup as The Unfinished project).
// The key lives only in the GEMINI_API_KEY environment variable, server side.
// Receives only text: messages already pseudonymised in the browser (P1, P2…),
// never photos, videos or voice notes. Nothing is stored.
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const MAX_IN = 60000;
const DAILY_CAP = parseInt(process.env.DAILY_CAP || '300', 10);
const hits = new Map();
let day = '', dayCount = 0;

class Off extends Error {}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// Without its own key, the album borrows The Unfinished's Gemini key through api/album-story there.
const PROXY = process.env.UNFINISHED_STORY_URL || 'https://the-unfinished-30.vercel.app/api/album-story/';
const ready = () => !!(process.env.GEMINI_API_KEY || process.env.ALBUM_STORY_SECRET);

async function viaProxy(user, check) {
  const r = await fetch(PROXY, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-album-secret': process.env.ALBUM_STORY_SECRET },
    body: JSON.stringify(check ? { check: true } : { text: user })
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 403 || r.status === 503) throw new Off('proxy ' + r.status);
  if (!r.ok) throw new Error('proxy ' + r.status + ' ' + JSON.stringify(j).slice(0, 160));
  return j.text || '';
}

async function ask(system, user, maxOutputTokens, asJson) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) { if (process.env.ALBUM_STORY_SECRET) return viaProxy(user, !system); throw new Off('no key'); }
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { ...(asJson ? { responseMimeType: 'application/json' } : {}), maxOutputTokens, temperature: 0.7 }
    })
  });
  const t = await r.text();
  if (r.status === 401 || r.status === 403) throw new Off('gemini ' + r.status);
  if (!r.ok) throw new Error('gemini ' + r.status + ' ' + t.slice(0, 200));
  const j = JSON.parse(t);
  return ((j.candidates?.[0]?.content?.parts) || []).map(p => p.text || '').join('');
}

const SYSTEM = `Tu es l'auteur d'un album photo de vacances entre amis. On te donne la discussion WhatsApp du groupe, découpée en jours et en moments.
Les prénoms sont remplacés par P1, P2… : garde exactement ces codes, n'invente aucun prénom. [photo], [vidéo], [vocal] marquent les médias envoyés.
Écris en français, ton chaleureux, drôle quand la discussion l'est, jamais mièvre. Phrases courtes. Pas d'emoji. N'invente aucun fait absent de la discussion.
Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour :
{"title":"titre de l'album, 2 à 6 mots","summary":"le voyage en 2 ou 3 phrases","days":[{"day":1,"title":"titre du jour, 2 à 5 mots","story":"2 ou 3 phrases sur ce jour"}],"moments":{"<clé du moment>":"titre du moment, 2 à 5 mots"}}
Un titre pour chaque moment listé, avec sa clé exacte.`;
const OFF = { error: "Le récit par l'IA n'est pas encore activé sur ce site.", code: 'off' };

export async function POST(request) {
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: 'origine refusée' }, 403);
  if (!ready()) return json(OFF, 503);
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; dayCount = 0; hits.clear(); }
  if (dayCount >= DAILY_CAP) return json({ error: "Beaucoup de récits aujourd'hui. Réessaie demain." }, 429);
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (h.length >= 12) return json({ error: 'Trop de demandes. Réessaie dans une heure.' }, 429);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'requête illisible' }, 400); }
  const text = String(body?.text || '');
  if (text.length < 40) return json({ error: 'discussion trop courte' }, 400);
  if (text.length > MAX_IN) return json({ error: 'discussion trop longue' }, 413);
  hits.set(ip, [...h, now]); dayCount++;
  try {
    const out = await ask(SYSTEM, text, 6000, true);
    const m = out.match(/\{[\s\S]*\}/);
    const story = JSON.parse(m ? m[0] : out);
    return json({ story });
  } catch (e) {
    if (e instanceof Off) return json(OFF, 503);
    return json({ error: "L'IA n'a pas pu écrire le récit cette fois-ci. Réessaie dans un instant." }, 502);
  }
}

export async function GET(request) {
  const url = new URL(request.url);
  if (!url.searchParams.has('check')) return json({ ok: true, ready: ready(), via: process.env.GEMINI_API_KEY ? 'key' : 'unfinished' });
  if (!ready()) return json({ ok: false, ready: false }, 503);
  try {
    const out = await ask('', 'Réponds juste: ok', 20, false);
    return json({ ok: true, model: MODEL, sample: out.slice(0, 20) });
  } catch (e) {
    return json({ ok: false, model: MODEL, off: e instanceof Off, detail: String(e.message).slice(0, 300) }, e instanceof Off ? 503 : 502);
  }
}
