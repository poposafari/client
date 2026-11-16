export type TranslationQuest = {
  [key: string]: string;
};

export const quest: TranslationQuest = {
  catchProIntro: "This time, we'd like you to bring us {{name}}!",
  catchProDeadlineNew: "Please bring it by this time tomorrow!\nWe'll have something nice for you!",
  catchProReminder: 'Please bring us {{name}}!\nTime remaining: {{remaining}}.',
  catchProRemaining: '{{hours}} hr {{minutes}} min',
  catchProExpired: 'Unfortunately, the agreed time has passed...',
  catchProDailyDone: 'Thank you for today! Please visit us again tomorrow!',
  catchProUnavailable: 'We have no missions right now. Please come back later!',
  catchProGiveNow: 'Would you like to hand it over now?',
  catchProGreeting: "We're recruiting Pokémon-catching pros!\nHow may I help you?",
  catchProMenuCheck: 'Check mission',
  catchProMenuChange: 'Change mission',
  catchProNotOwned: "Hmm... It seems you don't have {{name}}...",
  catchProRerollAsk: 'Would you like to pay {{cost}}\nto swap for a different Pokémon?',
  catchProNotEnoughMoney: "I'm afraid you don't have enough money...",
  catchProConfirmGive: 'Are you sure you want to hand over {{name}}?',
  catchProThanks: 'Thank you! Here is your mission reward!',
};
