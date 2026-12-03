import type { ExportFile } from "./transfer";

/**
 * window.postMessage protocol between the iYTDB app and the extension's
 * bridge script injected into the app's page. Both sides merge histories.
 */
export const APP_SOURCE = "iytdb-app";
export const EXTENSION_SOURCE = "iytdb-extension";

export type AppToExtension =
  | { source: typeof APP_SOURCE; type: "hello"; id: string }
  | { source: typeof APP_SOURCE; type: "sync"; id: string; data: ExportFile };

export type ExtensionToApp =
  | { source: typeof EXTENSION_SOURCE; type: "hello"; id: string; version: string }
  | { source: typeof EXTENSION_SOURCE; type: "sync-result"; id: string; data: ExportFile }
  | { source: typeof EXTENSION_SOURCE; type: "error"; id: string; message: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export function isAppMessage(v: unknown): v is AppToExtension {
  return isObj(v) && v.source === APP_SOURCE && typeof v.id === "string" && (v.type === "hello" || (v.type === "sync" && isObj(v.data)));
}

export function isExtensionMessage(v: unknown): v is ExtensionToApp {
  return isObj(v) && v.source === EXTENSION_SOURCE && typeof v.id === "string" && typeof v.type === "string";
}
