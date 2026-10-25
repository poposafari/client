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
    apprentice: 'Apprenti',
    researcher: 'Chercheur',
    seniorResearcher: 'Chercheur principal',
    explorer: 'Explorateur',
    veteranExplorer: 'Explorateur chevronné',
    expeditionLeader: "Chef d'expédition",
    safariAuthority: 'Autorité suprême de la Zone Safari',
  },
  rewardTitle: 'Exp. Dresseur',
  expMax: 'MAX',
  expReceived: 'Vous gagnez {{exp}} Exp. Dresseur !',
  levelUp: 'Le niveau Dresseur monte au N. {{level}} !',
};
