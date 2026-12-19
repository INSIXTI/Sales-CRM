/** Small helpers for reading FormData into the shapes the database expects. */

export const str = (fd: FormData, key: string): string | null => {
  const v = fd.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
};

export const int = (fd: FormData, key: string): number | null => {
  const v = str(fd, key);
  if (v == null) return null;
  const n = Number(v.replace(/[,\s₹]/g, ""));
  return Number.isFinite(n) ? Math.round(n) : null;
};

export const num = (fd: FormData, key: string): number | null => {
  const v = str(fd, key);
  if (v == null) return null;
  const n = Number(v.replace(/[,\s₹]/g, ""));
  return Number.isFinite(n) ? n : null;
};

export const bool = (fd: FormData, key: string): boolean | null => {
  const v = str(fd, key);
  if (v == null) return null;
  return v === "true" || v === "on" || v === "yes";
};

export const all = (fd: FormData, key: string): string[] =>
  fd.getAll(key).filter((v): v is string => typeof v === "string" && v.trim() !== "");

/** Accepts "53K", "1.2M", "53,200". */
export const followers = (fd: FormData, key: string): number | null => {
  const v = str(fd, key);
  if (v == null) return null;
  const m = v.replace(/[,\s]/g, "").match(/^(\d+(?:\.\d+)?)([kKmM]?)$/);
  if (!m) return null;
  const mult = m[2].toLowerCase() === "k" ? 1_000 : m[2].toLowerCase() === "m" ? 1_000_000 : 1;
  return Math.round(parseFloat(m[1]) * mult);
};
