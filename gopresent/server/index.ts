import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { AuditRequestSchema, ScriptRequestSchema } from '../src/engine/aiContract';
import { aiEnabled, runAudit, runDefense, runScript } from './coach';

const PORT = Number(process.env.PORT ?? 8787);
const MAX_BODY = 2 * 1024 * 1024;
const here = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(here, '../dist');

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'Payload too large');
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) throw new HttpError(400, r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  return r.data;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};

async function serveStatic(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x');
  let file = path.join(DIST, path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(DIST)) return send(res, 403, { error: 'Forbidden' });
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
  } catch {
    file = path.join(DIST, 'index.html'); // SPA fallback
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    send(res, 404, { error: 'Not found. Run `npm run build` first, or use `npm run dev`.' });
  }
}

const server = createServer(async (req, res) => {
  const route = `${req.method} ${(req.url ?? '').split('?')[0]}`;
  try {
    switch (route) {
      case 'GET /api/health':
        return send(res, 200, { ok: true, ai: aiEnabled() });
      case 'POST /api/coach/script':
        return send(res, 200, await runScript(parse(ScriptRequestSchema, await readJson(req))));
      case 'POST /api/coach/audit':
        return send(res, 200, await runAudit(parse(AuditRequestSchema, await readJson(req))));
      case 'POST /api/coach/defense':
        return send(res, 200, await runDefense(parse(AuditRequestSchema, await readJson(req))));
    }
    if (req.method === 'GET' && !req.url?.startsWith('/api/')) return serveStatic(req, res);
    return send(res, 404, { error: 'Not found' });
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.message });
    // The client treats any non-200 as "use the on-device engine", so log and move on.
    console.error(`[${route}]`, err);
    return send(res, 502, { error: err instanceof Error ? err.message : 'AI engine error' });
  }
});

server.listen(PORT, () => {
  console.log(`GoPresent API on http://localhost:${PORT} (AI engine: ${aiEnabled() ? 'on' : 'off, using on-device heuristics'})`);
});
