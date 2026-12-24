# CLAUDE.md

## 언어
- 응답, 진행 보고, PR 설명, PR 코멘트, 커밋 메시지 요약(제목 줄)은 **모두 한국어**로 쓴다. 작업이 길어져도 중간에 영어로 바꾸지 않는다.
- 코드 식별자와 코드 주석은 영어로 써도 된다.

## 프로젝트 개요
- 브라우저에서 도는 3D 토스트 가게 요리 게임 "아삭 토스트".
- 버전·배포 주소는 `src/game/config.ts`, 게임 이름·소개 문구·og 정보(언어별)는 `src/i18n/meta.ts` 한 곳에만 둔다. index.html의 title·og 태그와 manifest는 빌드 때 여기서 채워지고, README 첫 줄은 테스트로 맞춰 본다.
- 스택: Vite + React + TypeScript + React Three Fiber + @react-three/drei
- 현재 단계: 4단계 배포 마감 이후 효과음 추가. Cloudflare Pages(빌드 `npm run build`, 출력 `dist`)에 배포한다.
- 효과음은 `src/audio/`에 둔다. `src/game`은 소리를 모르게 하고, 상태 변화 → 소리 매핑(`cues.ts`)은 순수 함수로 테스트한다. 기본은 Web Audio 합성(파일 없음). 파일이 필요하면 CC0만(공식 배포처), CREDITS.md와 `licenses/`에 기록하고 효과음 합계 300KB 이하.
- 구조: 게임 로직(상태, 타이머, 판정)은 `src/game/`의 순수 TS(React·three 없음, `npm test`로 검사). 메뉴는 `src/game/recipes.ts`의 레시피 배열(데이터)로 추가한다. 한 판의 주문 순서와 손님, 상황별 대사 선택은 `src/game/customers.ts`(데이터)에 있다. 3D는 `src/scene/`, HTML UI는 `src/ui/`.

- 화면 문구는 모두 `src/i18n/ko.ts`와 `en.ts`에 같은 키로 둔다. 컴포넌트·`src/game`·3D에 문장을 직접 쓰지 않는다(테스트가 막는다). 게임 상태에는 문장 대신 `src/game/text.ts`의 값을 넣고 `src/i18n/text.ts`로 문장을 만든다.
- 한국어 문구는 `src/i18n/ko.before.json`과 비교하는 테스트가 있다. 사용자가 정한 변경일 때만 테스트의 목록을 고친다.

## 규칙
- 실제 프랜차이즈 브랜드의 이름, 로고, 메뉴명, 브랜드 색을 쓰지 않는다(진한 빨강 계열도 피한다). 가게와 메뉴는 가상이다.
- 실존 인물의 이름, 얼굴, 영상 장면을 쓰지 않는다.
- 에셋은 CC0만 쓴다. 공식 배포처에서 받고, 출처와 사용 모델을 `CREDITS.md`에, 원본 라이선스 파일은 `licenses/`에 남긴다.
- 예외: 직접 만든 오리지널 캐릭터는 허용한다. HTML UI(2D)에만 쓰고 3D 장면에는 넣지 않는다. 원본은 `scripts/build-characters.mjs`로 256px WebP로 줄여 `public/characters/`에 넣는다.
- 원본 에셋 zip과 압축 해제본은 `asset-src/`(git 제외)에 둔다. 저장소에는 `npm run assets`로 고른 모델만 meshopt GLB로 넣는다.

## 작업 방식
- 브랜치를 만들어 작업하고 PR로 올린다. **머지는 사용자가 확인한 뒤 직접 한다.** main에 바로 커밋하거나 머지하지 않는다.
- 비밀값은 `.env`·`.dev.vars`에만 둔다(`.gitignore`에 포함됨). 코드나 커밋에 넣지 않는다. 랭킹 IP 솔트(`IP_SALT`)는 Cloudflare Pages 환경변수(암호화)로만 둔다.
- Cloudflare 계정이 필요한 일(D1 생성, 바인딩, 환경변수, 도메인)은 직접 하지 않고 사용자에게 대시보드 순서를 안내한다.
- 조리 속도(`cookRate`)나 시간 규칙을 바꾸면 `GAME.version`을 올린다(랭킹은 버전별). `npx tsx scripts/tempo.ts`로 기준 플레이어의 한 판 시간을 재고, 메뉴 기준·0점 시간, `SHIFT.timeLimit`, `RANKING.minTime`을 같은 비율로 맞춘다. 배속 버튼은 `?dev`에서만 보인다(랭킹 공정성).
- 랭킹 API는 `functions/`(Pages Functions), 스키마는 `migrations/`(SQL), 검증 규칙은 `src/game/ranking.ts`(서버와 게임이 같이 씀). IP는 화면·응답에 절대 내보내지 않고 솔트 해시만 30일 보관한다.
- 로컬에서 랭킹까지 확인: `npm run build` 후 `npx wrangler pages dev dist --d1 DB=asak-toast-local --compatibility-date=2026-05-01` (`.dev.vars`에 `IP_SALT=아무값`).
- 퀄리티 설정을 바꾸면 `docs/details.ko.md`의 "품질 결정" 표에 값과 이유를 갱신한다.
- 화면이 바뀌면 `docs/screenshots/`를 다시 찍는다: `npm run build`, `npm run preview -- --port 4179 --strictPort`, `node --experimental-websocket scripts/screenshot.mjs http://127.0.0.1:4179/`
- 플레이 흐름 확인: `node --experimental-websocket scripts/playthrough.mjs http://127.0.0.1:4179/ mobile|desktop <폴더> [ko|en] [폭x높이]` (고정 순서 5개 주문 한 판을 실제 터치/마우스 입력으로 끝까지 하고, 시점 3개·쓰레기통·결과 카드까지 확인한다. 실패하면 멈춘다).
- 입력 예외 확인: `node --experimental-websocket scripts/repro-stir.mjs http://127.0.0.1:4179/ mouse|touch` (손 떼기 누락, 포인터 캡처 해제, 탭 영역 겹침).
- 게임 규칙을 바꾸면 `npm test`와 `docs/details.ko.md`의 판정 기준표를 같이 갱신한다.

## 성능 기준
- 중간급 폰 60fps. DPR 상한 1.75, 탭이 숨겨지면 렌더 정지(게임 시계도 멈춤). 그림자 맵은 재료가 철판 위에 있거나 손에 있을 때만 갱신한다.
- 전체 용량(`dist/`) 5MB 이하. 바뀌면 `docs/details.ko.md`의 측정값(용량, draw call, FPS)을 갱신한다.
