import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseAst } from 'vite'
import { en } from './en'
import before from './ko.before.json'
import { ko } from './ko'
import { decideLang, searchWithLang } from './lang'
import { headTags, LANGS, META } from './meta'
import { nicknameText, reasonText } from './text'
import { RANKING } from '../game/ranking'
import { RECIPES } from '../game/recipes'
import { ERROR_CODES } from '../game/text'

const root = new URL('../../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')
const HANGUL = /[가-힣]/

/** Every string, template piece and JSX text with Hangul in a source file (comments do not count). */
function koreanIn(path: string): string[] {
  const found: string[] = []
  const add = (s: string) => HANGUL.test(s) && found.push(s.trim())
  const walk = (n: unknown): void => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(walk)
    const node = n as { type?: string; value?: unknown; regex?: { pattern: string } }
    if (node.type === 'Literal' && node.regex) add(node.regex.pattern)
    else if (node.type === 'Literal' && typeof node.value === 'string') add(node.value)
    else if (node.type === 'TemplateElement') add((node.value as { cooked: string }).cooked)
    else if (node.type === 'JSXText') add(node.value as string)
    for (const [k, v] of Object.entries(n)) if (k !== 'type') walk(v)
  }
  walk(parseAst(read(path), { lang: path.endsWith('x') ? 'tsx' : 'ts' }))
  return found
}

const sources = (dir: string): string[] =>
  readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(`${dir}${e.name}/`) : /\.tsx?$/.test(e.name) && !/\.test\.ts$/.test(e.name) ? [dir + e.name] : [],
  )

/** Same keys, same kinds, same list lengths, same number of parameters; returns where they differ. */
function differences(a: unknown, b: unknown, path = ''): string[] {
  const kind = (v: unknown) => (Array.isArray(v) ? `list of ${v.length}` : typeof v === 'function' ? `function of ${v.length}` : typeof v)
  if (kind(a) !== kind(b)) return [`${path}: ${kind(a)} / ${kind(b)}`]
  if (typeof a !== 'object' || !a || !b) return []
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>]
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap((k) => differences(x[k], y[k], path ? `${path}.${k}` : k))
}

const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : typeof v === 'object' && v ? Object.values(v).flatMap(strings) : []

describe('dictionaries', () => {
  it('ko and en have exactly the same keys', () => {
    expect(differences(ko, en)).toEqual([])
    expect(differences(META.ko, META.en)).toEqual([])
  })

  it('no empty text, and no Korean or middle dot left in English', () => {
    for (const s of [...strings(ko), ...strings(en)]) expect(s.trim()).not.toBe('')
    expect([...koreanIn('src/i18n/en.ts'), ...strings(META.en).filter((s) => HANGUL.test(s))]).toEqual([])
    expect(read('src/i18n/en.ts')).not.toContain('·')
  })

  it('every recipe and error code has a text; the nickname rule matches the numbers in the text', () => {
    for (const t of [ko, en]) {
      expect(Object.keys(t.recipes).sort()).toEqual(RECIPES.map((r) => r.id).sort())
      expect(Object.keys(t.errors).sort()).toEqual([...ERROR_CODES].sort())
      const { min, max } = RANKING.nickname
      for (const s of [t.errors.nicknameLength, t.ranking.rules]) expect(s).toMatch(new RegExp(`${min}[~–]${max}`))
    }
  })
})

describe('Korean wording is unchanged', () => {
  // ko.before.json: every Korean text in src/, functions/ and index.html before they moved to ko.ts
  const NEW = ['설정', '언어']
  // removed because nothing displayed them (unused result fields, an unused particle, a check on the text itself)
  const NEVER_SHOWN = ['없음', '완벽해요!', '맛있어요', '조금 아쉬워요', '다시 도전!', '이', '가', '· 네모']
  // was a template with the two numbers filled in: `닉네임은 ${min}~${max}자로 써 주세요`
  const pieces = (s: string) => (s === '닉네임은 2~10자로 써 주세요' ? ['닉네임은', '자로 써 주세요'] : [s])
  it('the texts in ko.ts are the ones from before, character for character', () => {
    const now = [...koreanIn('src/i18n/ko.ts'), ...koreanIn('src/i18n/meta.ts').map((s) => s.replace(/^아삭 토스트: /, ''))]
    const kept = before.filter((s) => !NEVER_SHOWN.includes(s))
    expect([...new Set(now.flatMap(pieces))].sort()).toEqual([...kept, ...NEW].sort())
  })

  it('no Korean text is left outside the dictionaries', () => {
    const allowed = ['src/i18n/ko.ts', 'src/i18n/meta.ts', 'src/i18n/text.ts', 'src/game/ranking.ts'] // the last two: "손님#1234", word filter
    const left = [...sources('src/'), ...sources('functions/')].filter((f) => !allowed.includes(f) && koreanIn(f).length > 0)
    expect(left).toEqual([])
    for (const f of ['index.html', 'src/index.css']) expect(read(f).replace(/\/\*[\s\S]*?\*\//g, ''), f).not.toMatch(HANGUL)
  })
})

describe('language choice', () => {
  it('address, then the saved choice, then the browser (Korean or else English)', () => {
    expect(decideLang('?lang=en', 'ko', 'ko-KR')).toBe('en')
    expect(decideLang('?dev&lang=ko', 'en', 'en-US')).toBe('ko')
    expect(decideLang('', 'ko', 'en-US')).toBe('ko')
    expect(decideLang('?lang=fr', 'en', 'ko')).toBe('en')
    expect(decideLang('?lang=fr', 'xx', 'ko-KR')).toBe('ko')
    for (const b of ['en-US', 'ja', 'kok-IN', '', undefined]) expect(decideLang('', null, b), b).toBe('en')
  })

  it('switching keeps an address with ?lang in step and leaves the others alone', () => {
    expect(searchWithLang('?dev&lang=en&x=1', 'ko')).toBe('?dev&lang=ko&x=1')
    expect(searchWithLang('?dev', 'ko')).toBeNull()
  })
})

describe('page head', () => {
  it('every language-dependent tag exists once in index.html, with the Korean value filled in at build time', () => {
    const html = read('index.html')
    for (const l of LANGS)
      for (const t of headTags(l)) {
        const [, tag, attr, name] = /^(\w+)\[(\w+)="([^"]+)"\]$/.exec(t.selector)!
        expect(html.match(new RegExp(`<${tag} ${attr}="${name}" ${t.attr}="`, 'g')), t.selector).toHaveLength(1)
        expect(t.value).not.toBe('')
      }
  })
})

describe('shared ranking', () => {
  it('guest names are shown in the reader language; typed names as they are', () => {
    expect(nicknameText(ko, '손님#1234')).toBe('손님#1234')
    expect(nicknameText(en, '손님#1234')).toBe('Guest#1234')
    expect(nicknameText(en, '토스트왕')).toBe('토스트왕')
  })
  it('the same result reads in either language', () => {
    const r = { id: 'cooking', ingredient: 'bread', place: 'bottom', detail: { kind: 'toast', grade: 'burnt' } } as const
    expect(reasonText(ko, r)).toBe('식빵 (아래): 탐')
    expect(reasonText(en, r)).toBe('Bread (bottom): burnt')
  })
})
