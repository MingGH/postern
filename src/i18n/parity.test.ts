import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import en from './en'
import zh from './zh'

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

function flatten(value: unknown, prefix = ''): Map<string, unknown> {
  const result = new Map<string, unknown>()
  if (Array.isArray(value)) {
    result.set(`${prefix}::array`, value.length)
    value.forEach((entry, index) => {
      for (const [key, leaf] of flatten(entry, `${prefix}[${index}]`)) result.set(key, leaf)
    })
    return result
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key
      if (child && typeof child === 'object') {
        for (const [nestedKey, leaf] of flatten(child, path)) result.set(nestedKey, leaf)
      } else {
        result.set(path, child)
      }
    }
    return result
  }
  result.set(prefix, value)
  return result
}

function placeholders(value: unknown): string[] {
  if (typeof value !== 'string') return []
  return [...value.matchAll(/{{\s*([\w-]+)\s*}}/g)].map((match) => match[1]).sort()
}

const enLeaves = flatten(en)
const zhLeaves = flatten(zh)

function loadGraph(locale: 'en' | 'zh'): { '@graph': Record<string, unknown>[] } {
  return JSON.parse(
    readFileSync(fileURLToPath(new URL(`../seo/jsonld-${locale}.json`, import.meta.url)), 'utf8'),
  ) as { '@graph': Record<string, unknown>[] }
}

describe('translation dictionaries', () => {
  it('have the same key structure and array lengths', () => {
    expect([...enLeaves.keys()].sort()).toEqual([...zhLeaves.keys()].sort())
    for (const [path, value] of enLeaves) {
      if (path.endsWith('::array')) {
        expect(zhLeaves.get(path), path).toBe(value)
      } else {
        expect(typeof zhLeaves.get(path), path).toBe(typeof value)
      }
    }
  })

  it('have non-empty strings and matching interpolation placeholders', () => {
    for (const [path, value] of enLeaves) {
      if (typeof value !== 'string') continue
      expect(value.trim().length, `en ${path}`).toBeGreaterThan(0)
      expect(String(zhLeaves.get(path)).trim().length, `zh ${path}`).toBeGreaterThan(0)
      expect(placeholders(zhLeaves.get(path)), path).toEqual(placeholders(value))
    }
  })

  it('keep the Chinese language switch pointing at English', () => {
    expect(en.nav.switchLanguage).toBe('中文')
    expect(zh.nav.switchLanguage).toBe('English')
  })
})

describe('JSON-LD source files', () => {
  const expectedTypes = ['Organization', 'WebSite', 'SoftwareApplication', 'WebPage', 'HowTo', 'FAQPage']

  for (const locale of ['en', 'zh'] as const) {
    const translations = locale === 'en' ? en : zh
    const graph = loadGraph(locale)['@graph']
    const types = graph.map((node) => node['@type'])

    it(`${locale}: contains the expected entity graph`, () => {
      expect(types).toContain('Organization')
      expect(types).toContain('WebSite')
      expect(types).toContain('SoftwareApplication')
      expect(types).toContain('WebPage')
      expect(types).toContain('HowTo')
      expect(types).toContain('FAQPage')
      expect(new Set(types).size).toBe(graph.length)
      expect(types).toHaveLength(expectedTypes.length)
    })

    it(`${locale}: FAQ and HowTo mirror the visible copy exactly`, () => {
      const faq = graph.find((node) => node['@type'] === 'FAQPage') as {
        mainEntity: { name: string; acceptedAnswer: { text: string } }[]
      }
      const howTo = graph.find((node) => node['@type'] === 'HowTo') as {
        step: { name: string; text: string }[]
      }
      expect(faq.mainEntity.map((item) => item.name)).toEqual(translations.faq.items.map((item) => item.question))
      expect(faq.mainEntity.map((item) => item.acceptedAnswer.text)).toEqual(
        translations.faq.items.map((item) => item.answer),
      )
      expect(howTo.step.map((item) => item.name)).toEqual(translations.how.steps.map((item) => item.title))
      expect(howTo.step.map((item) => item.text)).toEqual(translations.how.steps.map((item) => item.body))
    })

    it(`${locale}: has no fabricated ratings or prices`, () => {
      const software = graph.find((node) => node['@type'] === 'SoftwareApplication') as Json
      expect(software).toBeTruthy()
      expect(JSON.stringify(software)).not.toMatch(/aggregateRating|reviewCount|"review"/i)
      expect(JSON.stringify(software)).toMatch(/"price":"0"/)
    })
  }
})
