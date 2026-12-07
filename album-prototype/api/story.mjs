// Album de groupe : the trip story, written by Claude.
// Receives only text: messages already pseudonymised in the browser (P1, P2…),
// never photos, videos or voice notes. Nothing is stored.
// Route 1: ANTHROPIC_API_KEY set → Anthropic Messages API directly.
// Route 2: otherwise Vercel AI Gateway (AI_GATEWAY_API_KEY or the deployment's OIDC token).
const GATEWAY = 'https://ai-gateway.vercel.sh/v1/chat/completions';
const GW_MODEL = 'anthropic/claude-haiku-5.5';
const ANTHROPIC = 'https://api.anthropic.com/v1/messages';
const AN_MODEL = 'claude-haiku-5-5';
const MAX_IN = 60000;
const hits = new Map();

class Off extends Error {}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const route = request => process.env.ANTHROPIC_API_KEY ? 'anthropic' : (process.env.AI_GATEWAY_API_KEY || request.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN) ? 'gateway' : '';

async function ask(request, system, user, max_tokens) {
  if (route(request) === 'anthropic') {
    const r = await fetch(ANTHROPIC, {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: AN_MODEL, max_tokens, system, messages: [{ role: 'user', content: user }] })
    });
    const t = await r.text();
    if (r.status === 401 || r.status === 403) throw new Off('anthropic ' + r.status);
    if (!r.ok) throw new Error('anthropic ' + r.status + ' ' + t.slice(0, 200));
    return (JSON.parse(t).content || []).map(c => c.text || '').join('');
  }
  const key = process.env.AI_GATEWAY_API_KEY || request.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN;
  if (!key) throw new Off('no key');
  const messages = system ? [{ role: 'system', content: system }, { role: 'user', content: user }] : [{ role: 'user', content: user }];
  const r = await fetch(GATEWAY, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: GW_MODEL, messages, max_tokens, temperature: 0.7 })
  });
  const t = await r.text();
  // 401/403: no credentials, or the account has not enabled AI Gateway billing yet
  if (r.status === 401 || r.status === 403) throw new Off('gateway ' + r.status + ' ' + t.slice(0, 160));
  if (!r.ok) throw new Error('gateway ' + r.status + ' ' + t.slice(0, 200));
  return JSON.parse(t).choices?.[0]?.message?.content || '';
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
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (h.length >= 12) return json({ error: 'Trop de demandes. Réessaie dans une heure.' }, 429);
  hits.set(ip, [...h, now]);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'requête illisible' }, 400); }
  const text = String(body?.text || '');
  if (text.length < 40) return json({ error: 'discussion trop courte' }, 400);
  if (text.length > MAX_IN) return json({ error: 'discussion trop longue' }, 413);
  if (!route(request)) return json(OFF, 503);
  try {
    const out = await ask(request, SYSTEM, text, 4000);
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
  if (!url.searchParams.has('check')) return json({ ok: true, route: route(request) || 'none' });
  if (!route(request)) return json({ ok: false, route: 'none' }, 503);
  try {
    const out = await ask(request, '', 'Réponds juste: ok', 5);
    return json({ ok: true, route: route(request), sample: out.slice(0, 20) });
  } catch (e) {
    return json({ ok: false, route: route(request), off: e instanceof Off, detail: String(e.message).slice(0, 300) }, e instanceof Off ? 503 : 502);
  }
}
