# Teleflow

A browser teleprompter with voice-following word tracking, adjustable auto-scroll, and a clean second-screen display. No product account is required. The app stores scripts and display preferences in your browser.

## Run locally

Node.js 22.13+ is required.

```sh
npm ci
npm run dev
```

Open `http://localhost:5173`. Run `npm test` for the automated browser-logic tests. Run `npm run build` to generate the static site in `out/`, then `npm run test:routes` to verify the exported pages, bundles and fonts.

## Studio

New workspaces start with a one-minute newsroom script at 140 words per minute. Choose **Auto-scroll** for steady playback or **Voice follow** for speech recognition. Existing scripts and preferences are restored from this browser. Use the pencil beside the title to rename a script. Import and clipboard replacement offer one-step undo until the next edit.

Click a word or drag the timeline to cue a passage. The time display is an estimate based on word position and the configured reading speed. Choose **Display** to change the reading position, type, colors, mirror, and optional speech captions. On small screens, **Script** opens the editor and display controls. **Present** hides studio controls and requests fullscreen where supported. Move the pointer or tap to reveal playback and exit controls.

## Reading

Paste or edit text, drop a file into the editor, or upload `.txt`, `.md`, `.srt`, or `.vtt`. Subtitle timestamps are stripped. Files are interpreted as UTF-8 plain text; Markdown remains literal. Export a local text copy before clearing browser data. Maximum input is 200,000 characters / 800 KB uploaded.

Voice mode uses `SpeechRecognition` or `webkitSpeechRecognition`, continuous interim transcripts, language-aware `Intl.Segmenter` tokenization, and local fuzzy sequence alignment. Desktop Google Chrome is recommended. Browser and OS speech services vary; selecting a language does not guarantee that the recognition provider supports it. The browser may send microphone audio to its speech service. Teleflow does not record audio or upload your script.

Tracking tolerates insertions, small omissions, repetitions and spelling errors while staying anchored to the current reading position. A match must begin within two words of the cursor, or continue from recognized context behind it, with no more than two omitted script words between matches and three across the recent phrase. Reading a distant passage alone leaves the position unchanged. A continuous recognized phrase can still advance promptly across several lines. To move to another passage intentionally, click the desired word or use sentence navigation. Recognition cannot guarantee perfect tracking for every accent or recording environment.

The current phrase lights up in the text color, with soft fading around it. Surrounding sentences remain dim. There is no boxed word highlight. Off-script speech holds position; recent matching words are required to resume. The reading line stays at an adjustable 20–60% of the viewport. New lines scroll into place over 120 ms; words on the same line do not restart the animation. Reduced-motion preferences disable the animation. Auto-scroll advances at the selected words per minute. Completion pauses automatically. Mic timeouts restart automatically; permission, missing-device and unsupported-language errors stop with actionable messages. Transient service failures use bounded exponential backoff.

Shortcuts outside editable fields: **Space** play/pause, **←/→** word, **↑/↓** sentence, **Home** reset, **M** mirror, **F** presentation view, **+/−** font size, **Esc** leave presentation view or close dialog. In a detached display, **F** requests fullscreen. Mirror affects text only.

**Pop out** opens a separate reading window. Keep the studio open; the studio owns the microphone and playback clock. BroadcastChannel synchronizes the script, settings, countdown and position locally without uploading the text. Moving the display to another monitor uses the operating system’s normal window controls.

## Phone remote

1. Open the deployed HTTPS studio on your computer. Connect the phone and computer to the same trusted Wi-Fi and allow local network access if asked.
2. Select **Phone remote**, then scan the studio code with your phone’s camera. Open the link in your browser.
3. On the computer, choose **Scan phone reply** and show the phone’s QR code to the webcam. Alternatively, copy the reply from the phone and select **Paste reply** on the computer. A shared clipboard works well.
4. Once connected, select **Done** and keep both tabs open. Use **Phone remote → Disconnect** to end control. Refreshing either page requires a new pairing.

The QR codes exchange WebRTC connection details, including temporary network addresses and certificate fingerprints. Keep them private. The studio link carries the invitation after the URL fragment marker so the web server never receives it. Camera frames are processed locally and the camera stops after scanning or leaving the scanner. The encrypted data channel carries controls, acknowledgements and playback status. Script text, speech, camera frames and microphone audio stay out of the channel.

There is no signaling server, STUN/TURN relay, database or API. Both devices must be able to reach each other directly. Guest Wi-Fi, client isolation, some VPNs and different networks can block pairing. If pairing fails, allow local network access, check the network and create a fresh code. A localhost QR link only works on that computer.

## Deploy to Vercel

1. In Vercel, choose **Add New → Project** and import `codewithbro95/teleflow`.
2. Keep the **Next.js** preset and default build settings, then click **Deploy**.

The build exports static files from `out/`. Teleflow needs no runtime server, API routes, database, or environment variables. On the deployed URL, click **Pop out** to open the reading display in a second window of the same browser.

## Validation record

See `TESTING.md` for performed automated and browser checks, and the live microphone limitations of the build environment.
