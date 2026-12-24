/** Turns the game's wordless values (src/game/text.ts, customer lines) into text. Pure functions. */
import type { Line } from '../game/customers'
import type { CookDetail, Message, Reason } from '../game/text'
import type { Dict } from './ko'

export function messageText(t: Dict, m: Message): string {
  switch (m.id) {
    case 'noCooking':
    case 'griddleFirst':
      return t.message[m.id](t.ingredients[m.ingredient].name)
    case 'poppedTop':
    case 'trashed':
      return t.message[m.id](m.points)
    default:
      return t.message[m.id]
  }
}

export function detailText(t: Dict, d: Exclude<CookDetail, { kind: 'missing' }>): string {
  switch (d.kind) {
    case 'toast':
    case 'fried':
      return t.cooked[d.kind][d.grade]
    case 'sided':
      return t.reason.sided(t.cooked.sided[d.front], t.cooked.sided[d.back])
    case 'egg':
      return t.reason.egg(t.cooked.egg[d.state], t.cooked.shape[d.shape])
  }
}

export function reasonText(t: Dict, r: Reason): string {
  switch (r.id) {
    case 'layersMissing':
    case 'layersWrong':
      return t.reason[r.id](r.count)
    case 'slow':
      return t.reason.slow(r.seconds)
    case 'cooking': {
      const layer = t.reason.layer(t.ingredients[r.ingredient].name, r.place)
      return r.detail.kind === 'missing' ? t.reason.missing(layer) : t.reason.cooking(layer, detailText(t, r.detail))
    }
    default:
      return t.reason[r.id]
  }
}

const at = (list: readonly string[], r: number) => list[Math.min(list.length - 1, Math.floor(r * list.length))]

export function lineText(t: Dict, l: Line): string {
  switch (l.group) {
    case 'order':
      return at(t.lines.order, l.r).replace('{menu}', t.recipes[l.recipeId])
    case 'score':
      return at(t.lines.score[l.key], l.r)
    case 'mistake':
      return at(t.lines.mistake[l.key], l.r)
    case 'timeout':
      return at(t.lines.timeout, l.r)
    case 'boss':
      return at(t.lines.boss[l.key], l.r)
  }
}

/** Players without a nickname are stored as "손님#1234": shown in the reader's language. */
export const nicknameText = (t: Dict, nickname: string) => {
  const guest = /^손님#(\d{4})$/.exec(nickname)
  return guest ? t.ranking.guest(guest[1]) : nickname
}
