"use client";
import { Keyboard } from "lucide-react";
import {
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";

export function Shortcuts() {
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          <Keyboard />
          Keyboard shortcuts
        </DialogTitle>
        <DialogDescription>
          Use these controls outside the editor.
        </DialogDescription>
      </DialogHeader>
      <dl className="shortcuts">
        {[
          ["Space", "Play or pause"],
          ["← / →", "Previous or next word"],
          ["↑ / ↓", "Previous or next sentence"],
          ["Home", "Restart script"],
          ["M", "Mirror display"],
          ["F", "Toggle presentation view"],
          ["+ / −", "Adjust font size"],
          ["Esc", "Close dialog or exit presentation"],
        ].map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>
              <Kbd>{key}</Kbd>
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
