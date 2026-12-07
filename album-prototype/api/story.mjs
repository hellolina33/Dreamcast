// Album de groupe : the trip story, written by Claude through Vercel AI Gateway.
// Receives only text: messages already pseudonymised in the browser (P1, P2…),
// never photos, videos or voice notes. Nothing is stored.
const GATEWAY = 'https://ai-gateway.vercel.sh/v1/chat/completions';
const MODEL = 'anthropic/claude-haiku-5.5';
const MAX_IN = 60000;
const hits = new Map();

function token(request) {
  return process.env.AI_GATEWAY_API_KEY || request.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN || '';
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function ask(key, messages, max_tokens) {
  const r = await fetch(GATEWAY, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, messages, max_tokens, temperature: 0.7 })
  });
  if (!r.ok) throw new Error('gateway ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const o = await r.json();
  return o.choices?.[0]?.message?.content || '';
}

const SYSTEM = `Tu es l'auteur d'un album photo de vacances entre amis. On te donne la discussion WhatsApp du groupe, découpée en jours et en moments.
Les prénoms sont remplacés par P1, P2… : garde exactement ces codes, n'invente aucun prénom. [photo], [vidéo], [vocal] marquent les médias envoyés.
Écris en français, ton chaleureux, drôle quand la discussion l'est, jamais mièvre. Phrases courtes. Pas d'emoji. N'invente aucun fait absent de la discussion.
Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour :
{"title":"titre de l'album, 2 à 6 mots","summary":"le voyage en 2 ou 3 phrases","days":[{"day":1,"title":"titre du jour, 2 à 5 mots","story":"2 ou 3 phrases sur ce jour"}],"moments":{"<clé du moment>":"titre du moment, 2 à 5 mots"}}
Un titre pour chaque moment listé, avec sa clé exacte.`;

export async function POST(request) {
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: 'origine refusée' }, 403);
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (h.length >= 12) return json({ error: 'Trop de demandes. Réessaie dans une heure.' }, 429);
  hits.set(ip, [...h, now]);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'requête illisible' }, 400); }
  const text = String(body?.text || '');
  if (text.length < 40) return json({ error: 'discussion trop courte' }, 400);
  if (text.length > MAX_IN) return json({ error: 'discussion trop longue' }, 413);
  const key = token(request);
  if (!key) return json({ error: "L'IA n'est pas configurée sur ce serveur." }, 503);
  try {
    const out = await ask(key, [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }], 4000);
    const m = out.match(/\{[\s\S]*\}/);
    const story = JSON.parse(m ? m[0] : out);
    return json({ story, model: MODEL });
  } catch (e) {
    return json({ error: "L'IA n'a pas pu écrire le récit cette fois-ci.", detail: String(e.message).slice(0, 300) }, 502);
  }
}

export async function GET(request) {
  const url = new URL(request.url);
  if (!url.searchParams.has('check')) return json({ ok: true, model: MODEL });
  const key = token(request);
  if (!key) return json({ ok: false, auth: 'none' }, 503);
  try {
    const out = await ask(key, [{ role: 'user', content: 'Réponds juste: ok' }], 5);
    return json({ ok: true, auth: process.env.AI_GATEWAY_API_KEY ? 'key' : 'oidc', sample: out.slice(0, 20) });
  } catch (e) {
    return json({ ok: false, auth: process.env.AI_GATEWAY_API_KEY ? 'key' : 'oidc', detail: String(e.message).slice(0, 300) }, 502);
  }
}
