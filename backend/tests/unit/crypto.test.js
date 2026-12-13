import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import { encryptText, decryptText } from "../../src/utils/crypto.js";

describe("AES-256-GCM crypto utility", () => {
  const originalKey = process.env.ENCRYPTION_KEY;

  beforeEach(() => {
    process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.ENCRYPTION_KEY;
    } else {
      process.env.ENCRYPTION_KEY = originalKey;
    }
  });

  it("encrypts and decrypts text round-trip", () => {
    const secret = "whsec_super_secret_12345";
    const encrypted = encryptText(secret);

    expect(encrypted).not.toBe(secret);
    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptText(encrypted)).toBe(secret);
  });

  it("returns unique ciphertexts for the same plaintext (random IV)", () => {
    const text = "123456789012";
    expect(encryptText(text)).not.toBe(encryptText(text));
  });

  it("returns legacy plaintext values unchanged on decryptText", () => {
    expect(decryptText("whsec_legacy_plain")).toBe("whsec_legacy_plain");
  });

  it("no-ops encryptText when ENCRYPTION_KEY is unset", () => {
    delete process.env.ENCRYPTION_KEY;
    expect(encryptText("plain_value")).toBe("plain_value");
  });

  it("throws when ENCRYPTION_KEY has invalid length", () => {
    process.env.ENCRYPTION_KEY = "abcd";
    expect(() => encryptText("secret")).toThrow(/64-char hex/);
  });

  it("fails decryption when ciphertext is tampered with", () => {
    const encrypted = encryptText("sensitive");
    const [iv, tag, data] = encrypted.split(":");
    const tampered = `${iv}:${tag}:${data.slice(0, -1)}${data.endsWith("0") ? "1" : "0"}`;
    expect(() => decryptText(tampered)).toThrow();
  });
});
