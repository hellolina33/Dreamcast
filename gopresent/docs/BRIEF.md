# GoPresent: Product Brief v2.1 (reviewed)

**Interactive presentation flight simulator and executive speaking coach**
Developed by Salah Khenissi · Agoda CEG Talent Development
Status: v2.1 is the review of the v2.0 functional spec; the MVP in this folder implements it.

> **Win every room.** Rehearse out loud against the room you are about to face, and leave with a score, better phrasing, and the ten questions they will ask.

---

## Part A: Review of v2.0

The v2.0 direction is right. It fixes the cognitive-overload problem with Instant Flight, the heads-up teleprompter, peripheral glow feedback, and removing mid-flight chat. The review below covers what v2.0 still gets wrong. Items are ordered by how much they threaten adoption.

### A1. Trust and privacy: the brief contradicts itself (blocker)

| v2.0 statement | Problem | v2.1 decision |
|---|---|---|
| "Audio and video streams are processed in temporary local memory; no recordings are stored" | The same spec streams raw 16 kHz PCM to `/ws/flight-session` and Whisper workers. That is server processing, not local memory. | Audio is **never sent to GoPresent servers**. Transcription uses the browser's speech engine (on-device where available). Only text leaves the device, and only when the AI coach is on. |
| Web Speech API as the client STT | In Chrome, the default Web Speech service **streams audio to Google**. This breaks the privacy chip for most users. | Detect on-device recognition (`SpeechRecognition.available({processLocally:true})`) and state plainly on the device-check screen which mode is active. |
| Transcripts retained 30 days; GEI "persistent" in a Talent DB; LMS webhook with `employee_id` | Storing per-employee speaking scores in an HR system turns a practice tool into a performance monitor. People stop rehearsing honestly, or at all. It also raises GDPR/PDPA and works-council questions. | **Employee-owned data.** History lives in the user's browser. Sharing is an explicit per-session action: a mentor snapshot file, or copy-to-clipboard. Any LMS integration must be opt-in, aggregate-only, and never manager-visible by default. |
| Privacy micro-copy promises "zero training" | This is a claim about a vendor contract, not a UI property. | Keep the copy, but back it with the vendor's zero-retention / no-training terms before launch. Legal must sign off on the exact wording. |

### A2. Accuracy claims the system cannot deliver (high)

- **"Gaze within ±3° registers as eye contact."** Webcam face landmarks estimate **head pose**, not pupil direction. Laptop webcams cannot measure ±3°. v2.1 reports **"facing the camera"** (yaw/pitch within ±10°) and calls it a *proxy* for eye contact.
- **"Phoneme-matched teleprompter."** What is actually needed, and what is built, is **word-level alignment** of the live transcript against the script. It needs no phoneme models and runs on the main thread in well under 1 ms.
- **The GEI formulas were missing.** v2.0 says "where weights are…" but the equations never made it into the document. v2.1 defines all five (Part C).
- **"AST parsing" for persuasion** is a misnomer: speech has no abstract syntax tree. It is replaced by sentence classification (quantified / assertive / hedged).
- **Fabricated metrics in "executive reformulations."** v2.0's examples turn "I kind of think we might see some efficiency improvements" into "This deployment yields an immediate **14%** lift". The 14% was invented, and an executive who repeats an invented number in the room gets burned. **v2.1 rule: the coach never invents facts.** Missing evidence becomes a visible placeholder, such as "by **[X%]** within **[timeframe]**", which tells the speaker exactly what to bring.
- **Fixed T+0.5 s / T+2 s / T+4 s hydration SLAs** are not realistic for LLM calls that produce 10 cross-examination answers. v2.1 keeps the *staggered* idea but makes it honest: Tier 1 (on-device) is instant, and Tiers 2 and 3 each hydrate their own section when ready. There is no spinner and no promised latency.

### A3. User journey (high)

- **Default mode should be the least stressful one.** v2.0 lists Audio-Only as an option, but the state machine guards on "Face detected". v2.1 defaults to **Audio only**, never requires a camera, and **degrades** to Audio only when the camera is blocked instead of bouncing the user back to setup.
- **Self-view is off by default.** Watching your own face while you speak is the fastest route to stage fright. It is one toggle away.
- **Pre-flight diagnostics must not gate the flight.** v2.0 surfaces 2–3 clarifying questions before generation. v2.1 shows them as a non-blocking "Pre-flight brief", and the Start button is live from the first second.
- **Google Slides URL ingestion** needs OAuth and Drive scopes (a security review of its own). v2.1 ships "File → Download → PDF" guidance, with the Drive picker on the roadmap.
- **The in-flight roaster** is moved to the pre-flight brief, where the user can act on it, as v2.0 recommends. The only text shown mid-flight is a Hostile-mode interruption, which the user opted into.
- **Presentation clickers** send PageDown/PageUp. The cockpit supports them, so people can rehearse with the hardware they will use.

### A4. Architecture (medium)

- **The WebSocket orchestrator, Redis backplane, sticky sessions and Envoy are premature.** With telemetry computed on the client, the server only needs three stateless JSON endpoints. That removes the whole mid-flight-disconnect class of failure: the rehearsal works fully offline, and the AI coach is an enhancement, not a dependency. Revisit streaming only if server-side ASR becomes a requirement.
- **Hostile-mode audio assets** (`interruption_cfo_02.mp3`) are unnecessary: browser TTS voices the question, so there are no assets, no latency, and the question is generated from the current slide.
- **The hard-coded name in the interrupt payload** ("Salah, pause there…") is a template bug. Personas address the room, not a name.
- **State machine issues:** v2.0 models `CADENCE_DRIFT_WARNING` as a state, but pace and gaze drift are *continuous signals*, not lifecycle states. v2.1 keeps six lifecycle phases (`IDLE → PARSING → READY → CALIBRATING → IN_FLIGHT → DEBRIEF`) and handles drift as debounced ambient signals (2.5 s hysteresis, so one fast sentence does not flash the border).
- **Bundle and performance:** PDF, PPTX and vision libraries are lazy-loaded (the initial JS is about 100 KB gzipped). Face tracking runs at 12 FPS and self-throttles to 5 FPS when a frame costs more than 50 ms.
- **Browser support:** pdf.js v6 requires `Map.getOrInsertComputed`, which is newer than many managed corporate browsers, so it is pinned to 4.x.

### A5. Product and metrics (medium)

Define success before launch:

| Metric | Why | Target (pilot) |
|---|---|---|
| Time to first spoken word | The adoption gate | p50 < 30 s from landing |
| Flights per user in the week before a real meeting | Habit, not curiosity | ≥ 2 |
| Re-fly rate after a debrief | Is the debrief actionable? | ≥ 40% |
| GEI delta, flight 1 → flight 3 on the same deck | Does it make people better? | +10 points |
| Mentor snapshot shares | Viral loop into the coaching network | ≥ 15% of users |
| Self-reported "felt ready" (1-question post-meeting ping) | The real outcome | ≥ 4/5 |

---

## Part B: Functional specification v2.1

### Phase 1: Instant Flight (pre-flight)

**Default path: 2 decisions, under 15 s.**

1. **Deck.** Drop a PDF, PPTX, Markdown, TXT or HTML file, paste an outline, or try the sample deck. Parsing happens **in the browser**: pdf.js renders page images and extracts text lines (the largest font is the title); PPTX is read from its XML, including the title placeholder and speaker notes.
2. **Audience.** SLT · Product & Tech · Commercial Ops · Finance & Legal (single tap; this can be set before the deck).
3. **Start flight.** It shows the inferred plan: `05:00 · 5 slides · depth 2/5 · Operational Efficiency`.

**Inference, on-device and deterministic**
- *Duration:* Σ slides × minutes-per-slide for the audience (SLT 1.0, Commercial 1.25, Tech/Finance 1.5), × 0.5 for sparse slides and × 1.3 for dense ones, rounded to 30 s and clamped to 3–60 min.
- *Per-slide budget:* proportional to script length (minimum 10 s), rounded to 5 s, with rounding drift absorbed so the budgets sum exactly to the speaking time.
- *Depth 1–5:* technical-lexicon density plus bullet density.
- *Pillar:* the lexicon vote among Growth / Operational Efficiency / Innovation / Resilience.
- *Objectives:* the quantified bullets (up to 3), taken verbatim from the deck, never invented.

**Customize flight (collapsed accordion):** duration, familiarity 1–5, script source (coach-written / my speaker notes / cue cards), Q&A buffer (SLT 30%, Finance 25%, others 20%), and free-text objectives.

**Pre-flight brief (non-blocking):** the audience roast line, plus structural checks: no numbers anywhere, more than 6 bullets on a slide, no explicit ask on the last slide, SLT impact number buried past slide 2, and unquantified claims such as "significant improvement".

**AI coach (optional):** if the server has credentials, it rewrites scripts, talking points, hooks and checks in the background. The local plan is usable immediately, and a late AI result is discarded if the user has changed the plan since.

### Phase 2: Live cockpit (HUD)

**Device check → mode**

| Mode | Camera | Default | Interruptions |
|---|---|---|---|
| Audio only | Off | **Yes** | None |
| Full simulator | Head-pose tracking | – | None |
| Hostile defense | Head-pose tracking | – | Up to 3 persona interruptions, voiced by TTS, fired at 40% of a slide's budget; the clock stops while you answer |

The device check shows a live mic level, whether speech recognition is **on-device or cloud**, and a camera preview only in camera modes. If the camera fails, the flight continues in Audio only with a one-line notice.

**Layout (dark, flat, `#0F1115`)**
- **Prompter** is pinned 120 px below the top edge (under the webcam): the active sentence at full white, with spoken words dimmed; the next sentence at 40% opacity; 27 px type with 1.8 line height.
- **Slide canvas** sits in the lower two-thirds and is dimmed slightly as an ambient reference.
- **Status line** (monospace): WPM · mic state · `Slide 2/5 · 00:26 / 01:05 · 00:27 / 04:30` · self-view · pause · Land.

**Voice-matched prompter.** The tail of the live transcript (the last 4 words) is matched against the script within a window of −6 to +45 words around the cursor, with fuzzy word equality (Levenshtein ≤ 1, or ≤ 2 for long words, to absorb recogniser errors). The prompter:
- advances only on a confident match (3 of 4 words), so **if you stop, it stops**;
- **holds** while you ad-lib (a faint amber underline shows it is holding);
- **snaps forward** when you skip ahead (jumps over 15 words need a stronger match);
- **auto-advances the slide** 0.9 s after the last line is spoken.

Without speech recognition (Firefox), it falls back to classic 140 WPM auto-scroll, with ↓ to jump a sentence.

**Ambient telemetry (no text badges)**

| Edge | Signal | Visual |
|---|---|---|
| Left | 110–159 WPM optimal | Faint blue (#00A9DC, 0.25) |
| Left | 160–185 WPM rushing | Amber pulse (#FDB12B, 1.5 s) |
| Left | > 185 WPM | Red (#FF2938) |
| Right | ≥ 85% of slide budget | Amber |
| Right | > 100% of slide budget | Red |
| Top | Facing away for more than 2 s | Pink shimmer (#E5007D) |

All signals are debounced and respect `prefers-reduced-motion`. "Mic silent" appears after 8 s without recognised speech.

**Controls:** → / PageDown next slide, ← / PageUp previous, Space pause (the clock stops), ↓ next sentence, Esc land.

### Phase 3: Executive debrief

**Tier 1 (on-device, instant):** all five scores, time variance per slide, WPM and filler metrics, keyword-based objective checks, phrasing remediations (regex rules plus a deterministic rewrite that never invents numbers), and 10 defense questions built from audience archetypes and the deck's own claims (absolutes, metrics, timelines, skipped slides).
**Tiers 2 and 3 (AI coach, if available):** a semantic audit (summary, objective evidence quotes, alignment and persuasion scores, verbatim remediations) and 10 cross-examination questions with PREP model answers. Each section shows an *On-device* or *AI coach* badge, and the two calls hydrate independently.

Sections: GEI with radar and a FOCUS marker on the weakest dimension · executive summary and objectives (MET / PARTIAL / NOT MET with evidence) · what worked / what will cost you · time budget per slide · phrasing upgrades · the 10-question defense matrix (accordion) · review of how you handled interruptions · growth curve · **Fly it again**.

**Sharing:** copy summary; **Mentor snapshot** (a one-page HTML file with GEI, the biggest phrasing upgrade and the two hardest questions; no audio, video or full transcript); **Export PDF** (print stylesheet).

---

## Part C: Global Executive Index

`GEI = Σ w_k·S_k / Σ w_k` over the dimensions that were **measured**. In Audio-only mode the gaze weight is redistributed rather than scored as zero.

| Dimension | w | Formula |
|---|---|---|
| Time Fidelity | 0.20 | `100·clamp01(1 − α·D_macro − 0.5·D_micro)`; `D_macro = abs(T−T*)/T*`, α = 2 over and 1 under; `D_micro = mean_i min(1, abs(t_i−t_i*)/t_i*)` |
| Objective Alignment | 0.25 | Mean per-slide talking-point keyword coverage (full credit at 60%); a skipped slide scores 0. The AI coach can replace this with a semantic judgement. |
| Persuasion Power | 0.25 | `100·clamp01(0.35 + 0.6q + 0.25a − 0.9h)`: shares of quantified, assertive and hedged sentences |
| Delivery Rhythm | 0.15 | `100·(0.45V + 0.20R + 0.35F)`; `V = clamp01(1 − 1.5·abs(WPM−140)/140)`, `R = 1 − min(1, CV of WPM)`, `F = clamp01(1 − fillers per 100 words / 8)` |
| Gaze Engagement | 0.15 | `100·clamp01(A − 0.01·max(0, flips/min − 10))`; A = share of samples with abs(yaw) ≤ 10° and abs(pitch) ≤ 15° |

These constants are v1 calibrations. Before GEI is shown to anyone but the speaker, validate them against human coach ratings from a 30-rehearsal pilot.

---

## Part D: Architecture and data

```
Browser (everything that touches media)            Node server (optional, stateless)
────────────────────────────────────────           ─────────────────────────────────
Deck parsing: pdf.js / JSZip / Markdown             GET  /api/health
Speech: Web Speech API (on-device if available)     POST /api/coach/script   ─┐
Head pose: MediaPipe Face Landmarker, 12→5 FPS      POST /api/coach/audit    ─┼─ Claude (structured
Aligner, pace meter, scoring, debrief Tier 1        POST /api/coach/defense  ─┘  JSON via Zod schemas)
History: localStorage (employee-owned)              Serves /dist in production
```

| Data | Where | Retention |
|---|---|---|
| Deck file | Browser memory | Session only; never uploaded |
| Video frames | Browser memory | Per frame; never stored or sent |
| Audio | Browser speech engine | Not stored by GoPresent (on-device, or the browser vendor's service, stated at the device check) |
| Slide text and transcript | Sent to the AI coach only if it is enabled | Not stored by GoPresent; vendor zero-retention to be confirmed |
| Scores and history | Browser localStorage | Until the user clears it |
| Mentor snapshot | A file the user downloads | The user's choice |

---

## Part E: Roadmap

1. **Pilot (this MVP):** 30 volunteers across SLT-facing roles; instrument the Part A5 metrics (privacy-preserving, counts only).
2. **Google Drive picker** for Slides, via OAuth after a security review.
3. **Q&A drill mode:** re-fly only the defense matrix, answering out loud, with each answer scored.
4. **Opt-in team view:** aggregate, anonymous skill trends for talent partners. Never individual scores without consent.
5. **Server-side ASR** only if on-device recognition quality proves insufficient, and then with an explicit consent step.
