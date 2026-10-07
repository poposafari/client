export const NIGHT_FIXED_MAPS = new Set<string>([
  's008',
  's009',
  's010',
  's011',
  's015',
  's016',
  's018',
  's020',
  's024',
  's025',
  's026',
  's027',
  's028',
  's029',
  's030',
  's031',
  's032',
  's033',
  's034',
  's035',
  's036',
  's037',
  's038',
  's042',
  's043',
  's044',
  's045',
]);

export function resolveBattleTime(mapId: string, time: string): string {
  return NIGHT_FIXED_MAPS.has(mapId) ? 'night' : time;
}

// ───────── 스프라이트 컨테이너 ─────────
export const PLAYER_CONTAINER = { x: 900, yOffset: 0 }; // y = h/2
export const WILD_CONTAINER = { x: 1000, yOffset: 0 };

export const PLAYER_BASE = { x: -400, y: 182, scale: 2.8 };
export const PLAYER_SPRITE = { x: -400, y: 70, scale: 5.4 };
export const WILD_BASE = { x: 450, y: -110, scale: 3.2 };
export const WILD_SHADOW = { x: 450, y: -80, scale: 2.2, height: 80, alpha: 0.3 };
export const WILD_SPRITE = { x: 450, y: -100, scale: 2.6 };

// ───────── 인트로 슬라이드인 ─────────
export const INTRO_SLIDE = {
  playerFromX: 1500,
  playerToX: 900,
  wildFromX: -500,
  wildToX: 1000,
  durationMs: 1200,
  blackoverlayMs: 1400,
};

// ───────── HUD ─────────
export const WILD_HUD = {
  x: 500,
  yOffset: -200,
  fromX: -500,
  toX: 500,
  durationMs: 500,
};

export const PLAYER_HUD = {
  x: 1500,
  yOffset: 125,
  fromX: 2500,
  toX: 1470,
  durationMs: 500,
};

export const LOCATION_HUD = { x: 1600, yOffset: -515 };

export const TIMER_HUD = {
  labelYOffset: -500,
  labelFontSize: 60,

  yOffset: -430,
  fontSize: 96,

  warnSec: 60,

  urgentSec: 15,
  pulseMs: 400,
  pulseScale: 1.12,
};

// ───────── 커맨드 메뉴 (2x2) ─────────
export const COMMAND_MENU = {
  containerXOffset: 690, // 기준 x = w/2 + 660
  containerYOffset: 408, // 기준 y = h/2 + 410
  windowWidth: 600,
  windowHeight: 274,
  windowScale: 3,
  windowOffset: { x: -33, y: 0 },
  slots: [
    { x: -260, y: -35 }, // 0: BALL
    { x: -30, y: -35 }, // 1: FEED
    { x: -260, y: +35 }, // 2: MUD
    { x: -30, y: +35 }, // 3: RUN
  ] as const,
  messageText: { x: -1540, y: -75 },
};

export const GUMMI_MENU = {
  x: 1617,
  y: 476,
  visibleCount: 5,
};

export const GUMMI_DETAIL = {
  y: 405,
  height: 270,
  fontSize: 75,
  icon: { x: -820, scale: 6 },
  desc: { x: -680, wrapWidth: 1600 },
};

// ───────── 하단 baseWindow (메시지 영역) ─────────
export const BASE_WINDOW = {
  x: 0,
  width: 800,
  height: 270,
  scale: 1.4,
  y: 405,
};

// ───────── 볼 던지기 연출 ─────────
export const THROW_ITEM = {
  startX: -300,
  startY: 150,
  endX: 450,
  endY: -190,
  peakHeight: -310,
  durationMs: 500,
  gummiScale: 4.2,
};

export const BALL_REBOUND = {
  targetX: THROW_ITEM.startX - 80,
  targetY: THROW_ITEM.startY + 40,
  peakHeight: -260,
  durationMs: 550,
  fadeMs: 150,
  flashMs: 70,
  wildLeanAngle: -14,
  wildLungeX: -30,
  wildLeanMs: 110,
  wildHoldMs: 120,
  wildRecoverMs: 280,
};

export const BALL_ANIM = {
  enterShrinkMs: 500,
  enterExpandMs: 500,
  dropMs: 600,
  shakeMs: 200,
  shakeAngleDeg: 11,
  maxParticleRadius: 200,
};

// ───────── 인트로 연출 타이밍 ─────────
export const INTRO_ANIM = {
  overlayFadeInMs: 500,
  baseWindowSlideMs: 400,
  particleDelayMs: 300,
  particleBurstMs: 500,
  flashInMs: 800,
  flashOutMs: 1500,
  tintColor: 0x367d96,
};

// ───────── 축하/샤이니 ─────────
export const SHINY = {
  sparkleCount: 6,
  sparkleDurationMs: 900,
};
