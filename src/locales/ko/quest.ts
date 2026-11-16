export type TranslationQuest = {
  [key: string]: string;
};

export const quest: TranslationQuest = {
  catchProIntro: '이번에 데려와 주셨으면 하는 포켓몬은 {{name}}입니다!',
  catchProDeadlineNew: '내일 이 시간까지 부탁드립니다!\n데려오시면 좋은 것을 드리겠습니다!',
  catchProReminder: '{{name, 을/를}} 데려와 주세요!\n남은 시간은 {{remaining}}입니다.',
  catchProRemaining: '{{hours}}시간 {{minutes}}분',
  catchProExpired: '아쉽지만 약속한 시간이 지났습니다…',
  catchProDailyDone: '오늘도 감사했습니다! 내일 또 찾아 주세요!',
  catchProUnavailable: '지금은 미션을 준비하고 있습니다. 다음에 다시 찾아 주세요!',
  catchProGiveNow: '지금 건네주시겠습니까?',
  catchProGreeting: '포켓몬 잡기의 프로를 모집하고 있습니다!\n무엇을 도와드릴까요?',
  catchProMenuCheck: '미션 확인하기',
  catchProMenuChange: '미션 변경하기',
  catchProNotOwned: '음… {{name, 이/가}} 없으신 것 같습니다…',
  catchProRerollAsk: '{{cost}} 내고 다른 포켓몬으로 바꾸시겠습니까?',
  catchProNotEnoughMoney: '소지금이 부족합니다…',
  catchProConfirmGive: '정말 {{name, 을/를}} 건네주시겠습니까?',
  catchProThanks: '감사합니다! 미션 보상입니다!',
};
