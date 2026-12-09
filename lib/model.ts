export const SAMPLE_TITLE = "Evening Briefing";
export const SAMPLE = `Good evening, and welcome to the Evening Briefing.

Tonight, we’re taking a closer look at how cities are changing after dark.

As the last commuters make their way home, a different kind of rush hour begins. From the first shift at the bakery to the final train out of the station, thousands of people are just starting their day.

Our team spent a night with the people who keep the city moving while the rest of us sleep.

We begin at the central market, where the first deliveries arrive just after midnight. By the time the sun comes up, most of the day’s work is already done.

Later in the program, we’ll hear from the designers turning old railway lines into public parks, and we’ll have the latest forecast for the weekend.

But first, let’s head down to the waterfront.`;
export const defaults = {
  mode: "auto" as "voice" | "auto",
  speed: 140,
  fontSize: 48,
  font: "sans",
  width: 84,
  line: 29,
  lineHeight: 1.36,
  mirror: false,
  showRecognizedSpeech: false,
  countdown: 3,
  language: "en-US",
  background: "#090a0d",
  color: "#fafafa",
  highlight: "#ffca45",
};
export type Settings = typeof defaults;
export type Snapshot = {
  playing: boolean;
  position: number;
  total: number;
  speed: number;
  mode: "voice" | "auto";
  mirror: boolean;
  fontSize: number;
  countdown: number;
  status: string;
};
export const languages = [
  ["en-US", "English (US)"],
  ["en-GB", "English (UK)"],
  ["pt-PT", "Português"],
  ["pt-BR", "Português (Brasil)"],
  ["es-ES", "Español"],
  ["fr-FR", "Français"],
  ["de-DE", "Deutsch"],
  ["it-IT", "Italiano"],
  ["nl-NL", "Nederlands"],
  ["pl-PL", "Polski"],
  ["sv-SE", "Svenska"],
  ["da-DK", "Dansk"],
  ["nb-NO", "Norsk"],
  ["ru-RU", "Русский"],
  ["uk-UA", "Українська"],
  ["ar-SA", "العربية"],
  ["hi-IN", "हिन्दी"],
  ["ja-JP", "日本語"],
  ["ko-KR", "한국어"],
  ["zh-CN", "中文"],
];
export function safeSettings(value: unknown): Settings {
  const s = { ...defaults };
  if (!value || typeof value !== "object") return s;
  const v = value as Record<string, unknown>;
  for (const [key, min, max] of [
    ["speed", 30, 300],
    ["fontSize", 24, 96],
    ["width", 45, 100],
    ["line", 20, 60],
    ["lineHeight", 1.2, 2.2],
    ["countdown", 0, 10],
  ] as const)
    if (typeof v[key] === "number" && Number.isFinite(v[key]))
      s[key] = Math.min(max, Math.max(min, v[key] as number));
  s.countdown = Math.round(s.countdown);
  if (v.mode === "auto" || v.mode === "voice") s.mode = v.mode;
  if (typeof v.mirror === "boolean") s.mirror = v.mirror;
  if (typeof v.showRecognizedSpeech === "boolean")
    s.showRecognizedSpeech = v.showRecognizedSpeech;
  if (["sans", "serif", "mono", "verdana"].includes(v.font as string))
    s.font = v.font as string;
  if (languages.some(([id]) => id === v.language))
    s.language = v.language as string;
  for (const key of ["background", "color", "highlight"] as const)
    if (typeof v[key] === "string" && /^#[0-9a-f]{6}$/i.test(v[key] as string))
      s[key] = v[key] as string;
  return s;
}
export const actions = [
  "play",
  "pause",
  "back",
  "forward",
  "previous",
  "next",
  "reset",
  "speed",
  "mirror",
  "fontSize",
  "mode",
] as const;
export type Action = (typeof actions)[number];
