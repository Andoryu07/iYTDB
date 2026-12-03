/** Generates a reasonably unique id without depending on crypto.randomUUID availability. */
export function createId(prefix = ""): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return prefix + c.randomUUID();
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}${Date.now().toString(36)}-${rand}`;
}
