export type TranslationAlcremieForm = {
  [key: string]: string | { [key: string]: string };
};

export const alcremieForm: TranslationAlcremieForm = {
  greeting: '¡Puedo decorar tu Alcremie como quieras!\nCuesta {{price}} cada vez. ¿Empezamos?',
  noAlcremie: 'Vaya, no tienes ningún Alcremie.\n¡Tráeme uno y lo dejaré precioso!',
  chooseCream: '¿Qué crema prefieres?',
  chooseSweet: '¿Qué adorno le ponemos encima?',
  confirm: '¿Cambiar a {{name}} a este aspecto?\nCuesta {{price}}.',
  sameForm: 'Ese es el aspecto que tiene ahora.\n¡Elige otro!',
  done: '¡Tachán! ¡{{name}} tiene un aspecto nuevo!',
  cream: {
    vanilla: 'Crema de Vainilla',
    ruby: 'Crema Rosa',
    matcha: 'Crema de Té',
    mint: 'Crema de Menta',
    lemon: 'Crema de Limón',
    salted: 'Crema Salada',
    'ruby-swirl': 'Mezcla Rosa',
    'caramel-swirl': 'Mezcla Caramelo',
    'rainbow-swirl': 'Tres Sabores',
  },
};
