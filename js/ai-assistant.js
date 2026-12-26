/**
 * GymPilot Modular AI Coach
 * - Works out-of-the-box locally with biomechanical exercise matching, joint-safe swaps, posture & breathing cues
 * - Plug-and-play Gemini Interactions REST API integration (gemini-4-hydrogen) with structured JSON output
 *   so Gemini responses render the exact same interactive Rich Media SVG + Video + 1-Tap Swap cards!
 */

function normalizeText(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const EXERCISE_ALIASES = {
  'supino-reto-barra': ['supino reto', 'supino barra', 'bench press', 'supino'],
  'supino-inclinado-halteres': ['supino inclinado', 'inclinado', 'halteres peito'],
  'supino-maquina': ['supino maquina', 'supino articulado', 'chest press'],
  'crucifixo-polia': ['crossover', 'cross over', 'crucifixo', 'polia peito'],
  'peck-deck': ['peck deck', 'voador', 'fly maquina'],
  'puxada-alta': ['puxada alta', 'puxada frente', 'pulley frente', 'lat pulldown', 'puxador'],
  'remada-curvada': ['remada curvada', 'remada barra'],
  'remada-baixa': ['remada baixa', 'remada triangulo', 'remada sentada'],
  'remada-serrote': ['serrote', 'remada unilateral', 'remada halter'],
  'pulldown-corda': ['pulldown', 'pull down'],
  'agachamento-livre': ['agachamento', 'agachamento livre', 'squat'],
  'leg-press-45': ['leg press', 'leg 45', 'legpress'],
  'hack-squat': ['hack', 'hack squat', 'agachamento hack'],
  'cadeira-extensora': ['extensora', 'cadeira extensora'],
  'mesa-flexora': ['flexora', 'mesa flexora', 'cadeira flexora'],
  'stiff-halteres': ['stiff', 'terra romeno', 'rdl', 'levantamento terra'],
  'panturrilha-pe': ['panturrilha', 'gemeos'],
  'desenvolvimento-halteres': ['desenvolvimento', 'ombro halteres', 'shoulder press'],
  'desenvolvimento-maquina': ['desenvolvimento maquina'],
  'elevacao-lateral': ['elevacao lateral', 'lateral ombro'],
  'face-pull': ['face pull', 'posterior de ombro'],
  'rosca-direta-barra': ['rosca direta', 'rosca barra', 'biceps barra'],
  'rosca-martelo': ['rosca martelo', 'martelo'],
  'rosca-scott': ['rosca scott', 'scott'],
  'triceps-corda': ['triceps corda', 'triceps pulley', 'pulley triceps', 'corda'],
  'triceps-testa': ['triceps testa', 'testa'],
  'triceps-frances': ['triceps frances', 'frances'],
  'prancha-isometrica': ['prancha', 'plank'],
  'abdominal-polia': ['abdominal polia', 'abdominal corda', 'crunch']
};

const MUSCLE_KEYWORDS = {
  Peito: ['peito', 'peitoral'],
  Costas: ['costas', 'dorsal', 'dorsais'],
  Pernas: ['perna', 'pernas', 'quadriceps', 'posterior', 'coxa', 'gluteo', 'panturrilha'],
  Ombros: ['ombro', 'ombros', 'deltoide'],
  Bíceps: ['biceps', 'braco'],
  Tríceps: ['triceps'],
  Abdômen: ['abdomen', 'abdominal', 'core', 'barriga']
};

export class GymPilotAI {
  constructor() {
    this.lastInteractionId = null;
  }

  resetSession() {
    this.lastInteractionId = null;
  }

  /**
   * Main entry point. Uses Gemini Interactions API if apiKey is configured, falling back gracefully to Local Engine.
   */
  async ask({ prompt, exercises, activeWorkout, apiKey, model = 'gemini-4-hydrogen' }) {
    if (apiKey && apiKey.trim().length > 10) {
      try {
        return await this.askGemini({ prompt, exercises, activeWorkout, apiKey: apiKey.trim(), model });
      } catch (err) {
        console.warn('[GymPilotAI] Gemini API fallback to Local Engine:', err);
        const local = this.askLocal({ prompt, exercises, activeWorkout });
        return {
          ...local,
          text: `*(Modo local ativado: não foi possível conectar à Gemini API agora — verifique a chave ou a internet.)*\n\n${local.text}`,
          source: 'local-fallback'
        };
      }
    }
    return this.askLocal({ prompt, exercises, activeWorkout });
  }

  /**
   * Calls the Gemini Interactions REST API with structured JSON output.
   */
  async askGemini({ prompt, exercises, activeWorkout, apiKey, model }) {
    const catalogSummary = exercises
      .map((e) => `${e.id}: ${e.name} (${e.muscleGroup} | ${e.equipment} | tags: ${(e.tags || []).join(',')})`)
      .join('\n');

    const workoutSummary = activeWorkout
      ? `Treino atual do usuário: "${activeWorkout.name}" com exercícios: ${activeWorkout.exercises
          .map((item) => {
            const ex = exercises.find((e) => e.id === item.exerciseId);
            return ex ? `${ex.id} (${ex.name})` : item.exerciseId;
          })
          .join(', ')}`
      : 'Nenhum treino selecionado no momento.';

    const systemInstruction = `Você é o GymPilot Coach, um personal trainer virtual especialista em biomecânica, hipertrofia e segurança articular, respondendo sempre em português do Brasil de forma direta, encorajadora e fácil de ler entre as séries na academia.
${workoutSummary}

Catálogo de exercícios disponíveis (use SOMENTE IDs desta lista no JSON):
${catalogSummary}

Regras:
- Responda de forma objetiva (2 a 4 parágrafos curtos ou tópicos).
- Sempre que explicar um exercício ou sugerir substituições (aparelho ocupado, dor articular, variação), retorne os IDs em "suggestedExerciseIds" (até 3 exercícios).
- Se o usuário quiser trocar um exercício específico (ou se houver um equivalente no treino atual), informe o ID do exercício original em "replaceExerciseId" para habilitar o botão de troca com 1 toque.
- Em caso de dor aguda, oriente reduzir carga/interromper e buscar avaliação profissional.`;

    const responseSchema = {
      type: 'object',
      properties: {
        reply: {
          type: 'string',
          description: 'Resposta clara, prática e direta ao usuário em português.'
        },
        replaceExerciseId: {
          type: 'string',
          description: 'ID do exercício do treino atual que deve ser substituído, ou string vazia se não for troca.'
        },
        suggestedExerciseIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Lista de até 3 IDs exatos do catálogo para exibir cards interativos com vídeo e botão de substituição.'
        },
        cardReason: {
          type: 'string',
          description: 'Etiqueta curta explicando por que esses exercícios foram sugeridos (ex: Alternativa segura para o ombro).'
        }
      },
      required: ['reply', 'suggestedExerciseIds']
    };

    const body = {
      model: model || 'gemini-4-hydrogen',
      system_instruction: systemInstruction,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema
      }
    };

    if (this.lastInteractionId) {
      body.previous_interaction_id = this.lastInteractionId;
    }

    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'Api-Revision': '2026-05-20'
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }

    const data = await res.json();
    if (data.id) this.lastInteractionId = data.id;

    // Extract text from Interactions steps schema (with output_text fallback)
    let rawText = data.output_text || '';
    if (!rawText && Array.isArray(data.steps)) {
      const modelSteps = data.steps.filter((s) => s.type === 'model_output');
      const lastStep = modelSteps[modelSteps.length - 1];
      if (lastStep && Array.isArray(lastStep.content)) {
        rawText = lastStep.content
          .filter((c) => c.type === 'text' && c.text)
          .map((c) => c.text)
          .join('\n');
      }
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { reply: rawText || 'Não consegui gerar uma resposta agora.', suggestedExerciseIds: [], replaceExerciseId: '' };
    }

    const validCards = (parsed.suggestedExerciseIds || [])
      .map((id) => exercises.find((e) => e.id === id))
      .filter(Boolean)
      .slice(0, 3)
      .map((ex) => ({
        exerciseId: ex.id,
        replaceExerciseId: parsed.replaceExerciseId || '',
        reason: parsed.cardReason || 'Recomendado pela IA Gemini'
      }));

    return {
      text: parsed.reply,
      cards: validCards,
      source: 'gemini'
    };
  }

  /**
   * Smart Local Knowledge Engine — immediate high-quality responses with zero latency and zero API key needed.
   */
  askLocal({ prompt, exercises, activeWorkout }) {
    const q = normalizeText(prompt);
    const activeIds = (activeWorkout?.exercises || []).map((e) => e.exerciseId);

    // 1. Detect referenced exercise
    let targetExercise = this.detectExercise(q, exercises, activeIds);

    // 2. Detect intents
    const isOccupied = /(ocupad|chei|fila|quebrad|substitu|troca|no lugar|alternativa|sem maquina|sem barra|nao tem)/.test(q);
    const hasPain = /(dor|desconfort|incomod|doendo|fisgad|machuc|estal|lesao)/.test(q);
    const painShoulder = /(ombro|manguito|deltoid)/.test(q);
    const painKnee = /(joelho|patela)/.test(q);
    const painBack = /(lombar|coluna|costas baixa)/.test(q);
    const painWrist = /(punho|pulso|cotovelo)/.test(q);
    const isBreathing = /(respir|ar |soprar|inspir|expir|bracing)/.test(q);
    const isForm = /(como fazer|execuc|postura|tecnica|dica|video|erro|correto|angulo|pegada)/.test(q);

    // Infer exercise from active workout if pain/occupied is mentioned without explicit exercise name
    if (!targetExercise && activeIds.length > 0) {
      if (painShoulder) {
        targetExercise = exercises.find((e) => activeIds.includes(e.id) && (e.muscleGroup === 'Peito' || e.muscleGroup === 'Ombros'));
      } else if (painKnee) {
        targetExercise = exercises.find((e) => activeIds.includes(e.id) && e.muscleGroup === 'Pernas');
      } else if (painBack) {
        targetExercise = exercises.find((e) => activeIds.includes(e.id) && ['agachamento-livre', 'remada-curvada', 'stiff-halteres'].includes(e.id));
      } else if (isOccupied || isForm || isBreathing) {
        targetExercise = exercises.find((e) => e.id === activeIds[0]);
      }
    }

    // Detect muscle group if still no specific exercise
    let detectedGroup = null;
    if (!targetExercise) {
      for (const [group, kws] of Object.entries(MUSCLE_KEYWORDS)) {
        if (kws.some((kw) => q.includes(kw))) {
          detectedGroup = group;
          break;
        }
      }
    }

    // CASE A: Discomfort / Joint Pain
    if (hasPain) {
      let jointTag = null;
      let jointAdvice = '';
      if (painShoulder) {
        jointTag = 'shoulder_safe';
        jointAdvice = 'Mantenha os cotovelos a ~45° em relação ao tronco (nunca abertos em 90°), retraia as escápulas e priorize pegada neutra ou movimento guiado.';
      } else if (painKnee) {
        jointTag = 'knee_safe';
        jointAdvice = 'Evite deixar os joelhos caírem para dentro, controle a velocidade da descida e priorize exercícios com menor cisalhamento anterior do joelho.';
      } else if (painBack) {
        jointTag = 'lower_back_safe';
        jointAdvice = 'Evite cargas axiais diretas na coluna hoje. Prefira aparelhos com apoio de tronco ou encosto firme e ative o core antes de cada repetição.';
      } else if (painWrist) {
        jointTag = 'dumbbell';
        jointAdvice = 'Troque barras retas por halteres com pegada neutra (martelo) ou polia com corda para manter punhos e cotovelos alinhados.';
      }

      const groupToMatch = targetExercise?.muscleGroup || detectedGroup || (painKnee ? 'Pernas' : painShoulder ? 'Peito' : 'Costas');
      let candidates = [];
      if (targetExercise) {
        candidates = (targetExercise.substitutes || [])
          .map((id) => exercises.find((e) => e.id === id))
          .filter(Boolean);
      }
      const sameGroupSafe = exercises.filter(
        (e) =>
          e.muscleGroup === groupToMatch &&
          e.id !== targetExercise?.id &&
          (!jointTag || (e.tags || []).includes(jointTag))
      );

      // Merge prioritizing joint-safe tags
      const merged = [...sameGroupSafe, ...candidates].filter(
        (ex, idx, arr) => ex && ex.id !== targetExercise?.id && arr.findIndex((x) => x.id === ex.id) === idx
      );
      const picks = merged.slice(0, 2);

      const intro = targetExercise
        ? `Sentir desconforto no **${targetExercise.name}** é sinal para ajustar a mecânica ou trocar o estímulo hoje.`
        : `Se há desconforto articular, reduza a carga imediatamente e escolha variações com trajetória mais amigável.`;

      const text = `${intro}\n\n**Ajuste imediato:** ${jointAdvice || 'Diminua a carga em 20%, controle o tempo excêntrico e pare imediatamente se houver dor aguda.'}\n\nSeparei alternativas mais confortáveis para você trocar direto no seu treino (lembre-se: se a dor persistir, procure um profissional de saúde):`;

      return {
        text,
        cards: picks.map((ex) => ({
          exerciseId: ex.id,
          replaceExerciseId: targetExercise && activeIds.includes(targetExercise.id) ? targetExercise.id : '',
          reason: painShoulder ? 'Mais amigável para o ombro' : painKnee ? 'Menor impacto no joelho' : painBack ? 'Poupa a lombar' : 'Alternativa articular segura'
        })),
        source: 'local'
      };
    }

    // CASE B: Equipment Occupied / Swap Request
    if (isOccupied && targetExercise) {
      const subs = (targetExercise.substitutes || [])
        .map((id) => exercises.find((e) => e.id === id))
        .filter(Boolean)
        .slice(0, 3);

      const text = `Sem problemas! Como **${targetExercise.name}** está indisponível, você pode manter exatamente o mesmo estímulo em **${targetExercise.muscleGroup}** usando uma destas equivalências biomecânicas:\n\nToque em **"Substituir no meu treino atual"** no card abaixo para atualizar sua ficha agora mesmo.`;

      return {
        text,
        cards: subs.map((ex) => ({
          exerciseId: ex.id,
          replaceExerciseId: activeIds.includes(targetExercise.id) ? targetExercise.id : '',
          reason: `Substituto direto para ${targetExercise.name}`
        })),
        source: 'local'
      };
    }

    // CASE C: Breathing & Bracing
    if (isBreathing) {
      if (targetExercise) {
        const text = `**Respiração no ${targetExercise.name}:**\n${targetExercise.breathing}\n\n**Postura chave:** ${targetExercise.postureTip}\n\nVeja o vídeo e os passos rápidos abaixo para conferir o ritmo ideal:`;
        return {
          text,
          cards: [{
            exerciseId: targetExercise.id,
            replaceExerciseId: '',
            reason: 'Guia de execução e respiração'
          }],
          source: 'local'
        };
      }
      return {
        text: `**Regra de ouro da respiração na musculação:**\n• **Inspire** na fase excêntrica (quando alonga ou desce o peso) e trave levemente o abdômen.\n• **Expire** na fase concêntrica (quando empurra ou puxa a carga).\n• Em exercícios pesados como Agachamento e Remada Curvada, use o *bracing*: puxe o ar para a barriga e contraia o core antes de descer para proteger a coluna.`,
        cards: [],
        source: 'local'
      };
    }

    // CASE D: Execution / Form / Exercise Question
    if (targetExercise) {
      const stepsText = (targetExercise.steps || []).map((s, i) => `${i + 1}. ${s}`).join('\n');
      const text = `**Como executar ${targetExercise.name}:**\n${stepsText}\n\n**Respiração:** ${targetExercise.breathing}\n**Dica de postura:** ${targetExercise.postureTip}`;
      return {
        text,
        cards: [{
          exerciseId: targetExercise.id,
          replaceExerciseId: '',
          reason: 'Demonstração visual e vídeo'
        }],
        source: 'local'
      };
    }

    // CASE E: Muscle group recommendation
    if (detectedGroup) {
      const groupExercises = exercises.filter((e) => e.muscleGroup === detectedGroup).slice(0, 3);
      return {
        text: `Aqui estão excelentes opções para **${detectedGroup}** com alto retorno hipertrófico. Você pode ver o vídeo direto aqui ou adicionar ao seu treino atual:`,
        cards: groupExercises.map((ex) => ({
          exerciseId: ex.id,
          replaceExerciseId: '',
          reason: `Destaque para ${detectedGroup}`
        })),
        source: 'local'
      };
    }

    // CASE F: General Helpful Fallback
    const suggested = activeIds.length > 0
      ? exercises.filter((e) => activeIds.includes(e.id)).slice(0, 1)
      : [exercises[0]].filter(Boolean);

    return {
      text: `Posso te ajudar durante o treino! Pergunte coisas como:\n• *"O supino reto está ocupado, o que faço no lugar?"*\n• *"Sinto desconforto no ombro no desenvolvimento"*\n• *"Como respirar no agachamento livre?"*\n• *"Quais exercícios bons para costas sem forçar a lombar?"*\n\n${suggested.length ? `Se quiser revisar o vídeo do seu exercício em destaque (**${suggested[0].name}**), ele já está aqui abaixo:` : ''}`,
      cards: suggested.map((ex) => ({
        exerciseId: ex.id,
        replaceExerciseId: '',
        reason: 'Exercício do seu treino'
      })),
      source: 'local'
    };
  }

  detectExercise(normalizedQuery, exercises, activeIds) {
    // 1. Direct name match (longest name first)
    const sorted = [...exercises].sort((a, b) => b.name.length - a.name.length);
    for (const ex of sorted) {
      const normName = normalizeText(ex.name);
      if (normalizedQuery.includes(normName)) return ex;
    }
    // 2. Alias match (prefer exercises in active workout on tie)
    let matched = null;
    for (const [id, aliases] of Object.entries(EXERCISE_ALIASES)) {
      if (aliases.some((alias) => normalizedQuery.includes(alias))) {
        const ex = exercises.find((e) => e.id === id);
        if (ex) {
          if (activeIds.includes(ex.id)) return ex;
          if (!matched) matched = ex;
        }
      }
    }
    return matched;
  }
}
