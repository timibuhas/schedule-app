import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from "node:crypto";

/**
 * End-to-end encryption for "SMS Gateway for Android" (sms-gate.app), passphrase mode.
 * The same passphrase is set in the phone app; the cloud relay only ever sees ciphertext.
 *
 * Format (per docs.sms-gate.app/privacy/encryption):
 *   $aes-256-cbc/pbkdf2-sha1$i=<iterations>$<base64 salt>$<base64 ciphertext>
 * Key = PBKDF2-SHA1(passphrase, salt, iterations, 32 bytes); the 16-byte random salt is also the CBC IV.
 */
const ALGORITHM = "aes-256-cbc/pbkdf2-sha1";
// Within the range the docs recommend for broad Android compatibility (75k–150k).
export const ENCRYPTION_ITERATIONS = 100_000;

function deriveKey(passphrase: string, salt: Buffer, iterations: number): Buffer {
  return pbkdf2Sync(passphrase, salt, iterations, 32, "sha1");
}

export function encryptForGateway(value: string, passphrase: string, iterations = ENCRYPTION_ITERATIONS): string {
  const salt = randomBytes(16);
  const cipher = createCipheriv("aes-256-cbc", deriveKey(passphrase, salt, iterations), salt);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `$${ALGORITHM}$i=${iterations}$${salt.toString("base64")}$${data.toString("base64")}`;
}

/** The inverse, as the phone does it. Used to verify the format in tests. */
export function decryptFromGateway(encrypted: string, passphrase: string): string {
  const parts = encrypted.split("$");
  if (parts.length !== 5 || parts[0] !== "" || parts[1] !== ALGORITHM) throw new Error("Unsupported format");
  const iterations = Number(new URLSearchParams(parts[2]).get("i"));
  const salt = Buffer.from(parts[3], "base64");
  const decipher = createDecipheriv("aes-256-cbc", deriveKey(passphrase, salt, iterations), salt);
  return Buffer.concat([decipher.update(Buffer.from(parts[4], "base64")), decipher.final()]).toString("utf8");
}
