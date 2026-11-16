export type TranslationQuest = {
  [key: string]: string;
};

export const quest: TranslationQuest = {
  catchProIntro: '¡Esta vez nos gustaría que nos trajera {{name}}!',
  catchProDeadlineNew: '¡Tráigalo antes de esta hora mañana!\n¡Le daremos algo especial!',
  catchProReminder: '¡Tráiganos {{name}}, por favor!\nTiempo restante: {{remaining}}.',
  catchProRemaining: '{{hours}} h {{minutes}} min',
  catchProExpired: 'Lo sentimos, el plazo acordado se ha agotado…',
  catchProDailyDone: '¡Gracias por hoy! ¡Vuelva mañana!',
  catchProUnavailable: 'Ahora mismo no hay misiones. ¡Vuelva más tarde!',
  catchProGiveNow: '¿Desea entregarlo ahora?',
  catchProGreeting: '¡Buscamos expertos en capturar Pokémon!\n¿En qué puedo ayudarle?',
  catchProMenuCheck: 'Ver misión',
  catchProMenuChange: 'Cambiar misión',
  catchProNotOwned: 'Mmm… Parece que no tiene {{name}}…',
  catchProRerollAsk: '¿Desea pagar {{cost}} para cambiar a otro Pokémon?',
  catchProNotEnoughMoney: 'No tiene suficiente dinero…',
  catchProConfirmGive: '¿Seguro que desea entregar {{name}}?',
  catchProThanks: '¡Gracias! ¡Aquí tiene su recompensa de la misión!',
};
