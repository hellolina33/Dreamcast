# GoPresent

A presentation flight simulator. Drop a deck, pick the audience, and rehearse out loud. A teleprompter follows your voice, and pace and time show up as soft glows at the screen edges. Afterwards you get an executive debrief with a score, phrasing upgrades, and the 10 questions this room will ask you.

The product brief and design review are in [`docs/BRIEF.md`](docs/BRIEF.md).

## Run it

```bash
cd gopresent
npm install
npm run dev          # web on :5173, API on :8787
```

Open http://localhost:5173 in **Chrome or Edge** (for the Web Speech API), then click **Try a sample deck**.

To enable the AI coach (Claude-written scripts, a semantic audit, and cross-examination questions), set a key before starting:

```bash
export ANTHROPIC_API_KEY=...     # optional; without it everything runs on-device
export GOPRESENT_MODEL=claude-opus-5-5   # default
```

Without a key, or if a call fails, the app falls back to its deterministic on-device engine. Nothing breaks.

Production: `npm run build && npm start` serves the built app and the API on port 8787.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite and the API server with hot reload |
| `npm test` | Engine unit tests (Vitest) |
| `npm run typecheck` | `tsc --noEmit` over app, server and tests |
| `npm run build` | Typecheck and production bundle |

## Layout

```
src/engine/      Pure TypeScript core: inference, script synthesis, aligner, pace,
                 remediation, scoring (GEI), defense matrix, state machine
src/services/    Browser I/O: deck ingest (pdf.js, JSZip), speech, head pose, media, API client
src/components/  PreFlight → Calibration → Cockpit (HUD) → Debrief
server/          Stateless Node API; Claude via @anthropic-ai/sdk with Zod structured outputs
tests/           Engine tests
```

## Privacy model

Decks are parsed in the browser. Video frames are analysed in memory and never stored. Audio is never sent to the GoPresent server; transcription uses the browser's speech engine, and the device-check screen says whether that runs on-device or in the browser vendor's cloud. Only slide text and the transcript are sent to the AI coach, and only when it is enabled. Scores stay in the browser's localStorage. Sharing is an explicit action: copy the summary, download a mentor snapshot file, or print to PDF.
