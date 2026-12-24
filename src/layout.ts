/**
 * Share of the screen height kept free at the top for the order ticket.
 * Only portrait screens reserve it: on landscape the ticket sits over the back wall.
 * It ramps in with how "portrait" the screen is (aspect 1 → 0, aspect ≤ 0.45 → full).
 */
export const ORDER_UI_MAX_FRACTION = 0.2

export function portraitAmount(aspect: number): number {
  return Math.min(Math.max((1 - aspect) / 0.55, 0), 1)
}

export function orderUiFraction(aspect: number): number {
  return ORDER_UI_MAX_FRACTION * portraitAmount(aspect)
}

/** Portrait: share of the screen height kept free at the bottom for the hint + action buttons. */
export const ACTION_BAR_MAX_FRACTION = 0.16

export function actionBarFraction(aspect: number): number {
  return ACTION_BAR_MAX_FRACTION * portraitAmount(aspect)
}
