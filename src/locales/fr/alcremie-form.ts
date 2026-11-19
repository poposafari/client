export type TranslationAlcremieForm = {
  [key: string]: string | { [key: string]: string };
};

export const alcremieForm: TranslationAlcremieForm = {
  greeting:
    "Je peux redécorer votre Charmilly comme vous voulez !\nC'est {{price}} à chaque fois. On essaie ?",
  noAlcremie: "Oh, vous n'avez pas de Charmilly.\nAmenez-en un et je le rendrai magnifique !",
  chooseCream: 'Quelle crème voulez-vous ?',
  chooseSweet: 'Quelle décoration mettre dessus ?',
  confirm: 'Donner ce look à {{name}} ?\nCela coûte {{price}}.',
  sameForm: "C'est déjà son look actuel.\nChoisissez-en un autre !",
  done: 'Et voilà ! {{name}} a un tout nouveau look !',
  cream: {
    vanilla: 'Lait Vanille',
    ruby: 'Lait Ruby',
    matcha: 'Lait Matcha',
    mint: 'Lait Menthe',
    lemon: 'Lait Citron',
    salted: 'Lait Salé',
    'ruby-swirl': 'Mélange Ruby',
    'caramel-swirl': 'Mélange Caramel',
    'rainbow-swirl': 'Mélange Tricolore',
  },
};
