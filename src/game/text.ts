/**
 * What the game wants to say, without words: the reducer, the judge and the customers return these
 * plain values, and src/i18n turns them into a sentence in the language in use. So the language can
 * change in the middle of a shift, and scoring never depends on a text.
 */
import type { EggState, Grade, ShapeGrade } from './cooking'
import type { IngredientId } from './ingredients'

/** The short pop-up message after a refused or costly action. */
export type Message =
  | { id: 'eggNotSet' | 'whiteNotSet' | 'griddleFull' }
  | { id: 'noCooking' | 'griddleFirst'; ingredient: IngredientId }
  | { id: 'poppedTop' | 'trashed'; points: number }

/** Which occurrence of an ingredient in the recipe (null: there is only one). */
export type LayerPlace = 'bottom' | 'top' | number | null

/** How one cooked layer turned out. */
export type CookDetail =
  | { kind: 'missing' }
  | { kind: 'toast' | 'fried'; grade: Grade }
  | { kind: 'sided'; front: Grade; back: Grade }
  | { kind: 'egg'; state: EggState; shape: ShapeGrade }

/** The one line under an order's score. */
export type Reason =
  | { id: 'none' | 'notServed' | 'notReached' }
  | { id: 'layersMissing' | 'layersWrong'; count: number }
  | { id: 'cooking'; ingredient: IngredientId; place: LayerPlace; detail: CookDetail }
  | { id: 'slow'; seconds: number }

/** Why a request to the ranking (or a nickname) was refused. */
export const ERROR_CODES = [
  'nicknameLength',
  'nicknameChars',
  'nicknameBlocked',
  'nicknameMissing',
  'badRequest',
  'badOrders',
  'lowOrder',
  'badTime',
  'tooFast',
  'badTrashed',
  'badVersion',
  'oldVersion',
  'notReady',
  'rateLimited',
  'postOnly',
  'offline',
] as const
export type ErrorCode = (typeof ERROR_CODES)[number]
export const isErrorCode = (v: unknown): v is ErrorCode => ERROR_CODES.some((c) => c === v)
