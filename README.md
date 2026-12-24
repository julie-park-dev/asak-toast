# Asak Toast

[![CI](https://github.com/julie-park-dev/asak-toast/actions/workflows/ci.yml/badge.svg)](https://github.com/julie-park-dev/asak-toast/actions/workflows/ci.yml)

A 3D toast shop game for the browser: grill, shape the egg, stack in order, and serve five customers in three minutes.

**[▶ Play](https://toast-griddle.pages.dev/?lang=en)** on mobile or desktop. Nothing to install. [한국어 요약](#한국어-요약)

| One shift, played with real touch input | Cooking (Korean / English) |
|---|---|
| <img src="docs/screenshots/playthrough-en.gif" width="240" alt="A full shift on mobile: title screen, cooking, results, leaderboard entry"> | <img src="docs/screenshots/i18n-cooking.jpg" width="440" alt="The same cooking scene in Korean and in English"> |

## Stack

React 19, TypeScript, Vite, Three.js, React Three Fiber, Drei, Web Audio API, Cloudflare Pages Functions, D1, Vitest

## Structure

| Folder | What it holds |
|---|---|
| `src/game/` | Rules in plain TypeScript: cooking, judging, orders, leaderboard checks |
| `src/scene/` | 3D scene, camera views, pointer input |
| `src/ui/` | HTML overlay: order ticket, results, leaderboard form |
| `src/audio/` | Sound effects synthesized with Web Audio (no audio files) |
| `src/i18n/` | Korean and English text |
| `functions/`, `migrations/` | Leaderboard API and D1 schema |
| `scripts/` | Asset builds, screenshots, browser play tests |

**Why `src/game` has no React or Three.js**

- Rules run as pure functions and a reducer, so tests need no browser or GPU.
- The 3D scene sends actions and reads the store inside `useFrame`. React does not re-render every frame.
- The server imports the same leaderboard checks (`src/game/ranking.ts`), so the game and the API cannot disagree.

## Problems solved

### 1. Fast rubbing did not shape the egg

- **Cause:** browsers merge `pointermove` events within a frame. Most of the finger's path was lost.
- **Fix:** read every merged event with `getCoalescedEvents()` and count the full path. Each jump counts for at most 8 cm in the scene.

### 2. Taps stopped working after a gesture on mobile

- **Cause:** a missing `pointerup`, or a new touch with a different id, left the old gesture in progress.
- **Fix:** drop a gesture that has lost its pointer capture. Also clean up on `lostpointercapture`, window-level `pointerup` and `pointercancel`, and hidden tabs.

### 3. The angled camera picked the ingredient behind the target

- **Cause:** raycasting against thick hit boxes hit the ingredient in the next slot first.
- **Fix:** intersect the ray with a plane 2 cm above the griddle, find the slot at that point, and pick only from that slot.

### 4. Frame rate dropped to about 51 fps while cooking

- **Cause:** one frame used 228 draw calls.
- **Fix:** merge the bacon faces from six to three, remove shadows from ingredient tray details, and skip egg mesh rebuilds when the shape barely changes.
- **Result:** 124 draw calls and 60 fps (Chrome, Intel UHD Graphics 730). Not yet measured on a mid-range phone.

## Tests

```bash
npm test          # 99 unit tests (Vitest)
npx tsc -b        # type check
```

CI runs the type check, unit tests, and build on every pull request and every push to `main`.

**End-to-end play test** (run locally, not in CI). `scripts/playthrough.mjs` opens Chrome and plays a full shift.

- It drives the page with real touch or mouse events over the Chrome DevTools Protocol. Later orders mix in dev actions to save time.
- It covers cooking, rubbing, stacking, three camera views, the trash bin, results, and a leaderboard entry.
- It fails on cut-off text, leftover Korean on the English screen, or a language switch that changes the game state.

```bash
# start the local server below first; set CHROME if Chrome is not in the default Windows path
node --experimental-websocket scripts/playthrough.mjs http://127.0.0.1:8788/ mobile out/frames en
```

## Run locally

Node 22 is used in CI.

```bash
npm install
npm run dev       # game only, no leaderboard
```

With the leaderboard API and a local D1 database:

```bash
echo IP_SALT=any-local-value > .dev.vars      # git-ignored
npm run build
npx wrangler pages dev dist --d1 DB=asak-toast-local --port 8788 --compatibility-date=2026-05-01
```

## Deploy (Cloudflare Pages + D1)

This repository contains no account or database IDs. Set them up in your own Cloudflare account.

1. Create a D1 database: `npx wrangler d1 create asak-toast`.
2. Create a Pages project from the repository. Build command `npm run build`, output directory `dist`.
3. In the project settings, bind the D1 database as `DB`.
4. Add an encrypted variable `IP_SALT` with a long random value. Without it the API stores nothing and returns 503.
5. Set your own address in `src/game/config.ts` (`siteUrl`), then deploy.

Tables are created on the first API request. The SQL is also in [`migrations/`](migrations/).

To use a config file instead of dashboard bindings, add a `wrangler.toml`:

```toml
name = "your-project-name"
pages_build_output_dir = "dist"
compatibility_date = "2026-05-01"

[[d1_databases]]
binding = "DB"
database_name = "asak-toast"
database_id = "00000000-0000-0000-0000-000000000000" # replace with your own
```

**Privacy:** the leaderboard never stores or returns IP addresses. It keeps a salted hash for rate limiting. Hashes older than 30 days are cleared when a new score comes in.

## Working with AI

Built with Claude Code in stages, one pull request per stage: look-and-feel test, core loop, full shift, launch, then polish.

| Me | Claude Code |
|---|---|
| Planning: menu, order sequence, leaderboard rules | Implementation |
| Playtesting on the deployed game and reporting problems | Unit tests and play test scripts |
| Design decisions and review of every pull request | Performance measurement and tuning |
| Deployment and D1 setup | |

The project rules given to Claude Code are in [`CLAUDE.md`](CLAUDE.md) (Korean).

## Assets

- **Characters:** original characters made for this game (AI-generated images, selected and edited by me). Not based on any real person or existing character.
- **3D models:** CC0 packs by Kay Lousberg and Kenney, plus meshes made in code. See [CREDITS.md](CREDITS.md).
- The shop, its name, and its menu are fictional.

---

## 한국어 요약

**아삭 토스트**는 브라우저에서 바로 하는 3D 토스트 가게 게임입니다. 철판에 굽고, 계란을 네모로 잡고, 순서대로 쌓아 3분 안에 손님 다섯 명에게 냅니다. **[▶ 플레이](https://toast-griddle.pages.dev/?lang=ko)**

- **구조:** 게임 규칙(`src/game`)을 React와 Three.js 없는 순수 TypeScript로 분리했습니다. 브라우저 없이 테스트하고, 랭킹 검증 코드를 서버와 같이 씁니다.
- **해결한 문제**
  1. 빠르게 문지르면 계란 모양이 덜 잡힘 → `getCoalescedEvents()`로 합쳐진 이벤트까지 모두 읽음
  2. 모바일에서 탭이 무시됨 → 포인터 캡처를 잃은 제스처를 정리
  3. 옆 칸 재료가 잡힘 → 철판 위 2cm 판정 평면으로 칸을 먼저 정함
  4. 조리 중 약 51fps → 드로우콜을 228개에서 124개로 줄여 60fps
- **테스트:** 단위 테스트 99개. 실제 터치·마우스 입력으로 한 판을 끝까지 하는 E2E 스크립트는 로컬에서 실행합니다. PR과 main 푸시마다 타입 검사, 테스트, 빌드가 돕니다.
- **AI 활용:** Claude Code로 단계별 PR을 만들었습니다. 기획, 플레이 테스트, 디자인 결정, PR 리뷰, 배포는 직접 했습니다.
- **캐릭터:** 이 게임을 위해 만든 오리지널입니다(AI 생성 이미지를 직접 고르고 다듬음).

규칙과 측정값은 [상세 문서](docs/details.ko.md)에 있습니다.

---

All rights reserved. The code, images, and characters may not be reused without permission.
Third-party assets listed in CREDITS.md are excluded and remain under their own licenses.

코드와 이미지, 캐릭터의 재사용은 허락하지 않습니다.
CREDITS.md에 적힌 제3자 에셋은 제외하며, 각 에셋의 라이선스를 따릅니다.
