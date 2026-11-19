export type TranslationAlcremieForm = {
  [key: string]: string | { [key: string]: string };
};

export const alcremieForm: TranslationAlcremieForm = {
  greeting:
    'マホイップを　すきな　すがたに　かざって　あげるよ！\nいっかい　{{price}}だよ。　かざって　みる？',
  noAlcremie: 'あら、　マホイップが　いないみたい。\nつれてきたら　かわいく　かざって　あげるよ！',
  chooseCream: 'どの　クリームに　する？',
  chooseSweet: 'どの　アメざいくを　のせる？',
  confirm: '{{name}}を　この　すがたに　かえる？\n{{price}}だよ。',
  sameForm: 'いまと　おなじ　すがただよ。\nほかのを　えらんでね！',
  done: 'じゃーん！　{{name}}が　あたらしい　すがたに　なったよ！',
  cream: {
    vanilla: 'ミルキィバニラ',
    ruby: 'ミルキィルビー',
    matcha: 'ミルキィまっちゃ',
    mint: 'ミルキィミント',
    lemon: 'ミルキィレモン',
    salted: 'ミルキィソルト',
    'ruby-swirl': 'ルビーミックス',
    'caramel-swirl': 'キャラメルミックス',
    'rainbow-swirl': 'トリプルミックス',
  },
};
