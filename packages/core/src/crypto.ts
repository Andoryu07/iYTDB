/**
 * End-to-end encryption for backups and sync: AES-256-GCM with a key derived
 * from your passphrase (PBKDF2-SHA-256). Data is gzip-compressed first when the
 * platform supports it. Only the encrypted result ever leaves the device.
 */

export const ENCRYPTED_FORMAT = "iytdb-encrypted";
const ITERATIONS = 310_000;

export interface EncryptedFile {
  format: typeof ENCRYPTED_FORMAT;
  version: 1;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  cipher: { name: "AES-GCM"; iv: string };
  compression: "gzip" | "none";
  data: string;
  createdAt: number;
}

export class DecryptError extends Error {
  override name = "DecryptError";
}

const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error("Encryption isn't available in this browser");
  return s;
};

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const result = new Response(stream.readable).arrayBuffer();
  const writer = stream.writable.getWriter();
  await writer.write(bytes as BufferSource);
  await writer.close();
  return new Uint8Array(await result);
}

const canCompress = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = await subtle().importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export function isEncryptedFile(v: unknown): v is EncryptedFile {
  return typeof v === "object" && v !== null && (v as EncryptedFile).format === ENCRYPTED_FORMAT;
}

/** Encrypts any JSON value with the passphrase. */
export async function encryptJson(value: unknown, passphrase: string, now = Date.now()): Promise<EncryptedFile> {
  if (passphrase.length < 8) throw new Error("Use a passphrase of at least 8 characters");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  let plain: Uint8Array = new TextEncoder().encode(JSON.stringify(value));
  const compression = canCompress() ? "gzip" : "none";
  if (compression === "gzip") plain = await pipe(plain, new CompressionStream("gzip"));
  const cipher = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, plain as BufferSource));
  return {
    format: ENCRYPTED_FORMAT,
    version: 1,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations: ITERATIONS, salt: toBase64(salt) },
    cipher: { name: "AES-GCM", iv: toBase64(iv) },
    compression,
    data: toBase64(cipher),
    createdAt: now,
  };
}

/** Decrypts a file made by encryptJson; a wrong passphrase throws DecryptError. */
export async function decryptJson(file: EncryptedFile, passphrase: string): Promise<unknown> {
  if (!isEncryptedFile(file) || file.version !== 1) throw new DecryptError("This isn't an iYTDB encrypted file");
  const key = await deriveKey(passphrase, fromBase64(file.kdf.salt), file.kdf.iterations);
  let plain: Uint8Array;
  try {
    plain = new Uint8Array(
      await subtle().decrypt({ name: "AES-GCM", iv: fromBase64(file.cipher.iv) as BufferSource }, key, fromBase64(file.data) as BufferSource),
    );
  } catch {
    throw new DecryptError("Wrong passphrase, or the file was changed");
  }
  if (file.compression === "gzip") plain = await pipe(plain, new DecompressionStream("gzip"));
  return JSON.parse(new TextDecoder().decode(plain));
}
