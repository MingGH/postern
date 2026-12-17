import { describe, expect, it } from 'vitest'
import { buildIdentityFile } from './download'
import {
  AGE_V1_MAGIC,
  decryptedFileName,
  encryptedFileName,
  formatBytes,
  hasAgeV1Magic,
  isAgeFileName,
  maxScryptWorkFactor,
  progressPercent,
} from './format'

describe('formatBytes', () => {
  it('formats bytes, kilobytes and megabytes in binary units', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(100 * 1024)).toBe('100 KB')
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB')
    expect(formatBytes(10 * 1024 * 1024)).toBe('10.0 MB')
  })

  it('is defensive for invalid inputs', () => {
    expect(formatBytes(-1)).toBe('—')
    expect(formatBytes(Number.NaN)).toBe('—')
    expect(formatBytes(Number.POSITIVE_INFINITY)).toBe('—')
  })
})

describe('file name helpers', () => {
  it('adds an .age suffix when encrypting', () => {
    expect(encryptedFileName('report.pdf')).toBe('report.pdf.age')
    expect(encryptedFileName('')).toBe('file.age')
  })

  it('removes only the final .age suffix when decrypting', () => {
    expect(decryptedFileName('report.pdf.age')).toBe('report.pdf')
    expect(decryptedFileName('report.AGE')).toBe('report')
    expect(decryptedFileName('renamed-download')).toBe('renamed-download.decrypted')
    expect(decryptedFileName('.age')).toBe('decrypted-file')
  })

  it('recognises the age extension case-insensitively', () => {
    expect(isAgeFileName('notes.txt.age')).toBe(true)
    expect(isAgeFileName('NOTES.AGE')).toBe(true)
    expect(isAgeFileName('notes.txt')).toBe(false)
  })
})

describe('age v1 content detection', () => {
  it('recognises sealed content by magic bytes, regardless of filename', async () => {
    const encrypted = new File([`${AGE_V1_MAGIC}-> scrypt dummy 17\n`], 'notes.txt')
    expect(await hasAgeV1Magic(encrypted)).toBe(true)

    const plainFileWithAgeName = new File(['just plain text'], 'archive.age', { type: 'text/plain' })
    expect(await hasAgeV1Magic(plainFileWithAgeName)).toBe(false)
    expect(await hasAgeV1Magic(new File([], 'empty.age'))).toBe(false)
    expect(await hasAgeV1Magic(new File(['age-encryption.org/v2\n'], 'old.age'))).toBe(false)
  })
})

describe('maxScryptWorkFactor pre-check', () => {
  const prefix = (value: string | number) =>
    `${AGE_V1_MAGIC}-> scrypt AAAAAAAAAAAAAAAAAAAAAA ${value}\n`

  it('reads the declared scrypt work factor', () => {
    expect(maxScryptWorkFactor(prefix(17))).toBe(17)
    expect(maxScryptWorkFactor(prefix(18))).toBe(18)
    expect(maxScryptWorkFactor(prefix(19))).toBe(19)
    expect(maxScryptWorkFactor(prefix(20))).toBe(20)
    expect(maxScryptWorkFactor(prefix('999999999999999999999999'))).toBe(Number.POSITIVE_INFINITY)
  })

  it('returns null for non-age or non-scrypt headers', () => {
    expect(maxScryptWorkFactor('not an age file')).toBeNull()
    expect(maxScryptWorkFactor(`${AGE_V1_MAGIC}-> X25519 abc\n`)).toBeNull()
    expect(maxScryptWorkFactor(`${AGE_V1_MAGIC}-> scrypt AAAAAAAAAAAAAAAAAAAAAA nope\n`)).toBeNull()
  })
})

describe('progressPercent', () => {
  it('clamps to a whole percentage between 0 and 100', () => {
    expect(progressPercent(0, 100)).toBe(0)
    expect(progressPercent(49.6, 100)).toBe(50)
    expect(progressPercent(100, 100)).toBe(100)
    expect(progressPercent(200, 100)).toBe(100)
    expect(progressPercent(10, 0)).toBe(0)
  })
})

describe('buildIdentityFile', () => {
  it('keeps the identity line machine-readable and adds a human warning', () => {
    const identity = 'AGE-SECRET-KEY-PQ-1EXAMPLE'
    const output = buildIdentityFile({
      identity,
      recipient: 'age1pq1EXAMPLE',
      createdAt: new Date('2026-12-16T10:00:00Z'),
    })
    const lines = output.trim().split('\n')
    expect(lines.some((line) => line === identity)).toBe(true)
    expect(output).toContain('# KEEP THIS FILE SECRET.')
    expect(output).toContain('# Created: 2026-12-16')
    expect(output).toContain('# Public key: age1pq1EXAMPLE')
    expect(output.endsWith('\n')).toBe(true)
  })
})
