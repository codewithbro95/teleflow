import { safeSettings, type Settings } from "./model.ts";

export type Workspace = { script: string; title: string; settings: Settings };
export const workspaceKey = "teleflow.workspace";

export function restoreWorkspace(raw: string | null): Workspace | null {
  if (raw === null) return null;
  const data = JSON.parse(raw);
  if (!data || typeof data.script !== "string" || data.script.length > 200000) {
    throw new Error("Invalid saved script");
  }
  return {
    script: data.script,
    title: typeof data.title === "string" ? data.title.slice(0, 100) : "",
    settings: safeSettings(data.settings),
  };
}

// Only dirty edits should write. An idle tab must never overwrite a newer script
// from another tab just because the user hides or closes it.
export function queueSave(
  workspace: Workspace,
  save: (key: string, value: string) => void,
  onResult: (ok: boolean) => void,
) {
  let pending = true;
  function flush() {
    if (!pending) return;
    clearTimeout(timer);
    try {
      save(workspaceKey, JSON.stringify(workspace));
      pending = false;
      onResult(true);
    } catch {
      onResult(false);
    }
  }
  const timer = setTimeout(flush, 350);
  return {
    flush,
    cancel: () => {
      pending = false;
      clearTimeout(timer);
    },
  };
}
