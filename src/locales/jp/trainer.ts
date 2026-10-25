type TranslationTrainer = {
  rank: {
    apprentice: string;
    researcher: string;
    seniorResearcher: string;
    explorer: string;
    veteranExplorer: string;
    expeditionLeader: string;
    safariAuthority: string;
  };
  rewardTitle: string;
  expMax: string;
  expReceived: string;
  levelUp: string;
};

export const trainer: TranslationTrainer = {
  rank: {
    apprentice: 'みならい',
    researcher: 'けんきゅういん',
    seniorResearcher: 'しゅにんけんきゅういん',
    explorer: 'たんけんたいいん',
    veteranExplorer: 'ベテランたんけんたいいん',
    expeditionLeader: 'たんけんたいちょう',
    safariAuthority: 'サファリゾーンさいこうけんい',
  },
  rewardTitle: 'トレーナーけいけんち',
  expMax: 'MAX',
  expReceived: 'トレーナーけいけんちを {{exp}} もらった！',
  levelUp: 'トレーナーレベルが {{level}}に あがった！',
};
