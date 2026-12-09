import type { Action, Snapshot } from "./model";
export type RemoteSession = {
  id: string;
  host: string;
  remote: string;
  expires: number;
};
type Identity = { id: string; token: string };
export function remoteRequest(
  body: {
    type: "create";
    state: Snapshot;
  },
  signal?: AbortSignal,
): Promise<RemoteSession>;
export function remoteRequest(
  body: Identity & { type: "host"; state: Snapshot; ack: number },
  signal?: AbortSignal,
): Promise<{
  commands: Array<{ sequence: number; action: Action; value: string }>;
  connected: boolean;
  ack: number;
}>;
export function remoteRequest(
  body: Identity & { type: "poll" },
  signal?: AbortSignal,
): Promise<{ state: Snapshot; online: boolean; ack: number }>;
export function remoteRequest(
  body: Identity & {
    type: "command";
    commandId: string;
    action: Action;
    value?: unknown;
  },
  signal?: AbortSignal,
): Promise<{ ok: boolean; sequence: number }>;
export function remoteRequest(
  body: Identity & { type: "close" },
  signal?: AbortSignal,
): Promise<{ ok: boolean }>;
export async function remoteRequest(
  body: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  const response = await fetch("/api/remote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
      : AbortSignal.timeout(8000),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      data && typeof data === "object" && "error" in data
        ? String(data.error)
        : "Remote connection failed",
    );
  return data;
}
