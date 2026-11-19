export type TranslationAlcremieForm = {
  [key: string]: string | { [key: string]: string };
};

export const alcremieForm: TranslationAlcremieForm = {
  greeting: "I can redecorate your Alcremie any way you like!\nIt's {{price}} each time. Shall we?",
  noAlcremie: "Oh, you don't have an Alcremie.\nBring one and I'll make it lovely!",
  chooseCream: 'Which cream would you like?',
  chooseSweet: 'Which sweet should go on top?',
  confirm: "Change {{name}} to this look?\nIt'll be {{price}}.",
  sameForm: "That's the look it has now.\nPlease pick another!",
  done: 'Ta-da! {{name}} has a brand-new look!',
  cream: {
    vanilla: 'Vanilla Cream',
    ruby: 'Ruby Cream',
    matcha: 'Matcha Cream',
    mint: 'Mint Cream',
    lemon: 'Lemon Cream',
    salted: 'Salted Cream',
    'ruby-swirl': 'Ruby Swirl',
    'caramel-swirl': 'Caramel Swirl',
    'rainbow-swirl': 'Rainbow Swirl',
  },
};
