"use client";
import { useRef, useState } from "react";
import {
  Captions,
  Clipboard,
  Clock3,
  Download,
  FileText,
  FlipHorizontal2,
  Gauge,
  Languages,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  Upload,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldTitle,
  FieldDescription,
} from "@/components/ui/field";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Choice, ModePicker, Range, Tool, timecode } from "./controls";
import { languages, type Settings } from "@/lib/model";
import { importScript } from "@/lib/import-script";

type Props = {
  title: string;
  script: string;
  words: number;
  settings: Settings;
  supported: boolean;
  edit: (script: string, title?: string) => void;
  error: (message: string) => void;
  change: (s: Partial<Settings>) => void;
  setMode: (mode: Settings["mode"]) => void;
  restore: () => void;
};
const countdownOptions = [
  ["0", "Off"],
  ["3", "3 sec"],
  ["5", "5 sec"],
  ["10", "10 sec"],
];
const fontOptions = [
  ["sans", "Geist Sans"],
  ["serif", "Georgia"],
  ["mono", "Geist Mono"],
  ["verdana", "Verdana"],
];
export function Inspector({
  title,
  script,
  words,
  settings,
  supported,
  edit,
  error,
  change,
  setMode,
  restore,
}: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<{
    script: string;
    title: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  async function replace(source?: File) {
    if (busy) return;
    setBusy(true);
    try {
      const incoming = source
        ? await importScript(source)
        : { text: await navigator.clipboard.readText(), title };
      if (!incoming.text.trim()) {
        error("Your clipboard has no text to paste.");
        return;
      }
      if (incoming.text.length > 200000) {
        error(
          "That text exceeds 200,000 characters. Split it into smaller scripts.",
        );
        return;
      }
      setBackup({ script, title });
      edit(incoming.text, incoming.title);
      error("");
    } catch (e) {
      error(
        source && e instanceof Error
          ? e.message
          : "Paste directly into the script editor with ⌘V or Ctrl+V.",
      );
    } finally {
      setBusy(false);
    }
  }
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([script], { type: "text/plain;charset=utf-8" }),
    );
    link.download = (title.trim() || "Teleflow script") + ".txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <Tabs defaultValue="script" className="inspector">
      <TabsList variant="line" aria-label="Studio panels">
        <TabsTrigger value="script">
          <FileText />
          Script
        </TabsTrigger>
        <TabsTrigger value="display">
          <SlidersHorizontal />
          Display
        </TabsTrigger>
      </TabsList>
      <TabsContent value="script" className="script-tab">
        <section
          className="editor-area"
          data-dragging={dragging}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("Files")) {
              e.preventDefault();
              setDragging(true);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null))
              setDragging(false);
          }}
          onDrop={(e) => {
            setDragging(false);
            if (e.dataTransfer.files.length) {
              e.preventDefault();
              void replace(e.dataTransfer.files[0]);
            }
          }}
        >
          <input
            ref={file}
            type="file"
            accept=".txt,.md,.srt,.vtt,text/plain,text/markdown"
            hidden
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) void replace(selected);
              e.target.value = "";
            }}
          />
          <div className="editor-actions">
            <Button
              size="sm"
              variant="outline"
              aria-label="Import script"
              disabled={busy}
              onClick={() => file.current?.click()}
            >
              <Upload data-icon="inline-start" />
              Import
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Paste script"
              disabled={busy}
              onClick={() => replace()}
            >
              <Clipboard data-icon="inline-start" />
              Paste
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Export script"
              disabled={!script}
              onClick={download}
            >
              <Download data-icon="inline-start" />
              Export
            </Button>
          </div>
          <div className="editor-box">
            <Textarea
              dir="auto"
              aria-label="Your script"
              value={script}
              readOnly={busy}
              spellCheck={false}
              placeholder="Write or paste your script here, or drop a .txt, .md, .srt or .vtt file."
              maxLength={200000}
              onChange={(e) => {
                setBackup(null);
                edit(e.target.value);
              }}
              onPaste={(e) => {
                const el = e.currentTarget;
                if (
                  script.length -
                    (el.selectionEnd - el.selectionStart) +
                    e.clipboardData.getData("text/plain").length >
                  200000
                ) {
                  e.preventDefault();
                  error(
                    "Paste would exceed 200,000 characters. Split the script first.",
                  );
                }
              }}
            />
            <div className="editor-meta">
              <span>
                {words.toLocaleString("en-US")} {words === 1 ? "word" : "words"}
              </span>
              {backup ? (
                <Tool
                  label="Undo script replacement"
                  size="icon-xs"
                  onClick={() => {
                    edit(backup.script, backup.title);
                    setBackup(null);
                  }}
                >
                  <Undo2 data-icon="inline-start" />
                </Tool>
              ) : null}
              <span>
                <Clock3 />
                {timecode(words, settings.speed)} est.
              </span>
            </div>
          </div>
        </section>
        <Separator />
        <FieldGroup className="prompt-options">
          <Field>
            <FieldTitle>Prompting mode</FieldTitle>
            <ModePicker mode={settings.mode} onMode={setMode} />
          </Field>
          {settings.mode === "auto" ? (
            <Range
              label="Reading speed"
              icon={<Gauge />}
              value={settings.speed}
              unit="wpm"
              min={30}
              max={300}
              onChange={(speed) => change({ speed })}
            />
          ) : (
            <>
              <Choice
                label="Language"
                icon={<Languages />}
                value={settings.language}
                options={languages}
                onChange={(language) => change({ language })}
              />
              <FieldDescription>
                {supported
                  ? "Your browser may send audio to its speech service."
                  : "Voice follow needs a supported browser. Use auto-scroll here."}
              </FieldDescription>
            </>
          )}
          <Choice
            label="Countdown"
            icon={<Timer />}
            value={String(settings.countdown)}
            options={countdownOptions}
            onChange={(s) => change({ countdown: Number(s) })}
          />
        </FieldGroup>
      </TabsContent>
      <TabsContent value="display" className="display-tab">
        <FieldGroup>
          <Choice
            label="Typeface"
            value={settings.font}
            options={fontOptions}
            onChange={(font) => change({ font })}
          />
          <Range
            label="Font size"
            value={settings.fontSize}
            unit="px"
            min={24}
            max={96}
            onChange={(fontSize) => change({ fontSize })}
          />
          <Range
            label="Text width"
            value={settings.width}
            unit="%"
            min={45}
            max={100}
            onChange={(width) => change({ width })}
          />
          <Range
            label="Reading position"
            value={settings.line}
            unit="%"
            min={20}
            max={60}
            onChange={(line) => change({ line })}
          />
          <Range
            label="Line spacing"
            value={settings.lineHeight}
            unit="×"
            min={1.2}
            max={2.2}
            step={0.05}
            onChange={(lineHeight) => change({ lineHeight })}
          />
          <Separator />
          <div className="palette">
            {(["background", "color", "highlight"] as const).map((key, i) => (
              <Field key={key}>
                <FieldLabel htmlFor={key}>
                  {["Background", "Text", "Cue"][i]}
                </FieldLabel>
                <input
                  type="color"
                  id={key}
                  value={settings[key]}
                  onChange={(e) => change({ [key]: e.target.value })}
                />
              </Field>
            ))}
          </div>
          <Separator />
          <Field orientation="horizontal">
            <FieldLabel htmlFor="mirror">
              <FlipHorizontal2 />
              Mirror display
            </FieldLabel>
            <Switch
              id="mirror"
              checked={settings.mirror}
              onCheckedChange={(mirror) => change({ mirror })}
            />
          </Field>
          <Field orientation="horizontal">
            <FieldLabel htmlFor="captions">
              <Captions />
              Show recognized speech
            </FieldLabel>
            <Switch
              id="captions"
              checked={settings.showRecognizedSpeech}
              onCheckedChange={(showRecognizedSpeech) =>
                change({ showRecognizedSpeech })
              }
            />
          </Field>
          <Button variant="outline" onClick={restore}>
            <RotateCcw data-icon="inline-start" />
            Restore default settings
          </Button>
        </FieldGroup>
      </TabsContent>
    </Tabs>
  );
}
