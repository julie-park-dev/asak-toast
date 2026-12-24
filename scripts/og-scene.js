// Setup for the share image (run in the page by scripts/shot.mjs, url with ?dev&clean).
// Cooks a golden square toast, a square egg, bacon (both sides) and a fried egg so they all look done
// at the same moment, whatever the cooking tempo: it first times each item alone (dry runs), then
// plans the real run backwards from the slowest one. Then shop view, and the title + boss overlay.
;(async () => {
  const g = window.__game
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  for (let i = 0; i < 100 && !(window.__app && window.__view); i++) await wait(100)
  window.__clockPaused = true
  window.__app.set({ screen: 'game' })
  const DT = 0.05
  const TARGET = 0.52 // a little past the start of "perfect": golden, not yet dark
  const put = (ingredient, slot) => {
    g.dispatch({ type: 'pickSource', ingredient })
    g.dispatch({ type: 'dropOnGriddle', slot })
    return g.getState().griddle.find((x) => x.slot === slot).uid
  }
  const item = (uid) => g.getState().griddle.find((x) => x.uid === uid)
  const rubEgg = (uid) => {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      g.dispatch({ type: 'stir', uid, x: Math.cos(a) * 0.12, z: Math.sin(a) * 0.12, length: 0.05 })
    }
  }
  // seconds for one item (one face for bacon) to reach TARGET on its own
  const dry = (ingredient) => {
    g.dispatch({ type: 'restart' })
    const uid = put(ingredient, 0)
    let t = 0
    for (; t < 120; t += DT) {
      const it = item(uid)
      if (ingredient === 'egg') rubEgg(uid)
      const v = it.kind === 'sided' ? it.sides[1 - it.up] : it.doneness
      if (v >= TARGET) break
      g.dispatch({ type: 'tick', dt: DT })
    }
    return t
  }
  const time = { bread: dry('bread'), bacon: 2 * dry('bacon'), friedEgg: dry('friedEgg'), egg: dry('egg') }
  const end = Math.max(...Object.values(time))
  const plan = [
    ['bacon', 2], // back left / right depend on the slot layout: food reads best this way round
    ['bread', 0],
    ['egg', 1],
    ['friedEgg', 3],
  ].map(([ing, slot]) => ({ ing, slot, at: end - time[ing], uid: 0 }))

  g.dispatch({ type: 'restart' })
  let flipped = false
  for (let t = 0; t <= end + 1e-6; t += DT) {
    for (const p of plan) if (!p.uid && t >= p.at) p.uid = put(p.ing, p.slot)
    const bacon = plan[0]
    if (bacon.uid && !flipped && t >= bacon.at + time.bacon / 2) {
      g.dispatch({ type: 'flip', uid: bacon.uid })
      flipped = true
    }
    const egg = plan.find((p) => p.ing === 'egg')
    if (egg.uid) rubEgg(egg.uid)
    g.dispatch({ type: 'tick', dt: DT })
  }

  window.__view.set('counter')
  await wait(1500)

  // title + the boss, inside the centre 600 × 630 (1:1 crops keep it)
  // (the page is opened with ?lang=…; one design, two titles: the English one is longer, so a bit smaller)
  const en = document.documentElement.lang === 'en'
  const title = document.title.split(' | ')[0]
  const size = en ? 82 : 94
  const o = document.createElement('div')
  const font = "'Pretendard', 'Malgun Gothic', sans-serif"
  // SVG text: a thick cream outline with round joins (soft, rounded letters), the brown fill on top
  o.innerHTML = `
    <div style="width:136px;height:136px;overflow:hidden;position:relative;filter:drop-shadow(0 5px 6px rgb(74 52 38 / .35))">
      <img src="/characters/cheese_cat_idle.webp" alt=""
        style="position:absolute;width:198px;height:198px;left:-31px;top:-36px;image-rendering:pixelated">
    </div>
    <svg width="430" height="128" viewBox="0 0 430 128" style="overflow:visible">
      <g font-family="${font.replace(/"/g, '')}" font-weight="900" font-size="${size}" letter-spacing="-3">
        <text x="8" y="98" fill="none" stroke="rgb(74 52 38 / .22)" stroke-width="26" stroke-linejoin="round" transform="translate(0 6)">${title}</text>
        <text x="8" y="98" fill="#fffaf0" stroke="#fffaf0" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">${title}</text>
        <text x="8" y="98" fill="#9a5b2e" stroke="#9a5b2e" stroke-width="3" stroke-linejoin="round">${title}</text>
      </g>
    </svg>`
  Object.assign(o.style, {
    position: 'fixed', left: '50%', bottom: '34px', transform: 'translateX(-50%)', zIndex: 99,
    display: 'flex', alignItems: 'center', gap: '4px', pointerEvents: 'none',
  })
  document.body.appendChild(o)
  await document.fonts.ready
  await wait(400)
  const r = o.getBoundingClientRect()
  return JSON.stringify({ time, end: +end.toFixed(2), box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] })
})()
