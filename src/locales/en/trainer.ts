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
    apprentice: 'Apprentice',
    researcher: 'Researcher',
    seniorResearcher: 'Senior Researcher',
    explorer: 'Explorer',
    veteranExplorer: 'Veteran Explorer',
    expeditionLeader: 'Expedition Leader',
    safariAuthority: 'Safari Zone Authority',
  },
  rewardTitle: 'Trainer EXP',
  expMax: 'MAX',
  expReceived: 'Gained {{exp}} Trainer EXP!',
  levelUp: 'Trainer level rose to Lv. {{level}}!',
};
