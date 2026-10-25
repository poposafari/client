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
    apprentice: '수습생',
    researcher: '연구원',
    seniorResearcher: '수석 연구원',
    explorer: '탐사원',
    veteranExplorer: '베테랑 탐사원',
    expeditionLeader: '탐사대장',
    safariAuthority: '사파리존 최고 권위자',
  },
  rewardTitle: '트레이너 EXP',
  expMax: 'MAX',
  expReceived: '트레이너 EXP를 {{exp}} 받았다!',
  levelUp: '트레이너 레벨이 {{level}}에 도달했다!',
};
