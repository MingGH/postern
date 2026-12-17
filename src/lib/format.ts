const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const

/**
 * Human-friendly file size with a deterministic number format (useful for SSR
 * and hydration parity). Uses binary units, as file managers do.
 */
export function formatBytes(bytes: number, locale: 'en' | 'zh' = 'en'): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${Math.round(bytes)} ${BYTE_UNITS[0]}`

  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024
    unit += 1
  }

  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
  const formatter = new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    minimumFractionDigits: digits > 0 ? 1 : 0,
    maximumFractionDigits: digits,
  })

  return `${formatter.format(value)} ${BYTE_UNITS[unit]}`
}

/** Suggested encrypted output filename. */
export function encryptedFileName(originalName: string): string {
  return `${originalName || 'file'}.age`
}

/** Suggested decrypted output filename. */
export function decryptedFileName(ciphertextName: string): string {
  if (ciphertextName.toLowerCase().endsWith('.age')) {
    const withoutExtension = ciphertextName.slice(0, -4)
    return withoutExtension || 'decrypted-file'
  }
  return `${ciphertextName || 'file'}.decrypted`
}

export function isAgeFileName(name: string): boolean {
  return name.toLowerCase().endsWith('.age')
}

/** age v1 files always begin with this exact ASCII line (including the LF). */
export const AGE_V1_MAGIC = 'age-encryption.org/v1\n'

/**
 * How much of a file we read to recognise sealed content and inspect its
 * header. A passphrase file's scrypt stanza must be the header's only recipient
 * stanza, so it always sits near the start; 64 KiB also covers large hybrid
 * recipient lines without reading the payload.
 */
export const AGE_HEADER_PREFIX_BYTES = 64 * 1024

/**
 * Highest scrypt work factor (`logN`) Waxwing will execute while decrypting.
 * 18 = 256 MiB, which keeps compatibility with age CLI's default passphrase
 * files while bounding the cost a hostile header can force before the tag is
 * authenticated. Waxwing's own encryptions use 17 (128 MiB).
 */
export const MAX_DECRYPT_SCRYPT_LOG_N = 18

/**
 * Detect sealed content by its magic bytes, never by the filename. Returns
 * false for files shorter than the magic or when the browser cannot read them.
 */
export async function hasAgeV1Magic(file: Blob): Promise<boolean> {
  if (file.size < AGE_V1_MAGIC.length) return false
  try {
    return (await file.slice(0, AGE_V1_MAGIC.length).text()) === AGE_V1_MAGIC
  } catch {
    return false
  }
}

/**
 * Return the largest scrypt `logN` declared in an age v1 header prefix, or
 * null when the prefix is not an age v1 file or has no numeric scrypt stanza.
 *
 * This is a pre-flight guard for decryption, not a full parser: it over-reads
 * any `-> scrypt <salt> <logN>` line near the start so a hostile header cannot
 * trigger a huge KDF before age authenticates the file key. Non-numeric or
 * missing values are left for `age-encryption` to reject as malformed.
 */
export function maxScryptWorkFactor(prefix: string): number | null {
  if (!prefix.startsWith(AGE_V1_MAGIC)) return null
  let max: number | null = null
  for (const match of prefix.matchAll(/^-> scrypt \S+ ([0-9]+)\r?$/gm)) {
    const value = Number(match[1])
    if (!Number.isSafeInteger(value)) return Number.POSITIVE_INFINITY
    if (max === null || value > max) max = value
  }
  return max
}

/** Clamp progress to a readable 0–100 integer. */
export function progressPercent(processed: number, total: number): number {
  if (!Number.isFinite(processed) || !Number.isFinite(total) || total <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((processed / total) * 100)))
}
