import "server-only";
import { createHash, randomInt } from "crypto";

// No 0/O, 1/I/L, so codes are easy to read out over the phone.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const SETUP_CODE_DAYS = 7;

export function newSetupCode() {
  const raw = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  const code = raw.slice(0, 4) + "-" + raw.slice(4);
  return {
    code,
    hash: hashSetupCode(code),
    expiresAt: new Date(Date.now() + SETUP_CODE_DAYS * 86_400_000).toISOString(),
  };
}

export const hashSetupCode = (code: string) =>
  createHash("sha256").update(code.toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");
