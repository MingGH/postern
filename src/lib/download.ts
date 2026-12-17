import { SITE } from '../config'

/** Trigger a browser download for a Blob, then release its object URL. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // Give the browser a moment to read the blob before reclaiming the URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

/** Trigger a download for a URL that the caller owns (e.g. a preview URL). */
export function downloadFromUrl(url: string, fileName: string): void {
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

export interface IdentityFileInput {
  identity: string
  recipient?: string
  createdAt?: Date
}

/**
 * Build a plain-text identity file that is understandable to humans and to
 * age-style tooling (comments plus the identity line).
 */
export function buildIdentityFile({ identity, recipient, createdAt = new Date() }: IdentityFileInput): string {
  const date = createdAt.toISOString().slice(0, 10)
  const lines = [
    '# Waxwing hybrid identity key',
    '# KEEP THIS FILE SECRET.',
    '# Anyone with this key can open files sealed to the public key below.',
    `# Created: ${date}`,
    `# More: ${SITE.siteUrl}/`,
  ]
  if (recipient) lines.push(`# Public key: ${recipient}`)
  lines.push('', identity.trim(), '')
  return lines.join('\n')
}

export function identityFileName(): string {
  return 'waxwing-identity.txt'
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the legacy path when the Clipboard API is unavailable or denied.
  }

  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  area.style.pointerEvents = 'none'
  try {
    document.body.appendChild(area)
    area.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    // Never leave a secret sitting in a detached/hidden textarea, even if
    // execCommand throws.
    area.remove()
  }
}
