export type TranslationAlcremieForm = {
  [key: string]: string | { [key: string]: string };
};

export const alcremieForm: TranslationAlcremieForm = {
  greeting: '마휘핑을 원하는 모양으로 꾸며 줄게요!\n요금은 {{price}}입니다. 꾸며 볼래요?',
  noAlcremie: '어머, 마휘핑이 없네요.\n마휘핑을 데려오면 예쁘게 꾸며 줄게요!',
  chooseCream: '어떤 크림으로 할까요?',
  chooseSweet: '어떤 사탕공예를 올릴까요?',
  confirm: '{{name, 을/를}} 이 모양으로 바꿀까요?\n요금은 {{price}}입니다.',
  sameForm: '지금과 같은 모양이에요.\n다른 걸 골라 주세요!',
  done: '짜잔! {{name, 이/가}} 새로운 모양이 됐어요!',
  cream: {
    vanilla: '밀키바닐라',
    ruby: '밀키루비',
    matcha: '밀키말차',
    mint: '밀키민트',
    lemon: '밀키레몬',
    salted: '밀키솔트',
    'ruby-swirl': '루비믹스',
    'caramel-swirl': '캐러멜믹스',
    'rainbow-swirl': '트리플믹스',
  },
};
