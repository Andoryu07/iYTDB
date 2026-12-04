import { describe, expect, it } from "vitest";
import { decryptJson, DecryptError, encryptJson, isEncryptedFile } from "../src/crypto";

describe("encryption", () => {
  it("round trips data and hides it", async () => {
    const value = { hello: "world", list: Array.from({ length: 200 }, (_, i) => ({ i, title: `Video ${i}` })) };
    const file = await encryptJson(value, "correct horse battery");
    expect(isEncryptedFile(file)).toBe(true);
    expect(file.data).not.toContain("Video");
    expect(atob(file.data)).not.toContain("Video");
    expect(await decryptJson(file, "correct horse battery")).toEqual(value);
  });

  it("uses a fresh salt and IV every time", async () => {
    const a = await encryptJson({ x: 1 }, "passphrase!");
    const b = await encryptJson({ x: 1 }, "passphrase!");
    expect(a.kdf.salt).not.toBe(b.kdf.salt);
    expect(a.cipher.iv).not.toBe(b.cipher.iv);
    expect(a.data).not.toBe(b.data);
  });

  it("rejects wrong passphrases, tampering and short passphrases", async () => {
    const file = await encryptJson({ secret: true }, "passphrase!");
    await expect(decryptJson(file, "wrong passphrase")).rejects.toBeInstanceOf(DecryptError);
    const bytes = atob(file.data);
    const tampered = { ...file, data: btoa(String.fromCharCode(bytes.charCodeAt(0) ^ 1) + bytes.slice(1)) };
    await expect(decryptJson(tampered, "passphrase!")).rejects.toBeInstanceOf(DecryptError);
    await expect(encryptJson({}, "short")).rejects.toThrow(/8 characters/);
  });
});
