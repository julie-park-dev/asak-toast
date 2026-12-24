/**
 * Korean texts: every string the game shows. `Dict` (the shape en.ts must match) comes from here.
 * Rule: the Korean here is the original wording; src/i18n/i18n.test.ts compares it with the snapshot
 * taken before the texts were moved.
 */
import type { EggState, Grade, ShapeGrade } from '../game/cooking'
import type { IngredientId } from '../game/ingredients'
import type { ErrorCode, LayerPlace } from '../game/text'
import type { CharacterId } from '../game/customers'
import { META } from './meta'

const finalConsonant = (name: string) => {
  const c = name.charCodeAt(name.length - 1)
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0
}
/** Korean object particle (을/를) for a name. */
const eul = (name: string) => (finalConsonant(name) ? '을' : '를')
/** Topic particle (은/는). */
const eun = (name: string) => (finalConsonant(name) ? '은' : '는')

const ingredients: Record<IngredientId, { name: string; short: string }> = {
  bread: { name: '식빵', short: '식빵' },
  sauce: { name: '달콤 소스', short: '소스' },
  egg: { name: '계란물', short: '계란물' },
  friedEgg: { name: '계란후라이', short: '후라이' },
  corn: { name: '옥수수', short: '옥수수' },
  cheese: { name: '치즈', short: '치즈' },
  ham: { name: '햄', short: '햄' },
  bacon: { name: '베이컨', short: '베이컨' },
  hashbrown: { name: '해시브라운', short: '해시' },
  cabbage: { name: '양배추', short: '양배추' },
}

const recipes: Record<string, string> = {
  'ham-cheese-classic': '햄치즈 클래식',
  'fried-egg-morning': '계란후라이 모닝',
  'bacon-double': '베이컨 더블',
}

const characters: Record<CharacterId, string> = {
  cheeseCat: '치즈 고양이 사장님',
  strawberryRabbit: '딸기 토끼',
  peachHamster: '복숭아 햄스터',
  blueberryPuppy: '블루베리 강아지',
  lemonChick: '레몬 병아리',
  orangeFox: '오렌지 여우',
}

const toast: Record<Grade, string> = { raw: '날것', under: '덜 구움', perfect: '노릇', over: '조금 탐', burnt: '탐' }
/** One face of a two-sided item (ham, bacon, hash brown). */
const sided: Record<Grade, string> = { raw: '날것', under: '덜 익음', perfect: '익음', over: '조금 탐', burnt: '탐' }
/** The white goes from see-through to cooked, then browns. */
const fried: Record<Grade, string> = { raw: '흰자 투명', under: '덜 익음', perfect: '익음', over: '조금 탐', burnt: '탐' }
const egg: Record<EggState, string> = { liquid: '액체', curd: '몽글몽글', perfect: '익음', over: '조금 탐', burnt: '탐' }
const shape: Record<ShapeGrade, string> = { square: '네모', half: '반쯤 네모', none: '모양 없음' }

const errors: Record<ErrorCode, string> = {
  nicknameLength: '닉네임은 2~10자로 써 주세요',
  nicknameChars: '한글, 영문, 숫자만 쓸 수 있어요',
  nicknameBlocked: '쓸 수 없는 말이 들어 있어요',
  nicknameMissing: '닉네임이 없어요',
  badRequest: '잘못된 요청이에요',
  badOrders: '주문 점수가 올바르지 않아요',
  lowOrder: '모든 주문이 60점 이상이어야 해요',
  badTime: '걸린 시간이 올바르지 않아요',
  tooFast: '기록이 너무 빨라요',
  badTrashed: '버린 재료 수가 올바르지 않아요',
  badVersion: '게임 버전이 올바르지 않아요',
  oldVersion: '새 버전이 나왔어요. 새로고침한 뒤 다시 해 주세요',
  notReady: '랭킹 서버가 아직 준비되지 않았어요',
  rateLimited: '잠시 후에 다시 등록해 주세요 (10분에 5번까지)',
  postOnly: 'POST만 받아요',
  offline: '랭킹을 불러오지 못했어요',
}

export const ko = {
  name: META.ko.name,

  // ---------------------------------------------------------------- names
  ingredients,
  recipes,
  characters,
  views: { top: '내려다보기', counter: '가게 시점', board: '조립대' },

  // ---------------------------------------------------------------- loading and title
  loading: {
    aria: (pct: number) => `불러오는 중 ${pct}%`,
    text: '가게 문 여는 중…',
  },
  title: {
    tagline: '철판에 굽고, 순서대로 쌓아서, 다섯 손님에게 내는 아침 토스트 가게 게임',
    controls: [
      '재료 통을 탭해서 집고, 놓을 곳을 탭해서 놓아요',
      '계란은 몽글몽글할 때 문질러서 네모로 만들어요',
      '햄·해시브라운·베이컨은 탭해서 뒤집어요',
    ],
    best: '내 최고 기록',
    noBest: '아직 없어요',
    bestValue: (time: string, points: number, rankable: boolean) => `${time} · ${points}점${rankable ? '' : ' (랭킹 조건 미달)'}`,
    ranking: '랭킹 보기',
    start: '시작',
  },

  // ---------------------------------------------------------------- settings
  settings: {
    title: '설정',
    language: '언어',
    soundOnAria: '효과음 켜짐. 누르면 끄기',
    soundOffAria: '효과음 꺼짐. 누르면 켜기',
    soundOff: '효과음 끄기',
    soundOn: '효과음 켜기',
  },
  dev: { speedAria: '타이머 배속 (dev)', speed: '배속 (dev)' },

  // ---------------------------------------------------------------- order ticket and bottom bar
  ticket: {
    aria: '주문서',
    order: (n: number, of: number) => `주문 ${n}/${of}`,
    timeLeft: '남은 영업 시간',
    layers: '아래부터 쌓는 순서',
    nextAria: (menu: string) => `다음 주문: ${menu}`,
    next: '다음',
    cookEarly: '미리 구울 수 있는 재료',
  },
  tutorial: {
    label: (n: number, of: number) => `안내 ${n}/${of}`,
    skip: '건너뛰기',
    steps: [
      '식빵 통을 탭하고, 철판 빈 곳을 탭해서 올려요',
      '계란물 통을 끌어다 철판에 부어요',
      '계란이 몽글몽글해지면 문질러서 네모로 만들어요',
      '햄을 철판에 올리고, 탭해서 뒤집어요',
      '노릇한 식빵을 탭해서 조립대에 올려요',
      '주문서 순서대로 쌓고 포장하기 → 내기',
    ],
  },
  held: {
    chip: (what: string) => `손에 든 것 · ${what}`,
    fromGriddle: '철판 재료',
  },
  actions: {
    trash: '버리기',
    putBack: '내려놓기',
    popTop: '맨 위 빼기',
    pack: '포장하기',
    serve: '내기',
  },
  hint: {
    packed: '포장 완료! 내기를 누르면 손님에게 나가고 다음 주문이 와요',
    heldEgg: (name: string) => `${name}: 철판을 탭하거나 끌어다 놓으면 부어요`,
    heldFriedEgg: '계란후라이: 철판을 탭하거나 끌어다 놓으면 깨서 올려요',
    heldCooked: (name: string) => `${name}: 철판에 놓아 굽거나, 조립대에 바로 올려요`,
    heldRaw: (name: string) => `${name}: 조립대를 탭하거나 끌어다 놓아요`,
    heldFromGriddle: '조립대에 놓으면 쌓고, 쓰레기통에 놓으면 버려요 (빈 곳 탭: 제자리)',
    eggSetting: '네모 완성! 계란이 금방 굳어요',
    eggCurd: '계란이 몽글몽글! 문지르거나 여러 번 탭해서 네모로 모양을 잡으면 금방 굳어요',
    eggLiquid: '계란물이 곧 몽글몽글해져요. 그때 문질러 모양을 잡아요',
    readyToast: '노릇해진 식빵',
    readySided: (name: string) => `양면이 익은 ${name}`,
    readyFried: '익은 계란후라이',
    readyEgg: '굳은 계란',
    ready: (what: string) => `${what}${eul(what)} 탭하면 집어요. 조립대를 탭(또는 끌어다 놓기)해서 쌓아요`,
    sided: (name: string) => `${name}: 탭하면 뒤집기 · 양면이 익으면 탭해서 집기 (끌면 언제든 집기)`,
    cooking: '반짝이며 통통 튀면 다 익은 거예요. 탭해서 꺼내요',
    start: '재료 통을 탭(또는 끌기)해서 집고 철판에 놓아 굽기 시작해요',
    stack: '주문서 순서대로 아래부터 쌓아요. 다음 주문 재료를 미리 구워도 돼요',
  },
  view: {
    aria: (now: string, next: string) => `시점: ${now}. 누르면 ${next}`,
  },

  // ---------------------------------------------------------------- pop-up messages
  message: {
    eggNotSet: '계란이 아직 덜 익었어요. 문질러서 네모로 모양을 잡으면 금방 굳어요',
    whiteNotSet: '흰자가 아직 투명해요. 조금 더 익혀요',
    griddleFull: '철판이 꽉 찼어요',
    noCooking: (name: string) => `${name}${eun(name)} 굽지 않고 바로 쌓아요`,
    griddleFirst: (name: string) => `${name}${eun(name)} 철판에 먼저 올려 주세요`,
    poppedTop: (points: number) => `맨 위 재료를 버렸어요 (-${points}점)`,
    trashed: (points: number) => `버렸어요 (-${points}점)`,
  },

  // ---------------------------------------------------------------- cooking gauges (over the griddle)
  gauge: {
    toast: (state: string) => `식빵 · ${state}`,
    sided: (short: string, state: string) => `${short} 아랫면 · ${state}`.replace('베이컨 아랫면', '베이컨 아래'),
    sidedReady: '양면 익음 · 탭: 집기',
    sidedTop: (state: string) => `윗면 ${state} · 탭: 뒤집기`,
    topFace: '윗면',
    fried: (state: string) => `후라이 · ${state}`,
    egg: (state: string) => `계란 · ${state}`,
    eggLocked: (pct: number) => `모양 ${pct}% · 고정`,
    eggSquare: '네모 완성 · 굳는 중…',
    eggWork: (pct: number) => `네모 ${pct}% · 문질러요!`,
    callout: '탭해서 조립대로 옮겨요',
  },

  // ---------------------------------------------------------------- judging
  cooked: { toast, sided, fried, egg, shape },
  reason: {
    none: '감점 없음',
    notServed: '시간 초과 · 내지 못했어요',
    notReached: '시간 초과 · 받지 못한 주문',
    layersMissing: (n: number) => `재료 ${n}개가 빠졌어요`,
    layersWrong: (n: number) => `쌓는 순서가 ${n}군데 달라요`,
    /** e.g. "식빵 (아래)" when the recipe has two of them */
    layer: (name: string, place: LayerPlace) =>
      place === null ? name : `${name} (${place === 'bottom' ? '아래' : place === 'top' ? '위' : place})`,
    missing: (layer: string) => `${layer}이(가) 없어요`,
    sided: (front: string, back: string) => `앞 ${front} · 뒤 ${back}`,
    egg: (state: string, form: string) => `${state} · ${form}`,
    cooking: (layer: string, detail: string) => `${layer}: ${detail}`,
    slow: (seconds: number) => `기준 시간보다 ${seconds}초 늦었어요`,
  },

  // ---------------------------------------------------------------- what the characters say
  lines: {
    order: ['{menu} 하나 주세요!', '{menu} 부탁해요~', '음… {menu}로 할게요!'],
    score: {
      great: ['와 완벽해요!', '최고예요! 또 올게요!', '이거 진짜 맛있어요!'],
      good: ['음~ 괜찮네요', '맛있게 잘 먹을게요!', '오, 꽤 맛있어 보여요'],
      meh: ['음… 조금 아쉬워요', '먹을 만은 하네요…', '다음엔 더 맛있겠죠?'],
      bad: ['어… 이게 맞나요…?', '이건 좀… 다시 해 주세요…', '흑, 기대했는데…'],
    },
    mistake: {
      eggBurnt: ['계란이 좀 탔어요…', '계란이 조금 쓴 맛이 나요…'],
      eggShape: ['계란이 좀 동그랗네요?', '계란 모양이 조금 아쉬워요'],
      burnt: ['조금 탄 냄새가 나요…', '너무 바삭한 것 같아요…'],
      raw: ['어, 덜 익은 것 같아요…', '조금 더 익혀 주세요…'],
      layers: ['어? 뭔가 빠진 것 같은데요?', '순서가 좀 다른 것 같아요'],
      slow: ['조금 오래 기다렸어요~', '배고파서 기다리느라 혼났어요'],
    },
    timeout: ['너무 오래 기다려서 그냥 갈게요…', '어… 문 닫을 시간이네요…'],
    /** Warm, plain 반말 of a neighbourhood toast shop owner. */
    boss: {
      high: [
        '어머, 손이 진짜 빠르네! 내일부터 철판 맡겨도 되겠어~',
        '오늘 손님들 다 웃으면서 갔어. 수고 많았다!',
        '이 정도면 우리 가게 에이스야. 진짜 잘했어!',
      ],
      mid: [
        '오늘 고생 많았어. 조금만 더 익숙해지면 금방 늘 거야!',
        '맛은 괜찮았어. 다음엔 순서만 더 챙겨 보자~',
        '나쁘지 않아! 철판 감이 슬슬 잡히는 것 같은데?',
      ],
      low: [
        '괜찮아 괜찮아, 처음엔 다들 태워. 한 판 더 해볼까?',
        '오늘은 연습한 셈 치자. 내가 옆에서 봐 줄게!',
        '천천히 해도 돼. 하나씩 하다 보면 손에 익어~',
      ],
      manyTrashed: [
        '재료 아까워라… 그래도 탄 거 손님한테 안 낸 건 잘했어.',
        '쓰레기통이 꽉 찼네! 다음엔 불 조절 조금만 더 신경 써 보자.',
      ],
      eggShape: [
        '음~ 맛은 좋은데 계란이 좀 동그랬어. 다음엔 더 네모나게!',
        '계란 모양만 잡으면 완벽하겠어. 몽글몽글할 때 문질러 봐!',
      ],
      timeUp: [
        '아이고, 손님들이 기다리다 갔네. 다음엔 미리미리 구워 두자!',
        '시간이 좀 모자랐지? 다음 주문 재료는 먼저 올려 두면 편해.',
      ],
    },
  },

  // ---------------------------------------------------------------- order toast and end-of-shift card
  result: {
    order: (n: number) => `주문 ${n}`,
    points: (n: number) => `${n}점`,
    aria: '영업 결과',
    served: (n: number, of: number) => `영업 결과 · ${n}/${of}개 냄`,
    verdict: {
      great: '최고의 영업이었어요!',
      good: '손님들이 만족했어요',
      meh: '조금 아쉬운 영업이에요',
      bad: '다음 영업은 더 잘할 수 있어요',
    },
    noTime: '－',
    trashed: (n: number) => `버린 재료 ${n}개`,
    penalty: (points: number) => `-${points}점`,
    noPenalty: '감점 없음',
    time: '걸린 시간',
    newBest: '내 최고 기록이에요!',
    notRankable: '모든 주문을 60점 이상으로 내면 랭킹에 올라가요',
    again: '다시 하기',
  },

  // ---------------------------------------------------------------- ranking
  ranking: {
    title: '전체 랭킹',
    rule: '주문 5개를 모두 60점 이상으로 낸 판만 · 빨리 끝낸 순',
    loading: '불러오는 중…',
    close: '닫기',
    empty: '아직 등록된 기록이 없어요',
    /** Rank column of the list. */
    no: (n: number) => `${n}`,
    /** "지금 3위예요!", with the middle part drawn large. */
    now: (n: number) => ['지금 ', `${n}위`, '예요!'],
    /** The server names players without a nickname "손님#1234". */
    guest: (n: string) => `손님#${n}`,
    entry: '랭킹에 올릴 수 있어요',
    placeholder: '닉네임 (비우면 손님#0000)',
    sending: '등록 중…',
    send: '등록',
    rules: '2~10자 · 한글, 영문, 숫자',
  },
  errors,
}

export type Dict = typeof ko
