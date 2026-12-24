/**
 * GET / — the page. With `?lang=en` the <head> is rewritten into English on the server, so link
 * preview bots (which do not run the game's script) see the English title, description and image.
 * Everything else goes straight to the static file. Only "/" and /api run a Function: the assets do not.
 */
import { headTags, META } from '../src/i18n/meta'
import type { Context } from './_lib/server'

// The part of the Workers HTMLRewriter used here (no @cloudflare/workers-types dependency).
interface RewriterElement {
  setAttribute(name: string, value: string): void
  setInnerContent(text: string): void
}
declare class HTMLRewriter {
  on(selector: string, handlers: { element(e: RewriterElement): void }): HTMLRewriter
  transform(res: Response): Response
}

export async function onRequestGet({ request, next }: Context): Promise<Response> {
  const res = await next()
  if (new URL(request.url).searchParams.get('lang') !== 'en') return res
  let page = new HTMLRewriter()
    .on('html', { element: (e) => e.setAttribute('lang', 'en') })
    .on('title', { element: (e) => e.setInnerContent(META.en.pageTitle) })
  for (const t of headTags('en')) page = page.on(t.selector, { element: (e) => e.setAttribute(t.attr, t.value) })
  return page.transform(res)
}
