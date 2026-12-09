# Teleflow

A browser teleprompter with voice-following word tracking, adjustable auto-scroll, a clean second-screen display, and a phone remote. No product account is required. Scripts and display preferences are saved only in your browser; the remote backend never receives script text.

## Run locally

Node.js 22.13+ is required.

```sh
npm ci
npm run build
npm run db:local
npm run dev -- --hostname 0.0.0.0
```

Open `http://localhost:5173` on the desktop. The dev server prints a network address, such as `http://192.168.1.10:5173`. For a phone on the same Wi-Fi, click **Phone remote**, enter that network address in **Phone-accessible address**, and update the QR code. Keep the desktop on localhost: browser microphone access requires localhost or HTTPS. Allow the server through your local firewall when prompted.

The database is only required for the phone remote. Editing, voice tracking, auto-scroll, mirror, and pop-out work without a database connection. `npm run db:local` tracks applied migrations and is safe to run again.

```sh
npm test                     # transcript alignment and recognition lifecycle
npm run typecheck
npm run lint
npm run test:remote          # live API integration test; server must be running
npm run build
npm start                    # serve the production Worker locally
```

## Reading

Paste or edit text, drop a file into the editor, or upload `.txt`, `.md`, `.srt`, or `.vtt`. Subtitle timestamps are stripped. Files are interpreted as UTF-8 plain text; Markdown remains literal. Export a local text copy before clearing browser data. Maximum input is 200,000 characters / 800 KB uploaded.

Voice mode uses `SpeechRecognition` or `webkitSpeechRecognition`, continuous interim transcripts, language-aware `Intl.Segmenter` tokenization, and local fuzzy sequence alignment. Desktop Google Chrome is recommended. Browser and OS speech services vary; selecting a language does not guarantee that the recognition provider supports it. The browser may send microphone audio to its speech service. Teleflow does not record audio or send your script to the remote backend.

Tracking tolerates insertions, small omissions, repetitions and spelling errors while staying anchored to the current reading position. A match must begin within two words of the cursor, or continue from recognized context behind it, with no more than two omitted script words between matches and three across the recent phrase. Reading a distant passage alone leaves the position unchanged. A continuous recognized phrase can still advance promptly across several lines. To move to another passage intentionally, click the desired word or use sentence navigation. Recognition cannot guarantee perfect tracking for every accent or recording environment.

The current phrase lights up in the text color, with soft fading around it. Surrounding sentences remain dim. There is no boxed word highlight. Off-script speech holds position; recent matching words are required to resume. The reading line stays at an adjustable 20–60% of the viewport. New lines scroll into place over 120 ms; words on the same line do not restart the animation. Reduced-motion preferences disable the animation. Auto-scroll advances at the selected words per minute. Completion pauses automatically. Mic timeouts restart automatically; permission, missing-device and unsupported-language errors stop with actionable messages. Transient service failures use bounded exponential backoff.

Shortcuts outside editable fields: **Space** play/pause, **←/→** word, **↑/↓** sentence, **Home** reset, **M** mirror, **F** clean view, **+/−** font size, **Esc** leave clean view or close dialog. In a detached display, **F** requests fullscreen. Mirror affects text only.

**Pop out** opens a separate reading window. Keep the studio open; the studio owns the microphone and playback clock. BroadcastChannel synchronizes the script, settings, countdown and position locally without uploading the text. Moving the display to another monitor uses the operating system’s normal window controls.

## Phone remote

The desktop creates a 12-hour session with separate random host and remote capabilities. Tokens are hashed before storage. The remote token is in the URL fragment and is never sent in URL logs or referrers. The phone sends authenticated JSON controls. The desktop executes them and immediately publishes their acknowledgement and resulting state. The phone waits for that acknowledgement before enabling the next control, so play/pause uses confirmed desktop state. Repeated command IDs are deduplicated, including retries after acknowledgement for one minute. The phone sees only control state and word counts. Polling waits 150 ms on the desktop and 200 ms on the phone between requests, plus network latency, with slower retries during outages and immediate checks when returning to the foreground or reconnecting.

Controls include play/pause, word/sentence navigation, restart, mode, speed, mirror and font size. Desktop state is authoritative. Controls are disabled while disconnected; unprocessed commands expire after 15 seconds. The host credential is retained in sessionStorage for refresh recovery. Closing the desktop stops execution. **End remote session** immediately revokes the link and removes the stored commands and session. Expired records are pruned when another session is created. Session creation is limited to 20/hour per hashed network address and 1,000 active sessions globally; queued commands are limited to 15/second per session.

On mobile browsers, keep the remote in the foreground. Background timers and screen wake locks are browser-controlled. On HTTP local networks, random IDs use cryptographic `getRandomValues`; production should always use HTTPS.

## Deploy

The source uses React + TypeScript, Vinext/Vite and a Cloudflare Worker with D1 for remote sessions. No WebSocket service or third-party realtime provider is required. The supplied starter includes UI dependencies, but Teleflow’s application imports only React, Lucide icons, QRCode and the database schema tooling. There is no application login or authentication provider.

### Sites

`.openai/hosting.json` declares the logical `DB` binding. The Sites pipeline publishes `dist/server/index.js`, client assets and generated Drizzle migrations, and provisions the actual D1 database. A private Sites preview has a platform access gate; deploy to public access (with owner approval) for anonymous phone access. This platform gate is separate from Teleflow and is absent when deploying the Worker directly.

### Standalone Cloudflare

1. Build with `npm run build`.
2. Create a D1 database with `npx wrangler d1 create teleflow`.
3. Copy `dist/server/wrangler.json` to a deployment-only config, preserve its generated Worker/assets fields, replace the placeholder database ID with the real ID, set the binding to `DB`, and give the Worker a unique name.
4. Apply the SQL files under `drizzle/` to the remote database in order, exactly once, using `wrangler d1 execute DB --remote --config <deployment-config> --file <migration.sql>`. Keep a migration ledger; do not replay already-applied migrations.
5. Publish using `wrangler deploy --config <deployment-config>`. Preserve absolute paths or resolve the `main` and `assets.directory` entries relative to the new config’s location. HTTPS is provided by the Worker URL.
6. Open the deployed URL, create a remote session and verify it from a separate phone browser.

Do not deploy only the client directory to static hosting: `/api/remote` needs the Worker and D1. Never commit Cloudflare credentials, local scripts or local database state. `.env.example` lists the optional development configuration.

## Validation record

See `TESTING.md` for performed automated and browser checks, and the live microphone limitations of the build environment.
