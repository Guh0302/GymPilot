/**
 * GymPilot Weekly Split Recommender
 * Generates balanced workout plans for 2 to 6 days/week adapted to Hypertrophy, Strength, or Endurance.
 */

export const GOAL_PRESETS = {
  hipertrofia: {
    id: 'hipertrofia',
    label: 'Hipertrofia',
    shortDesc: 'Ganho de massa muscular',
    setsCompound: 4,
    setsIsolation: 3,
    repsCompound: '8-12',
    repsIsolation: '10-15',
    restSec: 90
  },
  forca: {
    id: 'forca',
    label: 'Força',
    shortDesc: 'Cargas altas e progressão',
    setsCompound: 5,
    setsIsolation: 3,
    repsCompound: '4-6',
    repsIsolation: '6-10',
    restSec: 120
  },
  resistencia: {
    id: 'resistencia',
    label: 'Resistência',
    shortDesc: 'Condicionamento e tônus',
    setsCompound: 3,
    setsIsolation: 3,
    repsCompound: '15-20',
    repsIsolation: '15-20',
    restSec: 60
  }
};

const COMPOUND_IDS = new Set([
  'supino-reto-barra', 'supino-inclinado-halteres', 'supino-maquina',
  'puxada-alta', 'remada-curvada', 'remada-baixa', 'remada-serrote',
  'agachamento-livre', 'leg-press-45', 'hack-squat', 'stiff-halteres',
  'desenvolvimento-halteres', 'desenvolvimento-maquina'
]);

function makeWorkoutItem(exerciseId, goalKey) {
  const preset = GOAL_PRESETS[goalKey] || GOAL_PRESETS.hipertrofia;
  const isCompound = COMPOUND_IDS.has(exerciseId);
  return {
    exerciseId,
    targetSets: isCompound ? preset.setsCompound : preset.setsIsolation,
    targetReps: isCompound ? preset.repsCompound : preset.repsIsolation,
    restSec: preset.restSec
  };
}

function buildSplit(splitDef, goalKey) {
  return {
    ...splitDef,
    goalKey,
    workouts: splitDef.days.map((day, idx) => ({
      id: `split-${splitDef.id}-${idx + 1}-${Date.now().toString(36).slice(-3)}`,
      name: day.name,
      focus: day.focus,
      exercises: day.exerciseIds.map((exId) => makeWorkoutItem(exId, goalKey))
    }))
  };
}

const SPLIT_TEMPLATES = {
  2: [
    {
      id: 'fb-2x',
      title: 'Full Body A / B',
      badge: 'Recomendado • 2 dias',
      description: 'Treina o corpo inteiro em cada sessão com foco nos grandes movimentos compostos para máximo resultado em 2 dias.',
      days: [
        {
          name: 'Treino A — Full Body Foco Empurrar',
          focus: 'Peito, Quadríceps, Costas e Tríceps',
          exerciseIds: ['agachamento-livre', 'supino-reto-barra', 'puxada-alta', 'desenvolvimento-halteres', 'triceps-corda', 'prancha-isometrica']
        },
        {
          name: 'Treino B — Full Body Foco Puxar',
          focus: 'Posterior, Costas, Peito e Bíceps',
          exerciseIds: ['leg-press-45', 'stiff-halteres', 'remada-baixa', 'supino-inclinado-halteres', 'rosca-direta-barra', 'panturrilha-pe']
        }
      ]
    },
    {
      id: 'ul-2x',
      title: 'Upper / Lower (Superior e Inferior)',
      badge: 'Equilibrado • 2 dias',
      description: 'Divide a semana entre um dia completo de membros superiores e um dia intenso de pernas e core.',
      days: [
        {
          name: 'Treino A — Superiores Completo',
          focus: 'Peito, Costas, Ombros e Braços',
          exerciseIds: ['supino-reto-barra', 'puxada-alta', 'remada-baixa', 'desenvolvimento-halteres', 'rosca-martelo', 'triceps-corda']
        },
        {
          name: 'Treino B — Inferiores e Core',
          focus: 'Quadríceps, Posterior, Glúteos e Abdômen',
          exerciseIds: ['agachamento-livre', 'leg-press-45', 'mesa-flexora', 'stiff-halteres', 'panturrilha-pe', 'abdominal-polia']
        }
      ]
    }
  ],
  3: [
    {
      id: 'abc-3x',
      title: 'ABC Clássico (Push / Pull / Legs)',
      badge: 'Recomendado • 3 dias',
      description: 'A divisão favorita para 3 dias: separa empurrar, puxar e pernas com excelente recuperação entre os grupos.',
      days: [
        {
          name: 'Treino A — Peito, Ombros e Tríceps',
          focus: 'Empurrar (Push)',
          exerciseIds: ['supino-reto-barra', 'supino-inclinado-halteres', 'crucifixo-polia', 'desenvolvimento-halteres', 'elevacao-lateral', 'triceps-corda']
        },
        {
          name: 'Treino B — Costas, Posterior e Bíceps',
          focus: 'Puxar (Pull)',
          exerciseIds: ['puxada-alta', 'remada-curvada', 'remada-baixa', 'face-pull', 'rosca-direta-barra', 'rosca-martelo']
        },
        {
          name: 'Treino C — Pernas Completo e Core',
          focus: 'Inferiores (Legs)',
          exerciseIds: ['agachamento-livre', 'leg-press-45', 'cadeira-extensora', 'mesa-flexora', 'stiff-halteres', 'panturrilha-pe', 'prancha-isometrica']
        }
      ]
    },
    {
      id: 'fb-3x',
      title: 'Full Body 3x',
      badge: 'Alta Frequência • 3 dias',
      description: 'Estimula todos os grandes músculos 3 vezes na semana com volume enxuto por sessão.',
      days: [
        {
          name: 'Treino A — Full Body 1',
          focus: 'Força Base',
          exerciseIds: ['agachamento-livre', 'supino-reto-barra', 'remada-curvada', 'elevacao-lateral', 'triceps-corda', 'prancha-isometrica']
        },
        {
          name: 'Treino B — Full Body 2',
          focus: 'Variação Halteres e Polia',
          exerciseIds: ['stiff-halteres', 'supino-inclinado-halteres', 'puxada-alta', 'desenvolvimento-maquina', 'rosca-direta-barra', 'panturrilha-pe']
        },
        {
          name: 'Treino C — Full Body 3',
          focus: 'Máquinas e Controle',
          exerciseIds: ['leg-press-45', 'supino-maquina', 'remada-serrote', 'mesa-flexora', 'face-pull', 'abdominal-polia']
        }
      ]
    }
  ],
  4: [
    {
      id: 'ul-4x',
      title: 'Upper / Lower (2x na semana)',
      badge: 'Recomendado • 4 dias',
      description: 'Equilíbrio científico entre volume e frequência: treina superiores e inferiores duas vezes por semana.',
      days: [
        {
          name: 'Treino A — Upper 1 (Foco Peito/Ombro)',
          focus: 'Superiores A',
          exerciseIds: ['supino-reto-barra', 'remada-baixa', 'supino-inclinado-halteres', 'puxada-alta', 'elevacao-lateral', 'triceps-corda']
        },
        {
          name: 'Treino B — Lower 1 (Foco Quadríceps)',
          focus: 'Inferiores A',
          exerciseIds: ['agachamento-livre', 'leg-press-45', 'cadeira-extensora', 'mesa-flexora', 'panturrilha-pe', 'prancha-isometrica']
        },
        {
          name: 'Treino C — Upper 2 (Foco Costas/Braços)',
          focus: 'Superiores B',
          exerciseIds: ['puxada-alta', 'remada-curvada', 'supino-maquina', 'desenvolvimento-halteres', 'face-pull', 'rosca-direta-barra']
        },
        {
          name: 'Treino D — Lower 2 (Foco Posterior)',
          focus: 'Inferiores B',
          exerciseIds: ['stiff-halteres', 'hack-squat', 'mesa-flexora', 'cadeira-extensora', 'panturrilha-pe', 'abdominal-polia']
        }
      ]
    },
    {
      id: 'abcd-4x',
      title: 'ABCD Clássico',
      badge: 'Foco Muscular • 4 dias',
      description: 'Dedica cada dia a um par específico de músculos para alto pump e foco em detalhes.',
      days: [
        {
          name: 'Treino A — Peito e Tríceps',
          focus: 'Peitoral + Tríceps',
          exerciseIds: ['supino-reto-barra', 'supino-inclinado-halteres', 'peck-deck', 'triceps-corda', 'triceps-testa']
        },
        {
          name: 'Treino B — Costas e Bíceps',
          focus: 'Dorsais + Bíceps',
          exerciseIds: ['puxada-alta', 'remada-curvada', 'remada-serrote', 'rosca-direta-barra', 'rosca-martelo']
        },
        {
          name: 'Treino C — Pernas Completo',
          focus: 'Quadríceps, Posterior e Panturrilha',
          exerciseIds: ['agachamento-livre', 'leg-press-45', 'cadeira-extensora', 'mesa-flexora', 'stiff-halteres', 'panturrilha-pe']
        },
        {
          name: 'Treino D — Ombros, Trapézio e Core',
          focus: 'Deltóides + Abdômen',
          exerciseIds: ['desenvolvimento-halteres', 'desenvolvimento-maquina', 'elevacao-lateral', 'face-pull', 'abdominal-polia', 'prancha-isometrica']
        }
      ]
    }
  ],
  5: [
    {
      id: 'ppl-ul-5x',
      title: 'Push / Pull / Legs + Upper / Lower',
      badge: 'Recomendado • 5 dias',
      description: 'Combinação moderna de alta performance: atinge todos os músculos 2x por semana sem excesso de fadiga.',
      days: [
        {
          name: 'Treino A — Push (Empurrar)',
          focus: 'Peito, Ombros e Tríceps',
          exerciseIds: ['supino-reto-barra', 'supino-inclinado-halteres', 'desenvolvimento-halteres', 'elevacao-lateral', 'triceps-corda']
        },
        {
          name: 'Treino B — Pull (Puxar)',
          focus: 'Costas, Posterior de Ombro e Bíceps',
          exerciseIds: ['puxada-alta', 'remada-curvada', 'remada-baixa', 'face-pull', 'rosca-direta-barra']
        },
        {
          name: 'Treino C — Legs (Pernas)',
          focus: 'Pernas Completo',
          exerciseIds: ['agachamento-livre', 'leg-press-45', 'mesa-flexora', 'cadeira-extensora', 'panturrilha-pe']
        },
        {
          name: 'Treino D — Upper (Superiores)',
          focus: 'Peito, Costas, Ombros e Braços',
          exerciseIds: ['supino-maquina', 'remada-serrote', 'crucifixo-polia', 'pulldown-corda', 'rosca-martelo', 'triceps-frances']
        },
        {
          name: 'Treino E — Lower (Inferiores + Core)',
          focus: 'Posterior, Quadríceps e Abdômen',
          exerciseIds: ['stiff-halteres', 'hack-squat', 'mesa-flexora', 'panturrilha-pe', 'abdominal-polia', 'prancha-isometrica']
        }
      ]
    },
    {
      id: 'abcde-5x',
      title: 'ABCDE Tradicional',
      badge: 'Especialização • 5 dias',
      description: 'Um grande grupo muscular por sessão para quem prefere treinos focados e diretos.',
      days: [
        {
          name: 'Treino A — Peitoral',
          focus: 'Peito + Core',
          exerciseIds: ['supino-reto-barra', 'supino-inclinado-halteres', 'supino-maquina', 'crucifixo-polia', 'peck-deck']
        },
        {
          name: 'Treino B — Costas',
          focus: 'Dorsais e Lombar',
          exerciseIds: ['puxada-alta', 'remada-curvada', 'remada-baixa', 'remada-serrote', 'pulldown-corda']
        },
        {
          name: 'Treino C — Pernas',
          focus: 'Inferiores Completo',
          exerciseIds: ['agachamento-livre', 'leg-press-45', 'cadeira-extensora', 'mesa-flexora', 'stiff-halteres', 'panturrilha-pe']
        },
        {
          name: 'Treino D — Ombros e Core',
          focus: 'Deltóides + Abdômen',
          exerciseIds: ['desenvolvimento-halteres', 'desenvolvimento-maquina', 'elevacao-lateral', 'face-pull', 'abdominal-polia', 'prancha-isometrica']
        },
        {
          name: 'Treino E — Braços (Bíceps e Tríceps)',
          focus: 'Braços Completo',
          exerciseIds: ['rosca-direta-barra', 'rosca-scott', 'rosca-martelo', 'triceps-corda', 'triceps-testa', 'triceps-frances']
        }
      ]
    }
  ],
  6: [
    {
      id: 'ppl-6x',
      title: 'Push / Pull / Legs 2x (ABC2x)',
      badge: 'Recomendado • 6 dias',
      description: 'O padrão ouro de 6 dias para hipertrofia: duas rotações completas com variações inteligentes de estímulo.',
      days: [
        {
          name: 'Treino A — Push 1',
          focus: 'Peito, Ombro e Tríceps',
          exerciseIds: ['supino-reto-barra', 'supino-inclinado-halteres', 'desenvolvimento-halteres', 'elevacao-lateral', 'triceps-corda']
        },
        {
          name: 'Treino B — Pull 1',
          focus: 'Costas e Bíceps',
          exerciseIds: ['puxada-alta', 'remada-curvada', 'face-pull', 'rosca-direta-barra', 'rosca-martelo']
        },
        {
          name: 'Treino C — Legs 1',
          focus: 'Foco Quadríceps',
          exerciseIds: ['agachamento-livre', 'leg-press-45', 'cadeira-extensora', 'mesa-flexora', 'panturrilha-pe']
        },
        {
          name: 'Treino D — Push 2',
          focus: 'Peito, Ombro e Tríceps (Máq/Polia)',
          exerciseIds: ['supino-maquina', 'crucifixo-polia', 'desenvolvimento-maquina', 'elevacao-lateral', 'triceps-testa']
        },
        {
          name: 'Treino E — Pull 2',
          focus: 'Costas e Bíceps (Unilateral)',
          exerciseIds: ['remada-baixa', 'remada-serrote', 'pulldown-corda', 'rosca-scott', 'abdominal-polia']
        },
        {
          name: 'Treino F — Legs 2',
          focus: 'Foco Posterior e Core',
          exerciseIds: ['stiff-halteres', 'hack-squat', 'mesa-flexora', 'panturrilha-pe', 'prancha-isometrica']
        }
      ]
    },
    {
      id: 'arnold-6x',
      title: 'Arnold Split (Peito/Costas • Ombro/Braços • Pernas)',
      badge: 'Avançado • 6 dias',
      description: 'Treino antagonista clássico para alto volume de braços e tronco.',
      days: [
        {
          name: 'Treino A — Peito e Costas 1',
          focus: 'Antagonistas Tronco',
          exerciseIds: ['supino-reto-barra', 'puxada-alta', 'supino-inclinado-halteres', 'remada-baixa', 'peck-deck']
        },
        {
          name: 'Treino B — Ombros e Braços 1',
          focus: 'Deltóides + Bíceps + Tríceps',
          exerciseIds: ['desenvolvimento-halteres', 'elevacao-lateral', 'rosca-direta-barra', 'triceps-corda', 'rosca-martelo']
        },
        {
          name: 'Treino C — Pernas e Core 1',
          focus: 'Inferiores Completo',
          exerciseIds: ['agachamento-livre', 'leg-press-45', 'mesa-flexora', 'panturrilha-pe', 'prancha-isometrica']
        },
        {
          name: 'Treino D — Peito e Costas 2',
          focus: 'Antagonistas Máq/Polia',
          exerciseIds: ['supino-maquina', 'remada-curvada', 'crucifixo-polia', 'remada-serrote', 'pulldown-corda']
        },
        {
          name: 'Treino E — Ombros e Braços 2',
          focus: 'Detalhes Braços e Posterior',
          exerciseIds: ['desenvolvimento-maquina', 'face-pull', 'rosca-scott', 'triceps-testa', 'triceps-frances']
        },
        {
          name: 'Treino F — Pernas e Core 2',
          focus: 'Posterior e Quadríceps',
          exerciseIds: ['stiff-halteres', 'hack-squat', 'cadeira-extensora', 'panturrilha-pe', 'abdominal-polia']
        }
      ]
    }
  ]
};

export function getSuggestedSplits(daysPerWeek, goalKey = 'hipertrofia') {
  const days = Math.min(6, Math.max(2, Number(daysPerWeek) || 4));
  const templates = SPLIT_TEMPLATES[days] || SPLIT_TEMPLATES[4];
  return templates.map((tpl) => buildSplit(tpl, goalKey));
}
