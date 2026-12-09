# Teleflow validation

## Remote and tracking fixes — 2026-10-09

- Confirmed the starting checkout was clean at `f7009d4`; all earlier edits were already committed before this work.
- Reproduced distant-passage jumps, stale context bridging an unread passage, and repeated interim text advancing through repeated phrases in automated regressions. Alignment now requires local entry and a continuous phrase, with bounded omissions. Dense, fast speech still advances across multiple lines.
- Found the remote pause/resume race: commands delivered together could stop recognition while leaving React's final `playing` value unchanged, so the playback effect never restarted it. Playback now resumes recognition directly and idempotently. Synthetic recognition tests continue at the next word through repeated pauses without moving backward, and reject late results from stopped sessions.
- Replaced per-word native smooth scrolling with a 120 ms animation that does not restart for words on the same line. Deterministic frame tests cover rapid updates, retargeting, reduced motion, and cleanup.
- Remote controls now wait for the desktop's acknowledgement and resulting state. Host polling immediately publishes applied commands; both endpoints recover on foreground/network events. Applied command IDs survive for one minute to deduplicate retries. No database schema migration is needed.
- Passed 30 Node tests, TypeScript checking, and the production Worker/client build. Extended live D1 integration tests pass for receipts, acknowledgement/state consistency, deduplication before and after acknowledgement, reconnect without replay, ordered pause/resume, authorization, validation, revocation, and script privacy.
- Local two-tab browser checks passed: remote sentence navigation, play/pause, four rapid pause/resume cycles (519–552 ms per full cycle on localhost), and continued playback from word 18 to completion. The reader aligned at 35.95% of its viewport with the reading line configured to 36%. These timings do not measure real phone/network latency.
- Live microphone audio, physical phone behavior, and production deployment remain unverified. The prior deployment URL is `https://teleflow-studio.codewithbro.chatgpt.site`; the current Sites connector returns `project not found` for the repository's project ID and lists no accessible Sites, so these changes have not been published.

## Previous validation — 2026-09-09

## Passed

- TypeScript check, ESLint, production Worker/client build.
- 15 Node tests covering word-by-word progression, skips, extra/repeated words, imperfect recognition, unrelated speech, forward recovery, interim revisions, a 250-word continuous utterance, Portuguese/Japanese segmentation, sentence boundaries, recognition restart, pause cleanup, permission errors, stale recognition results, text/subtitle import, and rejected files.
- Live D1 integration checks: session creation, host/remote role separation, incorrect token denial, command-ID deduplication, acknowledgements, desktop-to-remote state, invalid speed rejection, session revocation, and absence of script text in remote state.
- Local migration command checked against the applied-migration ledger without replaying schema migrations.
- Browser: edited script, persisted workspace restored after reload, switched to auto-scroll, started and paused playback, advanced a sentence, and observed word counts/progress changing.
- Browser: measured the active word at 36.09% of the reading viewport after navigation (configured 36%).
- Browser: created a QR session and opened its exact link in another browser tab; observed connected status and matching word counts.
- Browser: remote word navigation, start, pause, and mirror reached the desktop; mirrored reader class and remote state agreed.
- Browser: detached display route received script text through BroadcastChannel and rendered the clean reading surface.
- WebMCP: registered schema inspected; valid next-sentence command updated the UI; invalid action rejected without corrupting state.
- Desktop studio and remote visual layouts inspected.

## Environment-limited checks

These are not claimed as passed:

- Live microphone speech: started voice mode in the embedded browser, which remained at “Connecting microphone…”. No real spoken audio was recognized. Transcript alignment and microphone lifecycle are tested through the same production modules using synthetic recognition events, not a real microphone. A real desktop Chrome recording rehearsal is still required to verify acoustic/recognition performance.
- Native pop-out creation: the embedded browser did not expose the requested popup as a controllable tab. The detached display URL was opened separately and its real BroadcastChannel synchronization was verified. Moving a native window onto a physical second monitor was not tested.
- File chooser: browser automation timed out waiting for its native file chooser. The actual File.text import implementation is covered by automated tests, but native chooser selection was not completed.
- Physical phone QR scanning, touchscreen behavior, native fullscreen, and all keyboard shortcuts were not verified on hardware. The second-browser remote workflow was tested. The browser's viewport override did not change its reported width, so a true mobile viewport visual pass is still outstanding.

## Before a public launch

Use desktop Chrome on HTTPS (or localhost), allow a microphone, read the sample aloud, pause/resume, skip a phrase, improvise briefly and return. Run a 20-minute rehearsal to exercise provider timeouts. Verify denied permission recovery. Open the display window on a second monitor, enable mirror and fullscreen. Scan the QR code with a real phone on Wi-Fi and exercise navigation, speed and reconnect after locking/unlocking the phone. Check file upload and shortcuts outside the editor.

The app has no login. A private Sites preview has a hosting-layer gate; use an approved public deployment or standalone Worker for anonymous access.

## Reading follow-up

18 automated tests pass, including new regressions for off-script speech containing overlapping words, cumulative interim transcripts, and returning to the script. Replaced boxed word highlighting with a fading phrase spotlight inside the current sentence. Live microphone verification remains environment-limited as described above.
