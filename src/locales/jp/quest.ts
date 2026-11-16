export type TranslationQuest = {
  [key: string]: string;
};

export const quest: TranslationQuest = {
  catchProIntro: 'こんかい　つれてきて　いただきたい　ポケモンは\n{{name}}です！',
  catchProDeadlineNew:
    'あしたの　この　じかんまでに　おねがいします！\nつれてきて　いただければ　いいものを　さしあげます！',
  catchProReminder: '{{name}}を　つれてきて　ください！\nのこりじかんは　{{remaining}}です。',
  catchProRemaining: '{{hours}}じかん　{{minutes}}ふん',
  catchProExpired: 'ざんねんですが　やくそくの　じかんが\nすぎてしまいました…',
  catchProDailyDone: 'きょうも　ありがとう　ございました！\nあしたも　おまちして　います！',
  catchProUnavailable: 'いまは　ミッションを　じゅんびちゅうです。\nまた　おこしください！',
  catchProGiveNow: 'いま　わたして　いただけますか？',
  catchProGreeting: 'ポケモン　つかまえの　プロを　ぼしゅうして　います！\nなにを　なさいますか？',
  catchProMenuCheck: 'ミッションを　かくにん',
  catchProMenuChange: 'ミッションを　へんこう',
  catchProNotOwned: 'うーん…　{{name}}は　いない　ようですね…',
  catchProRerollAsk: '{{cost}}を　はらって　ほかの　ポケモンに　とりかえますか？',
  catchProNotEnoughMoney: 'おかねが　たりない　ようです…',
  catchProConfirmGive: 'ほんとうに　{{name}}を　わたしても　よろしいですか？',
  catchProThanks: 'ありがとう　ございます！　ミッションの　ほうしゅうです！',
};
