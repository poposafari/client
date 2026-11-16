export type TranslationQuest = {
  [key: string]: string;
};

export const quest: TranslationQuest = {
  catchProIntro: 'Cette fois, nous aimerions que vous\nnous apportiez {{name}} !',
  catchProDeadlineNew:
    "Merci de l'apporter d'ici demain à la même heure !\nUne belle récompense vous attend !",
  catchProReminder: "Apportez-nous {{name}}, s'il vous plaît !\nIl vous reste {{remaining}}.",
  catchProRemaining: '{{hours}} h {{minutes}} min',
  catchProExpired: 'Malheureusement, le délai convenu est écoulé…',
  catchProDailyDone: "Merci pour aujourd'hui ! Revenez demain !",
  catchProUnavailable: "Nous n'avons aucune mission pour le moment.\nRevenez plus tard !",
  catchProGiveNow: 'Souhaitez-vous le remettre maintenant ?',
  catchProGreeting:
    'Nous recrutons des pros de la capture de Pokémon !\nQue puis-je faire pour vous ?',
  catchProMenuCheck: 'Voir la mission',
  catchProMenuChange: 'Changer de mission',
  catchProNotOwned: "Hmm… Il semble que vous n'ayez pas {{name}}…",
  catchProRerollAsk: 'Voulez-vous payer {{cost}} pour changer de Pokémon ?',
  catchProNotEnoughMoney: "Vous n'avez pas assez d'argent…",
  catchProConfirmGive: 'Voulez-vous vraiment remettre {{name}} ?',
  catchProThanks: 'Merci ! Voici votre récompense de mission !',
};
