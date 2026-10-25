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
    apprentice: 'Aprendiz',
    researcher: 'Investigador',
    seniorResearcher: 'Investigador principal',
    explorer: 'Explorador',
    veteranExplorer: 'Explorador veterano',
    expeditionLeader: 'Jefe de expedición',
    safariAuthority: 'Máxima autoridad de la Zona Safari',
  },
  rewardTitle: 'EXP de Entrenador',
  expMax: 'MAX',
  expReceived: '¡Ganaste {{exp}} de EXP de Entrenador!',
  levelUp: '¡Tu nivel de Entrenador subió al Nv. {{level}}!',
};
