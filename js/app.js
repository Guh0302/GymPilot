/**
 * GymPilot — Main PWA Application Controller
 */

import { renderMuscleMapSVG, renderExerciseSVG, parseYouTubeUrl } from './svg-assets.js';
import { loadAppState, saveAppState, getLastPerformance, getPersonalRecords } from './storage.js';
import { GOAL_PRESETS, getSuggestedSplits } from './splits.js';
import {
  WEEKDAY_SHORT,
  toLocalDateKey,
  resolvePlannedWeekdays,
  groupHistoryByDate,
  getWeekDays,
  getWeeklyProgress,
  getMonthCalendarData,
  computeStreakMetrics,
  formatLongDatePT
} from './calendar.js';
import { GymPilotAI } from './ai-assistant.js';

const MUSCLE_GROUPS = ['Todos', 'Peito', 'Costas', 'Pernas', 'Ombros', 'Bíceps', 'Tríceps', 'Abdômen'];

const MUSCLE_GROUP_COLORS = {
  Peito: '#FF5722',
  Costas: '#38BDF8',
  Pernas: '#A855F7',
  Ombros: '#F59E0B',
  Bíceps: '#EC4899',
  Tríceps: '#10B981',
  Abdômen: '#06B6D4'
};

function getMuscleAccentColor(group) {
  return MUSCLE_GROUP_COLORS[group] || '#FF5722';
}

const aiEngine = new GymPilotAI();

const app = {
  state: null,
  baseExercises: [],
  muscleLabels: {},
  currentTab: 'workout',
  deferredInstallPrompt: null,
  workoutTimerInterval: null,
  restTimer: {
    total: 0,
    remaining: 0,
    interval: null
  },
  aiBusy: false,
  calendarViewMode: 'monthly', // 'monthly' | 'weekly'
  calendarCursor: new Date(),
  selectedDateKey: toLocalDateKey(new Date()),
  wizardState: {
    days: 4,
    goal: 'hipertrofia'
  }
};

// ============================================================================
// Utilities & Formatting
// ============================================================================
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatSimpleMarkdown(text) {
  const escaped = escapeHtml(text);
  const lines = escaped.split('\n');
  const html = lines
    .map((line) => {
      let l = line
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>');
      if (l.trim().startsWith('• ') || l.trim().startsWith('- ')) {
        return `<div style="padding-left:10px;margin:3px 0;">• ${l.trim().slice(2)}</div>`;
      }
      return l.trim() ? `<p>${l}</p>` : '';
    })
    .join('');
  return html;
}

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDateBR(iso) {
  try {
    return new Date(iso).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

function getAllExercises() {
  return [...app.baseExercises, ...(app.state?.customExercises || [])];
}

function getExerciseById(id) {
  return getAllExercises().find((e) => e.id === id) || null;
}

function getActiveWorkout() {
  const list = app.state?.workouts || [];
  if (!list.length) return null;
  return list.find((w) => w.id === app.state.activeWorkoutId) || list[0];
}

function formatMuscleList(ids = []) {
  return ids.map((id) => app.muscleLabels[id] || id).join(', ');
}

function showToast(msg) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-6px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 2600);
}

function playRestBeep() {
  try {
    if (navigator.vibrate) navigator.vibrate([120, 80, 120]);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [880, 1174].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, ctx.currentTime + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.16);
      osc.stop(ctx.currentTime + idx * 0.16 + 0.16);
    });
  } catch {
    // Ignore audio context blocks
  }
}

async function persist() {
  await saveAppState(app.state);
}

// ============================================================================
// Bootstrap & PWA Setup
// ============================================================================
async function init() {
  // Register Service Worker (network-first v4 for instant updates + offline PWA support)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch((err) => {
        console.warn('[SW] Registration skipped:', err);
      });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    app.deferredInstallPrompt = e;
    document.getElementById('btn-install-pwa')?.classList.remove('hidden');
  });

  // Load structured exercises JSON
  try {
    const res = await fetch('./data/exercises.json');
    const json = await res.json();
    app.baseExercises = json.exercises || [];
    app.muscleLabels = json.muscleLabels || {};
  } catch (err) {
    console.error('[Data] Failed to fetch exercises.json:', err);
    showToast('Erro ao carregar biblioteca de exercícios. Use um servidor local (start-server.ps1).');
  }

  // Load persistent state
  app.state = await loadAppState();

  // Seed initial balanced plan if empty
  if (!app.state.workouts || app.state.workouts.length === 0) {
    const defaultPlan = getSuggestedSplits(4, 'hipertrofia')[0];
    app.state.workouts = defaultPlan.workouts;
    app.state.activeWorkoutId = defaultPlan.workouts[0]?.id || null;
    app.state.profile.activePlanName = defaultPlan.title;
    await persist();
  }

  // Seed welcome AI message if empty
  if (!app.state.chatHistory || app.state.chatHistory.length === 0) {
    app.state.chatHistory = [
      {
        id: 'welcome-msg',
        role: 'assistant',
        source: 'local',
        ts: new Date().toISOString(),
        text: 'Fala, atleta! Sou o **GymPilot Coach**. Pode mandar dúvidas sobre postura, respiração, desconforto articular ou avisar quando um aparelho estiver ocupado — eu te envio o vídeo da execução e o botão para trocar direto no treino!',
        cards: []
      }
    ];
  }

  app.wizardState = {
    days: app.state.profile.daysPerWeek || 4,
    goal: app.state.profile.goal || 'hipertrofia'
  };

  bindGlobalEvents();
  updateHeaderSubtitle();
  document.getElementById('fab-ai')?.classList.add('above-dock');
  renderAll();
  startElapsedTicker();

  // Open Weekly Frequency Wizard automatically on first run
  if (!app.state.profile.onboardingDone) {
    openFrequencyWizard(true);
  }
}

function bindGlobalEvents() {
  // Bottom Navigation
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
    });
  });

  // Header buttons
  document.getElementById('btn-open-wizard').addEventListener('click', () => openFrequencyWizard(false));
  document.getElementById('btn-open-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-install-pwa').addEventListener('click', async () => {
    if (!app.deferredInstallPrompt) return;
    app.deferredInstallPrompt.prompt();
    await app.deferredInstallPrompt.userChoice;
    app.deferredInstallPrompt = null;
    document.getElementById('btn-install-pwa').classList.add('hidden');
  });

  // Floating AI Button
  document.getElementById('fab-ai').addEventListener('click', () => {
    switchTab('assistant');
    setTimeout(() => {
      document.getElementById('ai-chat-input')?.focus();
    }, 150);
  });

  // Rest Timer presets & controls
  document.querySelectorAll('[data-rest]').forEach((btn) => {
    btn.addEventListener('click', () => startRestTimer(Number(btn.dataset.rest)));
  });
  document.querySelectorAll('[data-rest-delta]').forEach((btn) => {
    btn.addEventListener('click', () => adjustRestTimer(Number(btn.dataset.restDelta)));
  });
  document.getElementById('btn-stop-rest').addEventListener('click', stopRestTimer);

  // Modal Backdrop Close
  const modalRoot = document.getElementById('modal-root');
  modalRoot.addEventListener('click', (e) => {
    if (e.target === modalRoot) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

function updateHeaderSubtitle() {
  const goalLabel = GOAL_PRESETS[app.state.profile.goal]?.label || 'Hipertrofia';
  const days = app.state.profile.daysPerWeek || app.state.workouts.length || 4;
  document.getElementById('header-subtitle').textContent = `${goalLabel} • ${days}x/semana`;
}

function switchTab(tabName) {
  const normalizedTab = tabName === 'history' ? 'calendar' : tabName;
  app.currentTab = normalizedTab;
  document.querySelectorAll('.nav-item').forEach((btn) => {
    const active = btn.dataset.tab === normalizedTab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.view').forEach((v) => {
    v.classList.toggle('active', v.id === `view-${normalizedTab}`);
  });

  // Toggle Rest Dock & FAB visibility smartly
  const restDock = document.getElementById('rest-timer-dock');
  const fabAi = document.getElementById('fab-ai');
  const restRunning = app.restTimer.remaining > 0;

  if (normalizedTab === 'workout') {
    restDock.classList.remove('hidden');
    fabAi.classList.remove('hidden');
    fabAi.classList.add('above-dock');
  } else if (normalizedTab === 'assistant') {
    restDock.classList.add('hidden');
    fabAi.classList.add('hidden');
    fabAi.classList.remove('above-dock');
  } else {
    restDock.classList.toggle('hidden', !restRunning);
    fabAi.classList.remove('hidden');
    fabAi.classList.toggle('above-dock', restRunning);
  }

  renderCurrentTab();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderAll() {
  renderWorkoutView();
  renderPlansView();
  renderAssistantView();
  renderCalendarView();
}

function renderCurrentTab() {
  if (app.currentTab === 'workout') renderWorkoutView();
  else if (app.currentTab === 'plans') renderPlansView();
  else if (app.currentTab === 'assistant') renderAssistantView();
  else if (app.currentTab === 'calendar') renderCalendarView();
}

// ============================================================================
// Rest Timer Logic
// ============================================================================
function startRestTimer(seconds) {
  stopRestTimer(false);
  app.restTimer.total = seconds;
  app.restTimer.remaining = seconds;
  updateRestTimerUI();

  app.restTimer.interval = setInterval(() => {
    app.restTimer.remaining -= 1;
    if (app.restTimer.remaining <= 0) {
      stopRestTimer(true);
      playRestBeep();
      showToast('Descanso concluído! Bora para a próxima série 💪');
    } else {
      updateRestTimerUI();
    }
  }, 1000);
}

function adjustRestTimer(delta) {
  if (app.restTimer.remaining <= 0) return;
  app.restTimer.remaining = Math.max(5, app.restTimer.remaining + delta);
  app.restTimer.total = Math.max(app.restTimer.total, app.restTimer.remaining);
  updateRestTimerUI();
}

function stopRestTimer(silent = false) {
  if (app.restTimer.interval) {
    clearInterval(app.restTimer.interval);
    app.restTimer.interval = null;
  }
  app.restTimer.remaining = 0;
  app.restTimer.total = 0;
  updateRestTimerUI();
  if (!silent && app.currentTab !== 'workout') {
    document.getElementById('rest-timer-dock').classList.add('hidden');
  }
}

function updateRestTimerUI() {
  const idleBar = document.getElementById('rest-idle-bar');
  const activeBar = document.getElementById('rest-active-bar');
  const countdownEl = document.getElementById('rest-countdown');
  const fillEl = document.getElementById('rest-progress-fill');
  const dock = document.getElementById('rest-timer-dock');

  if (app.restTimer.remaining > 0) {
    if (app.currentTab !== 'assistant') {
      dock.classList.remove('hidden');
      document.getElementById('fab-ai')?.classList.add('above-dock');
    }
    idleBar.classList.add('hidden');
    activeBar.classList.remove('hidden');
    countdownEl.textContent = formatDuration(app.restTimer.remaining);
    const pct = Math.max(0, Math.min(100, (app.restTimer.remaining / app.restTimer.total) * 100));
    fillEl.style.width = `${pct}%`;
  } else {
    idleBar.classList.remove('hidden');
    activeBar.classList.add('hidden');
    if (app.currentTab !== 'workout') {
      document.getElementById('fab-ai')?.classList.remove('above-dock');
    }
  }
}

// ============================================================================
// Active Workout Session Helper
// ============================================================================
function ensureActiveSession(workout) {
  if (!workout) return null;
  if (!app.state.activeSession || app.state.activeSession.workoutId !== workout.id) {
    const entries = {};
    for (const item of workout.exercises) {
      entries[item.exerciseId] = createInitialSets(item);
    }
    app.state.activeSession = {
      workoutId: workout.id,
      startedAt: null, // starts when user clicks Start or checks first set
      entries
    };
  } else {
    // Ensure any newly added/swapped exercises exist in entries
    for (const item of workout.exercises) {
      if (!app.state.activeSession.entries[item.exerciseId]) {
        app.state.activeSession.entries[item.exerciseId] = createInitialSets(item);
      }
    }
  }
  return app.state.activeSession;
}

function createInitialSets(workoutItem) {
  const last = getLastPerformance(app.state.history, workoutItem.exerciseId);
  const defaultReps = parseInt(String(workoutItem.targetReps || '10').split('-')[0], 10) || 10;
  const defaultWeight = last ? last.weight : '';
  const count = Math.max(1, Number(workoutItem.targetSets) || 3);
  return Array.from({ length: count }, () => ({
    weight: defaultWeight,
    reps: last?.reps || defaultReps,
    done: false
  }));
}

function startElapsedTicker() {
  if (app.workoutTimerInterval) clearInterval(app.workoutTimerInterval);
  app.workoutTimerInterval = setInterval(() => {
    const el = document.getElementById('session-elapsed');
    if (el && app.state?.activeSession?.startedAt) {
      const sec = Math.floor((Date.now() - app.state.activeSession.startedAt) / 1000);
      el.textContent = formatDuration(sec);
    }
  }, 1000);
}

// ============================================================================
// TAB 1: WORKOUT LOGGER VIEW
// ============================================================================
function renderWorkoutView() {
  const container = document.getElementById('view-workout');
  const workouts = app.state.workouts || [];

  if (!workouts.length) {
    container.innerHTML = `
      <div class="empty-box">
        <h3>Nenhum treino configurado</h3>
        <p>Escolha sua frequência semanal para receber uma divisão pronta ou crie seu treino do zero.</p>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:14px;">
          <button class="btn btn-primary" id="empty-open-wizard">Montar Plano Semanal</button>
        </div>
      </div>
    `;
    container.querySelector('#empty-open-wizard')?.addEventListener('click', () => openFrequencyWizard(false));
    return;
  }

  const activeWorkout = getActiveWorkout();
  app.state.activeWorkoutId = activeWorkout.id;
  const session = ensureActiveSession(activeWorkout);
  const plannedWeekdays = resolvePlannedWeekdays(app.state);
  const weekly = getWeeklyProgress(
    app.state.history || [],
    app.state.profile.daysPerWeek || 4,
    plannedWeekdays
  );

  // Compute progress
  let totalSets = 0;
  let doneSets = 0;
  let sessionVolume = 0;
  for (const item of activeWorkout.exercises) {
    const rows = session.entries[item.exerciseId] || [];
    totalSets += rows.length;
    for (const r of rows) {
      if (r.done) {
        doneSets += 1;
        sessionVolume += (Number(r.weight) || 0) * (Number(r.reps) || 0);
      }
    }
  }
  const pct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0;
  const elapsedSec = session.startedAt ? Math.floor((Date.now() - session.startedAt) / 1000) : 0;
  const isSessionStarted = Boolean(session.startedAt) || doneSets > 0;

  // Split Selector Pills
  const pillsHtml = workouts
    .map((w, i) => {
      const shortLabel = w.name.split('—')[0].trim() || `Treino ${String.fromCharCode(65 + i)}`;
      const subLabel = w.focus || `${w.exercises.length} exerc.`;
      return `
        <button class="split-pill ${w.id === activeWorkout.id ? 'active' : ''}" data-select-workout="${w.id}">
          ${escapeHtml(shortLabel)}
          <span>${escapeHtml(subLabel)}</span>
        </button>
      `;
    })
    .join('');

  // Exercise Cards
  const cardsHtml = activeWorkout.exercises
    .map((item) => {
      const ex = getExerciseById(item.exerciseId);
      if (!ex) return '';
      const sets = session.entries[ex.id] || [];
      const allDone = sets.length > 0 && sets.every((s) => s.done);
      const last = getLastPerformance(app.state.history, ex.id);
      const note = app.state.exerciseNotes[ex.id] || '';
      const primaryNames = formatMuscleList(ex.primaryMuscles);
      const secondaryNames = formatMuscleList(ex.secondaryMuscles);

      const setsRowsHtml = sets
        .map(
          (s, idx) => `
          <div class="set-row ${s.done ? 'done' : ''}">
            <div class="set-num">${idx + 1}</div>
            <div class="set-input-wrap">
              <input type="number" inputmode="decimal" step="0.5" min="0" class="set-input"
                placeholder="0" value="${escapeHtml(s.weight)}"
                data-set-field="weight" data-ex-id="${ex.id}" data-set-idx="${idx}" aria-label="Carga série ${idx + 1}" />
              <span class="set-unit">kg</span>
            </div>
            <div class="set-input-wrap">
              <input type="number" inputmode="numeric" min="0" class="set-input"
                placeholder="10" value="${escapeHtml(s.reps)}"
                data-set-field="reps" data-ex-id="${ex.id}" data-set-idx="${idx}" aria-label="Repetições série ${idx + 1}" />
              <span class="set-unit">rep</span>
            </div>
            <button class="set-check-btn ${s.done ? 'checked' : ''}"
              data-toggle-set="${ex.id}" data-set-idx="${idx}" data-rest-sec="${item.restSec || 90}"
              aria-label="Marcar série ${idx + 1} como concluída" aria-pressed="${s.done}">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </button>
          </div>
        `
        )
        .join('');

      const groupColor = getMuscleAccentColor(ex.muscleGroup);

      return `
        <article class="exercise-card ${allDone ? 'all-done' : ''}" data-card-ex="${ex.id}"
          style="background:#151922;border:1px solid ${allDone ? 'rgba(255,87,34,0.48)' : 'rgba(255,255,255,0.08)'};border-left:4px solid ${groupColor};border-radius:18px;">
          <div class="ex-muscle-group-pill" style="background:${groupColor}22;color:${groupColor};border:1px solid ${groupColor}55;">
            <span style="width:7px;height:7px;border-radius:50%;background:${groupColor};display:inline-block;"></span>
            ${escapeHtml(ex.muscleGroup)}
          </div>
          <div class="exercise-card-header">
            <div class="ex-visual-pair">
              <div class="ex-svg-thumb" data-open-video="${ex.id}" title="Ver ilustração e vídeo">
                ${renderExerciseSVG(ex.svgType)}
              </div>
              <div class="ex-muscle-thumb" data-open-video="${ex.id}" title="Ver mapa muscular">
                ${renderMuscleMapSVG(ex.primaryMuscles, ex.secondaryMuscles, { compact: true })}
              </div>
            </div>
            <div class="ex-header-info">
              <div>
                <h3 class="ex-name" style="color:#F8FAFC;">${escapeHtml(ex.name)}</h3>
                <div class="ex-muscles-label" style="color:#94A3B8;">
                  <strong style="color:#FF8A00;">${escapeHtml(primaryNames)}</strong>${secondaryNames ? ` • ${escapeHtml(secondaryNames)}` : ''}
                </div>
                <div class="ex-muscles-label" style="color:#94A3B8;">Meta: ${item.targetSets}×${escapeHtml(item.targetReps)} • ${escapeHtml(ex.equipment)}</div>
              </div>
              <div class="ex-last-record">
                ${
                  last
                    ? `Última vez: ${last.weight} kg × ${last.reps} reps`
                    : `Sem registro anterior • Novo PR!`
                }
              </div>
            </div>
          </div>

          <div class="ex-quick-actions">
            <button class="ex-action-btn video-btn" data-open-video="${ex.id}">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
              Ver Vídeo
            </button>
            <button class="ex-action-btn swap-btn" data-open-swap="${ex.id}">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/>
                <polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/>
              </svg>
              Trocar Exercício
            </button>
          </div>

          <div class="sets-table">
            <div class="sets-header-row">
              <span>Série</span>
              <span>Carga</span>
              <span>Reps</span>
              <span>Feito</span>
            </div>
            ${setsRowsHtml}
          </div>

          <div class="sets-footer-row">
            <button class="btn btn-ghost btn-xs" data-add-set="${ex.id}">+ Adicionar Série</button>
            ${
              sets.length > 1
                ? `<button class="btn btn-ghost btn-xs" data-remove-set="${ex.id}">− Remover Série</button>`
                : ''
            }
          </div>

          <div class="ex-notes-box">
            <div class="ex-notes-label">
              <span>📝 Anotações do exercício (salvo p/ próximos treinos)</span>
              <span id="note-saved-${ex.id}" style="color:var(--accent);opacity:0;transition:opacity 0.2s;">Salvo ✓</span>
            </div>
            <textarea class="ex-notes-input" rows="2" data-note-ex="${ex.id}"
              placeholder="Ex: Banco no nível 3, pegada fechada, subir carga semana que vem...">${escapeHtml(note)}</textarea>
          </div>
        </article>
      `;
    })
    .join('');

  container.innerHTML = `
    <!-- Hero Banner do Treino do Dia -->
    <div class="hero-workout-banner">
      <div class="hero-eyebrow-row">
        <span class="hero-badge">🔥 Treino do Dia</span>
        <span class="hero-timer-chip">⏱ <span id="session-elapsed">${formatDuration(elapsedSec)}</span></span>
      </div>

      <h2 class="hero-title">${escapeHtml(activeWorkout.name)}</h2>
      <p class="hero-subtitle">${escapeHtml(activeWorkout.focus || 'Sessão personalizada')} • ${activeWorkout.exercises.length} exercícios</p>

      <div class="hero-weekly-strip">
        <div class="hero-weekly-top">
          <span style="color:#F8FAFC;">Progresso da Semana</span>
          <span style="color:#FF8A00;font-variant-numeric:tabular-nums;">${weekly.completedCount} de ${weekly.targetCount} treinos (${weekly.pct}%)</span>
        </div>
        <div class="progress-bar-wrap" style="margin-bottom:0;height:8px;">
          <div class="progress-bar-fill" style="width:${weekly.pct}%;"></div>
        </div>
      </div>

      ${
        isSessionStarted
          ? `
            <div class="hero-session-stats">
              <span class="meta-tag accent">${doneSets}/${totalSets} séries (${pct}%)</span>
              <span class="meta-tag orange">${sessionVolume.toLocaleString('pt-BR')} kg vol.</span>
            </div>
            <div class="progress-bar-wrap" style="margin-bottom:14px;">
              <div class="progress-bar-fill" style="width:${pct}%;"></div>
            </div>
          `
          : ''
      }

      <div class="banner-actions">
        <button class="btn btn-hero-cta" id="btn-finish-workout">
          ${
            doneSets > 0
              ? '✓ Finalizar e Salvar Treino'
              : session.startedAt
                ? '⏱ Treino em Andamento — Finalizar'
                : '▶ Iniciar Treino'
          }
        </button>
        <button class="btn btn-secondary" id="btn-add-quick-ex" title="Adicionar exercício ao treino atual" style="min-height:54px;border-radius:16px;">+ Exerc.</button>
      </div>
    </div>

    <div class="split-scroller">${pillsHtml}</div>

    <div class="exercise-list">
      ${cardsHtml || '<div class="empty-box"><p>Este treino ainda não tem exercícios. Toque em "+ Exerc." acima.</p></div>'}
    </div>
  `;

  // Bind Workout View events
  container.querySelectorAll('[data-select-workout]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      app.state.activeWorkoutId = btn.dataset.selectWorkout;
      await persist();
      renderWorkoutView();
    });
  });

  container.querySelectorAll('[data-open-video]').forEach((el) => {
    el.addEventListener('click', () => openVideoModal(el.dataset.openVideo));
  });

  container.querySelectorAll('[data-open-swap]').forEach((el) => {
    el.addEventListener('click', () => openQuickSwapModal(el.dataset.openSwap));
  });

  container.querySelectorAll('[data-set-field]').forEach((inp) => {
    inp.addEventListener('input', async () => {
      const exId = inp.dataset.exId;
      const idx = Number(inp.dataset.setIdx);
      const field = inp.dataset.setField;
      if (session.entries[exId]?.[idx]) {
        session.entries[exId][idx][field] = inp.value;
        await persist();
      }
    });
  });

  container.querySelectorAll('[data-toggle-set]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const exId = btn.dataset.toggleSet;
      const idx = Number(btn.dataset.setIdx);
      const restSec = Number(btn.dataset.restSec) || app.state.settings.defaultRestSec || 90;
      const row = session.entries[exId]?.[idx];
      if (!row) return;

      if (!session.startedAt) session.startedAt = Date.now();
      row.done = !row.done;

      if (row.done) {
        if (navigator.vibrate) navigator.vibrate(25);
        if (app.state.settings.autoStartRest) {
          startRestTimer(restSec);
        }
      }

      await persist();
      renderWorkoutView();
    });
  });

  container.querySelectorAll('[data-add-set]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const exId = btn.dataset.addSet;
      const list = session.entries[exId] || [];
      const prev = list[list.length - 1] || { weight: '', reps: 10 };
      list.push({ weight: prev.weight, reps: prev.reps, done: false });
      session.entries[exId] = list;
      await persist();
      renderWorkoutView();
    });
  });

  container.querySelectorAll('[data-remove-set]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const exId = btn.dataset.removeSet;
      const list = session.entries[exId] || [];
      if (list.length > 1) {
        list.pop();
        await persist();
        renderWorkoutView();
      }
    });
  });

  container.querySelectorAll('[data-note-ex]').forEach((ta) => {
    ta.addEventListener('input', async () => {
      const exId = ta.dataset.noteEx;
      app.state.exerciseNotes[exId] = ta.value;
      await persist();
      const badge = document.getElementById(`note-saved-${exId}`);
      if (badge) {
        badge.style.opacity = '1';
        clearTimeout(badge._t);
        badge._t = setTimeout(() => { badge.style.opacity = '0'; }, 1200);
      }
    });
  });

  container.querySelector('#btn-add-quick-ex')?.addEventListener('click', () => {
    openExercisePickerModal(activeWorkout.id);
  });

  container.querySelector('#btn-finish-workout')?.addEventListener('click', finishActiveWorkout);
}

async function finishActiveWorkout() {
  const workout = getActiveWorkout();
  const session = app.state.activeSession;
  if (!workout || !session) return;

  let doneSets = 0;
  let totalVolume = 0;
  const recordedExercises = [];

  for (const item of workout.exercises) {
    const ex = getExerciseById(item.exerciseId);
    const sets = session.entries[item.exerciseId] || [];
    const completed = sets.filter((s) => s.done);
    doneSets += completed.length;
    for (const s of completed) {
      totalVolume += (Number(s.weight) || 0) * (Number(s.reps) || 0);
    }
    recordedExercises.push({
      exerciseId: item.exerciseId,
      name: ex?.name || item.exerciseId,
      muscleGroup: ex?.muscleGroup || '',
      note: app.state.exerciseNotes[item.exerciseId] || '',
      sets: sets.map((s) => ({
        weight: Number(s.weight) || 0,
        reps: Number(s.reps) || 0,
        done: Boolean(s.done)
      }))
    });
  }

  if (doneSets === 0) {
    if (!session.startedAt) {
      session.startedAt = Date.now();
      await persist();
      renderWorkoutView();
      showToast('Cronômetro do treino iniciado! Marque as séries concluídas.');
    } else {
      showToast('Marque pelo menos 1 série como concluída antes de finalizar.');
    }
    return;
  }

  const now = new Date();
  const dateKey = toLocalDateKey(now);
  const durationSec = session.startedAt ? Math.max(60, Math.floor((Date.now() - session.startedAt) / 1000)) : 1800;
  const record = {
    id: `hist-${Date.now()}`,
    workoutId: workout.id,
    workoutName: workout.name,
    dateISO: now.toISOString(),
    dateKey,
    durationSec,
    totalVolume: Math.round(totalVolume),
    totalSets: doneSets,
    exercises: recordedExercises
  };

  app.state.history.unshift(record);
  app.state.activeSession = null;

  // Automatically update Calendar & persistent Streak metrics
  const plannedDays = resolvePlannedWeekdays(app.state);
  const metrics = computeStreakMetrics(
    app.state.history,
    app.state.profile.daysPerWeek,
    plannedDays,
    app.state.calendar
  );
  app.state.calendar = {
    ...(app.state.calendar || {}),
    bestStreakDays: metrics.bestStreakDays,
    bestStreakWeeks: metrics.bestStreakWeeks,
    lastCompletedDateKey: dateKey
  };
  app.selectedDateKey = dateKey;
  app.calendarCursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  stopRestTimer(true);
  await persist();
  renderAll();
  openWorkoutSummaryModal(record, metrics);
}

// ============================================================================
// TAB 2: CUSTOM WORKOUT BUILDER ("MEUS TREINOS")
// ============================================================================
function renderPlansView() {
  const container = document.getElementById('view-plans');
  const workouts = app.state.workouts || [];

  const splitsHtml = workouts
    .map(
      (w, wIdx) => `
      <div class="builder-split-card" style="background:#151922;border:1px solid rgba(255,255,255,0.08);border-radius:18px;">
        <div class="builder-split-top">
          <div style="min-width:0;flex:1;">
            <h3 style="margin:0;font-size:1.05rem;font-weight:800;color:#F8FAFC;">${escapeHtml(w.name)}</h3>
            <div style="font-size:0.78rem;color:#94A3B8;margin-top:3px;">
              ${escapeHtml(w.focus || 'Divisão personalizada')} • ${w.exercises.length} exercícios
            </div>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="mini-icon-btn" data-edit-split="${w.id}" title="Renomear divisão">✎</button>
            <button class="mini-icon-btn danger" data-delete-split="${w.id}" title="Excluir divisão">✕</button>
          </div>
        </div>

        <div>
          ${w.exercises
            .map((item, idx) => {
              const ex = getExerciseById(item.exerciseId);
              if (!ex) return '';
              return `
                <div class="builder-ex-row">
                  <div class="builder-ex-thumb" data-open-video="${ex.id}">
                    ${renderExerciseSVG(ex.svgType)}
                  </div>
                  <div class="builder-ex-info">
                    <div class="builder-ex-name">${escapeHtml(ex.name)}</div>
                    <div class="builder-ex-sub">
                      ${escapeHtml(ex.muscleGroup)} • ${item.targetSets} séries × ${escapeHtml(item.targetReps)} • ${item.restSec || 90}s
                    </div>
                  </div>
                  <div class="builder-ex-ctrls">
                    <button class="mini-icon-btn" data-move-ex="${w.id}" data-idx="${idx}" data-dir="-1" title="Subir" ${idx === 0 ? 'disabled style="opacity:0.35"' : ''}>↑</button>
                    <button class="mini-icon-btn" data-move-ex="${w.id}" data-idx="${idx}" data-dir="1" title="Descer" ${idx === w.exercises.length - 1 ? 'disabled style="opacity:0.35"' : ''}>↓</button>
                    <button class="mini-icon-btn" data-edit-ex-meta="${w.id}" data-idx="${idx}" title="Editar séries/reps">⚙</button>
                    <button class="mini-icon-btn danger" data-remove-ex="${w.id}" data-idx="${idx}" title="Remover">✕</button>
                  </div>
                </div>
              `;
            })
            .join('')}
          ${w.exercises.length === 0 ? '<p style="font-size:0.84rem;color:var(--text-muted);text-align:center;margin:10px 0;">Nenhum exercício nesta divisão.</p>' : ''}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;">
          <button class="btn btn-secondary btn-sm" data-add-ex-to="${w.id}">+ Adicionar Exercício</button>
          <button class="btn btn-primary btn-sm" data-train-split="${w.id}">Treinar Agora</button>
        </div>
      </div>
    `
    )
    .join('');

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title">Meus Treinos</h2>
        <p class="section-sub">Plano atual: ${escapeHtml(app.state.profile.activePlanName || 'Personalizado')}</p>
      </div>
      <button class="btn btn-primary btn-sm" id="btn-new-split">+ Divisão</button>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;">
      <button class="btn btn-secondary btn-sm" id="btn-plans-wizard">⚡ Sugerir por Dias</button>
      <button class="btn btn-secondary btn-sm" id="btn-new-custom-ex">➕ Exercício Custom</button>
    </div>

    ${splitsHtml}
  `;

  container.querySelector('#btn-new-split').addEventListener('click', () => openEditSplitModal(null));
  container.querySelector('#btn-plans-wizard').addEventListener('click', () => openFrequencyWizard(false));
  container.querySelector('#btn-new-custom-ex').addEventListener('click', () => openCreateCustomExerciseModal(null));

  container.querySelectorAll('[data-open-video]').forEach((el) => {
    el.addEventListener('click', () => openVideoModal(el.dataset.openVideo));
  });

  container.querySelectorAll('[data-edit-split]').forEach((btn) => {
    btn.addEventListener('click', () => openEditSplitModal(btn.dataset.editSplit));
  });

  container.querySelectorAll('[data-delete-split]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.deleteSplit;
      if (app.state.workouts.length <= 1) {
        showToast('Mantenha pelo menos 1 divisão de treino.');
        return;
      }
      app.state.workouts = app.state.workouts.filter((w) => w.id !== id);
      if (app.state.activeWorkoutId === id) {
        app.state.activeWorkoutId = app.state.workouts[0]?.id || null;
      }
      await persist();
      renderAll();
      showToast('Divisão excluída.');
    });
  });

  container.querySelectorAll('[data-add-ex-to]').forEach((btn) => {
    btn.addEventListener('click', () => openExercisePickerModal(btn.dataset.addExTo));
  });

  container.querySelectorAll('[data-train-split]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      app.state.activeWorkoutId = btn.dataset.trainSplit;
      await persist();
      switchTab('workout');
    });
  });

  container.querySelectorAll('[data-move-ex]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const w = app.state.workouts.find((x) => x.id === btn.dataset.moveEx);
      const idx = Number(btn.dataset.idx);
      const dir = Number(btn.dataset.dir);
      const target = idx + dir;
      if (!w || target < 0 || target >= w.exercises.length) return;
      [w.exercises[idx], w.exercises[target]] = [w.exercises[target], w.exercises[idx]];
      await persist();
      renderPlansView();
    });
  });

  container.querySelectorAll('[data-remove-ex]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const w = app.state.workouts.find((x) => x.id === btn.dataset.removeEx);
      const idx = Number(btn.dataset.idx);
      if (!w) return;
      w.exercises.splice(idx, 1);
      await persist();
      renderAll();
      showToast('Exercício removido da divisão.');
    });
  });

  container.querySelectorAll('[data-edit-ex-meta]').forEach((btn) => {
    btn.addEventListener('click', () => openEditExerciseMetaModal(btn.dataset.editExMeta, Number(btn.dataset.idx)));
  });
}

// ============================================================================
// TAB 3: AI VIRTUAL COACH WITH RICH MEDIA VIDEO CARDS
// ============================================================================
function renderAssistantView() {
  const container = document.getElementById('view-assistant');
  const hasGemini = Boolean(app.state.settings.geminiApiKey?.trim());
  const activeWorkout = getActiveWorkout();

  const quickPrompts = [
    'O supino reto está ocupado, o que faço no lugar?',
    'Sinto desconforto no ombro no supino',
    'Como respirar no agachamento livre?',
    'Substituir leg press por dor no joelho',
    'Dica de postura na puxada alta'
  ];

  const messagesHtml = (app.state.chatHistory || [])
    .map((msg) => {
      if (msg.role === 'user') {
        return `<div class="chat-row user"><div class="chat-msg user">${escapeHtml(msg.text)}</div></div>`;
      }
      const cardsHtml = (msg.cards || [])
        .map((card, cIdx) => {
          const ex = getExerciseById(card.exerciseId);
          if (!ex) return '';
          const cardDomId = `chat-vid-${msg.id}-${cIdx}`;
          const canReplace =
            card.replaceExerciseId &&
            activeWorkout?.exercises.some((e) => e.exerciseId === card.replaceExerciseId);
          const alreadyInWorkout = activeWorkout?.exercises.some((e) => e.exerciseId === ex.id);
          const origEx = card.replaceExerciseId ? getExerciseById(card.replaceExerciseId) : null;

          return `
            <div class="chat-rich-card" style="background:#0B0D12;border:1px solid rgba(255,255,255,0.08);border-radius:18px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:9px;">
                <span class="meta-tag accent">${escapeHtml(card.reason || ex.muscleGroup)}</span>
                <span style="font-size:0.72rem;color:#94A3B8;">${escapeHtml(ex.equipment)}</span>
              </div>

              <div class="chat-rich-top">
                <div class="ex-svg-thumb" style="width:62px;height:62px;" data-open-video="${ex.id}">
                  ${renderExerciseSVG(ex.svgType)}
                </div>
                <div class="ex-muscle-thumb" style="width:50px;height:62px;" data-open-video="${ex.id}">
                  ${renderMuscleMapSVG(ex.primaryMuscles, ex.secondaryMuscles, { compact: true })}
                </div>
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:800;font-size:0.95rem;color:#F8FAFC;">${escapeHtml(ex.name)}</div>
                  <div style="font-size:0.75rem;color:#94A3B8;margin-top:2px;">
                    <strong style="color:#FF8A00;">${escapeHtml(formatMuscleList(ex.primaryMuscles))}</strong>
                    ${ex.secondaryMuscles?.length ? ` • ${escapeHtml(formatMuscleList(ex.secondaryMuscles))}` : ''}
                  </div>
                </div>
              </div>

              <div id="${cardDomId}" class="chat-rich-video-wrap hidden"></div>

              <div class="chat-rich-actions">
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                  <button class="btn btn-secondary btn-sm" data-inline-play="${ex.id}" data-target-id="${cardDomId}">
                    ▶ Vídeo no Chat
                  </button>
                  <button class="btn btn-ghost btn-sm" data-open-video="${ex.id}">
                    Passo a Passo
                  </button>
                </div>
                ${
                  canReplace
                    ? `<button class="btn btn-primary btn-sm btn-block" data-ai-swap-old="${card.replaceExerciseId}" data-ai-swap-new="${ex.id}">
                        🔄 Substituir ${escapeHtml(origEx?.name || 'exercício')} no meu treino atual
                      </button>`
                    : `<button class="btn btn-primary btn-sm btn-block" data-ai-add-ex="${ex.id}">
                        ${alreadyInWorkout ? '✓ Já está no treino atual (Ver)' : '➕ Substituir / Adicionar no meu treino atual'}
                      </button>`
                }
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <div class="chat-row assistant">
          <div class="ai-avatar" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z"/>
            </svg>
          </div>
          <div class="chat-msg assistant">
            ${formatSimpleMarkdown(msg.text)}
            ${cardsHtml ? `<div class="chat-rich-list">${cardsHtml}</div>` : ''}
          </div>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="chat-shell">
      <div class="ai-status-bar">
        <div class="ai-badge">
          <span class="ai-badge-dot ${hasGemini ? 'gemini' : ''}"></span>
          <span>${hasGemini ? `Gemini API (${app.state.settings.geminiModel})` : 'IA Local Inteligente (Instantânea)'}</span>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-ghost btn-xs" id="btn-ai-config">${hasGemini ? 'API ✓' : 'Conectar Gemini'}</button>
          <button class="btn btn-ghost btn-xs" id="btn-ai-clear">Limpar</button>
        </div>
      </div>

      <div class="quick-prompts">
        ${quickPrompts.map((p) => `<button class="prompt-chip" data-quick-prompt="${escapeHtml(p)}">${escapeHtml(p)}</button>`).join('')}
      </div>

      <div id="chat-messages-list" class="chat-messages">
        ${messagesHtml}
        ${app.aiBusy ? `<div class="chat-msg assistant" style="opacity:0.75;">⏳ Analisando biomecânica e buscando vídeos...</div>` : ''}
      </div>

      <form id="ai-chat-form" class="chat-composer">
        <input type="text" id="ai-chat-input" class="chat-input" autocomplete="off"
          placeholder="Ex: Supino ocupado, dor no ombro, postura..." />
        <button type="submit" class="chat-send-btn" aria-label="Enviar mensagem" ${app.aiBusy ? 'disabled' : ''}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
          </svg>
        </button>
      </form>
    </div>
  `;

  // Bind chat events
  container.querySelector('#btn-ai-config').addEventListener('click', openSettingsModal);
  container.querySelector('#btn-ai-clear').addEventListener('click', async () => {
    aiEngine.resetSession();
    app.state.chatHistory = [app.state.chatHistory[0]];
    await persist();
    renderAssistantView();
  });

  container.querySelectorAll('[data-quick-prompt]').forEach((btn) => {
    btn.addEventListener('click', () => handleSendAIMessage(btn.dataset.quickPrompt));
  });

  container.querySelector('#ai-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = container.querySelector('#ai-chat-input');
    const txt = inp.value.trim();
    if (!txt || app.aiBusy) return;
    inp.value = '';
    handleSendAIMessage(txt);
  });

  container.querySelectorAll('[data-open-video]').forEach((el) => {
    el.addEventListener('click', () => openVideoModal(el.dataset.openVideo));
  });

  // Inline YouTube player directly inside the chat rich card!
  container.querySelectorAll('[data-inline-play]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ex = getExerciseById(btn.dataset.inlinePlay);
      const wrap = document.getElementById(btn.dataset.targetId);
      if (!ex || !wrap) return;
      if (!wrap.classList.contains('hidden')) {
        wrap.innerHTML = '';
        wrap.classList.add('hidden');
        btn.textContent = '▶ Vídeo no Chat';
        return;
      }
      const isVert = ex.videoOrientation === 'vertical';
      wrap.classList.remove('hidden');
      wrap.innerHTML = ex.videoUrl
        ? `
          <div class="video-frame-wrap ${isVert ? 'vertical' : ''}" style="margin-bottom:0;border:0;border-radius:0;">
            <iframe src="${escapeHtml(ex.videoUrl)}" title="Execução ${escapeHtml(ex.name)}"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
          </div>
        `
        : `<div style="padding:14px;font-size:0.84rem;color:var(--text-secondary);">Sem vídeo cadastrado para este exercício customizado.</div>`;
      btn.textContent = '✕ Fechar Vídeo';
    });
  });

  // 1-Tap Swap from AI Chat Card
  container.querySelectorAll('[data-ai-swap-old]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await applyExerciseSwap(btn.dataset.aiSwapOld, btn.dataset.aiSwapNew);
      btn.textContent = '✓ Substituído no seu treino atual!';
      btn.disabled = true;
    });
  });

  // 1-Tap Add or Replace selector when no specific source exercise was matched
  container.querySelectorAll('[data-ai-add-ex]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const exId = btn.dataset.aiAddEx;
      const activeWorkout = getActiveWorkout();
      if (!activeWorkout) return;
      const exists = activeWorkout.exercises.some((e) => e.exerciseId === exId);
      if (exists) {
        switchTab('workout');
        return;
      }
      // If active workout has an exercise in the same muscle group, offer instant swap or add
      const newEx = getExerciseById(exId);
      const sameGroupItem = activeWorkout.exercises.find((item) => {
        const cur = getExerciseById(item.exerciseId);
        return cur && newEx && cur.muscleGroup === newEx.muscleGroup;
      });
      if (sameGroupItem) {
        await applyExerciseSwap(sameGroupItem.exerciseId, exId);
      } else {
        const preset = GOAL_PRESETS[app.state.profile.goal] || GOAL_PRESETS.hipertrofia;
        activeWorkout.exercises.push({
          exerciseId: exId,
          targetSets: preset.setsIsolation,
          targetReps: preset.repsIsolation,
          restSec: preset.restSec
        });
        await persist();
        renderAll();
        showToast(`${newEx?.name || 'Exercício'} adicionado ao ${activeWorkout.name}!`);
      }
      btn.textContent = '✓ Aplicado ao treino atual!';
      btn.disabled = true;
    });
  });
}

async function handleSendAIMessage(promptText) {
  app.state.chatHistory.push({
    id: `u-${Date.now()}`,
    role: 'user',
    text: promptText,
    ts: new Date().toISOString()
  });
  app.aiBusy = true;
  renderAssistantView();
  window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });

  const response = await aiEngine.ask({
    prompt: promptText,
    exercises: getAllExercises(),
    activeWorkout: getActiveWorkout(),
    apiKey: app.state.settings.geminiApiKey,
    model: app.state.settings.geminiModel
  });

  app.aiBusy = false;
  app.state.chatHistory.push({
    id: `a-${Date.now()}`,
    role: 'assistant',
    text: response.text,
    cards: response.cards || [],
    source: response.source,
    ts: new Date().toISOString()
  });
  // Keep last 40 messages
  if (app.state.chatHistory.length > 40) {
    app.state.chatHistory = app.state.chatHistory.slice(-40);
  }
  await persist();
  renderAssistantView();
  setTimeout(() => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }, 60);
}

async function applyExerciseSwap(oldExId, newExId) {
  const workout = getActiveWorkout();
  if (!workout) return;
  const idx = workout.exercises.findIndex((e) => e.exerciseId === oldExId);
  if (idx === -1) return;

  const newEx = getExerciseById(newExId);
  const oldEx = getExerciseById(oldExId);

  workout.exercises[idx].exerciseId = newExId;

  // Preserve sets count in active session
  if (app.state.activeSession && app.state.activeSession.workoutId === workout.id) {
    const oldSets = app.state.activeSession.entries[oldExId];
    delete app.state.activeSession.entries[oldExId];
    app.state.activeSession.entries[newExId] = createInitialSets({
      ...workout.exercises[idx],
      targetSets: oldSets?.length || workout.exercises[idx].targetSets
    });
  }

  await persist();
  renderAll();
  showToast(`Trocado: ${oldEx?.name || ''} → ${newEx?.name || ''}`);
}

// ============================================================================
// TAB 4: CALENDAR, CONSISTENCY DASHBOARD & HISTORY VIEW
// ============================================================================
function renderCalendarView() {
  const container = document.getElementById('view-calendar');
  const history = app.state.history || [];
  const plannedWeekdays = resolvePlannedWeekdays(app.state);
  const daysPerWeek = app.state.profile.daysPerWeek || plannedWeekdays.length || 4;
  const historyMap = groupHistoryByDate(history);

  const weekly = getWeeklyProgress(history, daysPerWeek, plannedWeekdays);
  const streak = computeStreakMetrics(history, daysPerWeek, plannedWeekdays, app.state.calendar);

  const cursor = app.calendarCursor || new Date();
  const monthData = getMonthCalendarData(cursor.getFullYear(), cursor.getMonth(), history, plannedWeekdays);
  const currentMonthData = getMonthCalendarData(new Date().getFullYear(), new Date().getMonth(), history, plannedWeekdays);
  const weekViewDays = getWeekDays(cursor, historyMap, plannedWeekdays);
  const todayKey = toLocalDateKey(new Date());

  // Keep best streak persisted if improved
  if (
    streak.bestStreakDays > (app.state.calendar?.bestStreakDays || 0) ||
    streak.bestStreakWeeks > (app.state.calendar?.bestStreakWeeks || 0)
  ) {
    app.state.calendar = {
      ...(app.state.calendar || {}),
      bestStreakDays: streak.bestStreakDays,
      bestStreakWeeks: streak.bestStreakWeeks
    };
    persist();
  }

  const checkSvgSmall = `
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="20 6 9 17 4 12"/>
    </svg>
  `;

  // Weekly 7-day dots inside Weekly Progress Card
  const weeklyDotsHtml = weekly.days
    .map(
      (d) => `
      <div class="week-dot-item ${d.isToday ? 'is-today' : ''}" data-cal-select="${d.dateKey}">
        <span class="week-dot-label">${d.letter}</span>
        <span class="week-dot-circle ${d.completed ? 'done' : d.planned ? 'planned' : 'rest'}">
          ${d.completed ? checkSvgSmall : d.dayNum}
        </span>
      </div>
    `
    )
    .join('');

  // Calendar Grid (Monthly or Weekly)
  const isWeekly = app.calendarViewMode === 'weekly';
  const toolbarLabel = isWeekly
    ? `${weekViewDays[0].dayNum} – ${weekViewDays[6].dayNum} ${monthData.shortMonth.slice(0, 3)}`
    : monthData.label;

  const calendarBodyHtml = isWeekly
    ? `
      <div class="cal-week-strip">
        ${weekViewDays
          .map((d) => {
            const cls = [
              'cal-day',
              d.completed ? 'completed' : d.planned ? 'planned' : 'rest',
              d.isToday ? 'today' : '',
              app.selectedDateKey === d.dateKey ? 'selected' : ''
            ]
              .filter(Boolean)
              .join(' ');
            return `
              <button class="${cls}" data-cal-select="${d.dateKey}" aria-label="${d.shortLabel} ${d.dayNum}">
                <span style="font-size:0.68rem;font-weight:700;opacity:0.8;text-transform:uppercase;">${d.shortLabel}</span>
                <span class="cal-day-orb">${d.completed ? checkSvgSmall : d.dayNum}</span>
                ${d.isToday ? '<span class="cal-today-tag">HOJE</span>' : `<span class="cal-day-marker">${d.completed ? '' : d.planned ? '<span class="cal-dot-planned"></span>' : '<span class="cal-dot-rest"></span>'}</span>`}
              </button>
            `;
          })
          .join('')}
      </div>
    `
    : `
      <div class="cal-weekdays">
        ${WEEKDAY_SHORT.map((w) => `<span>${w}</span>`).join('')}
      </div>
      <div class="cal-grid">
        ${monthData.cells
          .map((cell) => {
            if (cell.empty) return `<div class="cal-day empty" aria-hidden="true"></div>`;
            const cls = [
              'cal-day',
              cell.completed ? 'completed' : cell.planned ? 'planned' : 'rest',
              cell.isToday ? 'today' : '',
              app.selectedDateKey === cell.dateKey ? 'selected' : ''
            ]
              .filter(Boolean)
              .join(' ');
            return `
              <button class="${cls}" data-cal-select="${cell.dateKey}" aria-label="Dia ${cell.dayNum}">
                <span class="cal-day-orb">${cell.dayNum}</span>
                ${
                  cell.isToday
                    ? '<span class="cal-today-tag">HOJE</span>'
                    : `<span class="cal-day-marker">${cell.completed ? checkSvgSmall : cell.planned ? '<span class="cal-dot-planned"></span>' : '<span class="cal-dot-rest"></span>'}</span>`
                }
              </button>
            `;
          })
          .join('')}
      </div>
    `;

  // Selected Day Detail Panel
  const selKey = app.selectedDateKey || todayKey;
  const selSessions = historyMap[selKey] || [];
  const selDateObj = new Date(Number(selKey.slice(0, 4)), Number(selKey.slice(5, 7)) - 1, Number(selKey.slice(8, 10)));
  const selIsPlanned = plannedWeekdays.includes(selDateObj.getDay());
  const selTitle = formatLongDatePT(selKey);

  const dayDetailHtml = selSessions.length
    ? `
      <div class="day-detail-panel">
        <div class="day-detail-header">
          <div>
            <div class="day-detail-date">${escapeHtml(selTitle)}</div>
            <div style="font-size:0.78rem;color:var(--accent);font-weight:700;margin-top:2px;">
              ✓ ${selSessions.length} ${selSessions.length === 1 ? 'treino concluído' : 'treinos concluídos'}
            </div>
          </div>
          <button class="btn btn-secondary btn-xs" id="btn-expand-day-modal">Expandir</button>
        </div>
        ${selSessions.map((h) => renderSessionBreakdownHtml(h)).join('')}
      </div>
    `
    : `
      <div class="day-detail-panel">
        <div class="day-detail-header" style="margin-bottom:6px;">
          <div>
            <div class="day-detail-date">${escapeHtml(selTitle)}</div>
            <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:3px;">
              ${
                selIsPlanned
                  ? '📅 Dia planejado de treino — nenhum treino registrado ainda.'
                  : '🌙 Dia de descanso programado para recuperação muscular.'
              }
            </div>
          </div>
          <span class="meta-tag ${selIsPlanned ? 'accent' : ''}">${selIsPlanned ? 'Planejado' : 'Descanso'}</span>
        </div>
        ${
          selKey >= todayKey && selIsPlanned
            ? `<button class="btn btn-primary btn-sm btn-block" id="btn-go-train-now" style="margin-top:10px;">Ir para Treinar Agora</button>`
            : ''
        }
      </div>
    `;

  // Personal Records (preserved from History)
  const prs = Object.values(getPersonalRecords(history))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 6);

  const prHtml = prs.length
    ? `
      <div class="section-header" style="margin-top:6px;">
        <h3 style="margin:0;font-family:var(--font-display);font-size:1.02rem;font-weight:800;">🏆 Maiores Cargas (PRs)</h3>
      </div>
      <div class="pr-list">
        ${prs
          .map(
            (pr) => `
          <div class="pr-chip">
            <div class="pr-name">${escapeHtml(pr.exerciseName)}</div>
            <div class="pr-weight">${pr.weight} kg <span style="font-size:0.78rem;color:var(--text-secondary);">× ${pr.reps}</span></div>
          </div>
        `
          )
          .join('')}
      </div>
    `
    : '';

  const recentHtml = history.length
    ? `
      <div class="section-header">
        <h3 style="margin:0;font-family:var(--font-display);font-size:1.02rem;font-weight:800;">Histórico Recente</h3>
        <span style="font-size:0.76rem;color:var(--text-muted);font-variant-numeric:tabular-nums;">${history.length} total</span>
      </div>
      ${history
        .slice(0, 8)
        .map(
          (h) => `
        <article class="history-card" data-jump-date="${h.dateKey || toLocalDateKey(h.dateISO)}" style="cursor:pointer;">
          <div class="history-top" style="margin-bottom:0;">
            <div>
              <div style="font-family:var(--font-display);font-weight:800;font-size:0.96rem;">${escapeHtml(h.workoutName)}</div>
              <div style="font-size:0.76rem;color:var(--text-secondary);margin-top:3px;">
                ${formatDateBR(h.dateISO)} • ⏱ ${formatDuration(h.durationSec || 0)} • ${h.totalSets || 0} séries
              </div>
            </div>
            <span class="meta-tag accent">${(h.totalVolume || 0).toLocaleString('pt-BR')} kg</span>
          </div>
        </article>
      `
        )
        .join('')}
    `
    : '';

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title">Calendário e Rotina</h2>
        <p class="section-sub">Acompanhe sua constância e treinos salvos</p>
      </div>
      <button class="btn btn-secondary btn-xs" id="btn-config-weekdays">⚙ Dias</button>
    </div>

    <!-- Consistency Summary Panel -->
    <div class="consistency-hero">
      <div class="metric-glow-card streak-card" style="background-color:#151922;border:1px solid rgba(255,255,255,0.08);border-radius:18px;">
        <div class="metric-card-top">
          <div class="metric-icon-badge orange" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>
            </svg>
          </div>
          <span class="meta-tag orange">Streak</span>
        </div>
        <div class="metric-big-num" style="color:#F8FAFC;">${streak.displayValue}<span class="metric-big-unit" style="color:#94A3B8;">${streak.displayUnit}</span></div>
        <div class="metric-title" style="color:#F8FAFC;">Sequência Atual</div>
        <div class="metric-sub" style="color:#94A3B8;">${escapeHtml(streak.subtitle)}</div>
      </div>

      <div class="metric-glow-card month-card" style="background-color:#151922;border:1px solid rgba(255,255,255,0.08);border-radius:18px;">
        <div class="metric-card-top">
          <div class="metric-icon-badge lime" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m9 16 2 2 4-4"/>
            </svg>
          </div>
          <span class="meta-tag accent">${currentMonthData.shortMonth.slice(0, 3)}</span>
        </div>
        <div class="metric-big-num" style="color:#F8FAFC;">${currentMonthData.totalWorkoutsInMonth}<span class="metric-big-unit" style="color:#94A3B8;">${currentMonthData.totalWorkoutsInMonth === 1 ? 'treino' : 'treinos'}</span></div>
        <div class="metric-title" style="color:#F8FAFC;">Total no Mês</div>
        <div class="metric-sub" style="color:#94A3B8;">${currentMonthData.totalVolumeInMonth >= 1000 ? `${(currentMonthData.totalVolumeInMonth / 1000).toFixed(1)}t levantadas` : `${currentMonthData.totalVolumeInMonth} kg no mês`}</div>
      </div>
    </div>

    <!-- Weekly Progress Bar Card -->
    <div class="weekly-goal-card" style="background-color:#151922;border:1px solid rgba(255,255,255,0.08);border-radius:18px;">
      <div class="weekly-goal-head">
        <span class="weekly-goal-title" style="color:#F8FAFC;">Progresso Semanal</span>
        <span class="weekly-goal-count" style="color:#FF8A00;">${weekly.completedCount} de ${weekly.targetCount} treinos concluídos</span>
      </div>
      <div class="progress-bar-wrap" style="margin-bottom:0;">
        <div class="progress-bar-fill" style="width:${weekly.pct}%;"></div>
      </div>
      <div class="weekly-dots-row">
        ${weeklyDotsHtml}
      </div>
    </div>

    <!-- Interactive Calendar Card (Monthly / Weekly) -->
    <div class="calendar-card" style="background:#151922;border:1px solid rgba(255,255,255,0.08);border-radius:18px;">
      <div class="cal-toolbar">
        <div class="cal-nav-group">
          <button class="cal-nav-btn" id="cal-prev" aria-label="Período anterior">‹</button>
          <span class="cal-month-label">${escapeHtml(toolbarLabel)}</span>
          <button class="cal-nav-btn" id="cal-next" aria-label="Próximo período">›</button>
        </div>
        <div class="segmented-control" role="tablist" aria-label="Modo de visualização do calendário">
          <button class="seg-btn ${!isWeekly ? 'active' : ''}" data-cal-mode="monthly">Mensal</button>
          <button class="seg-btn ${isWeekly ? 'active' : ''}" data-cal-mode="weekly">Semanal</button>
        </div>
      </div>

      ${calendarBodyHtml}

      <div class="cal-legend-row">
        <div class="cal-legend-items">
          <span class="cal-legend-pill"><i class="cal-swatch done"></i>Concluído</span>
          <span class="cal-legend-pill"><i class="cal-swatch planned"></i>Planejado</span>
          <span class="cal-legend-pill"><i class="cal-swatch today"></i>Hoje</span>
          <span class="cal-legend-pill"><i class="cal-swatch rest"></i>Descanso</span>
        </div>
        <button class="btn btn-ghost btn-xs" id="cal-go-today" style="min-height:32px;padding:0 10px;font-size:0.74rem;">Hoje</button>
      </div>
    </div>

    <!-- Selected Day Summary Panel -->
    ${dayDetailHtml}

    ${prHtml}
    ${recentHtml}
  `;

  // Bind Calendar Events
  container.querySelector('#btn-config-weekdays').addEventListener('click', openPlannedWeekdaysModal);

  container.querySelectorAll('[data-cal-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.calendarViewMode = btn.dataset.calMode;
      renderCalendarView();
    });
  });

  container.querySelector('#cal-prev').addEventListener('click', () => {
    const d = new Date(app.calendarCursor);
    if (app.calendarViewMode === 'weekly') d.setDate(d.getDate() - 7);
    else d.setMonth(d.getMonth() - 1);
    app.calendarCursor = d;
    renderCalendarView();
  });

  container.querySelector('#cal-next').addEventListener('click', () => {
    const d = new Date(app.calendarCursor);
    if (app.calendarViewMode === 'weekly') d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    app.calendarCursor = d;
    renderCalendarView();
  });

  container.querySelector('#cal-go-today').addEventListener('click', () => {
    app.calendarCursor = new Date();
    app.selectedDateKey = toLocalDateKey(new Date());
    renderCalendarView();
  });

  container.querySelectorAll('[data-cal-select]').forEach((el) => {
    el.addEventListener('click', () => {
      app.selectedDateKey = el.dataset.calSelect;
      renderCalendarView();
    });
  });

  container.querySelector('#btn-go-train-now')?.addEventListener('click', () => switchTab('workout'));

  container.querySelector('#btn-expand-day-modal')?.addEventListener('click', () => {
    openDayDetailModal(selKey, selSessions);
  });

  container.querySelectorAll('[data-del-history]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      app.state.history = app.state.history.filter((h) => h.id !== btn.dataset.delHistory);
      await persist();
      renderCalendarView();
      showToast('Registro removido do histórico.');
    });
  });

  container.querySelectorAll('[data-jump-date]').forEach((card) => {
    card.addEventListener('click', () => {
      const key = card.dataset.jumpDate;
      if (!key) return;
      app.selectedDateKey = key;
      const parts = key.split('-').map(Number);
      app.calendarCursor = new Date(parts[0], parts[1] - 1, parts[2]);
      renderCalendarView();
      window.scrollTo({ top: 380, behavior: 'smooth' });
    });
  });
}

function renderSessionBreakdownHtml(h) {
  return `
    <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border-subtle);">
      <div class="history-top" style="margin-bottom:8px;">
        <div>
          <div style="font-family:var(--font-display);font-weight:800;font-size:0.98rem;">${escapeHtml(h.workoutName)}</div>
          <div style="font-size:0.76rem;color:var(--text-secondary);margin-top:2px;">
            ⏱ ${formatDuration(h.durationSec || 0)} • ${h.totalSets || 0} séries • ${(h.totalVolume || 0).toLocaleString('pt-BR')} kg vol.
          </div>
        </div>
        <button class="mini-icon-btn danger" data-del-history="${h.id}" title="Apagar registro">✕</button>
      </div>
      ${(h.exercises || [])
        .map((ex) => {
          const done = (ex.sets || []).filter((s) => s.done);
          if (!done.length) return '';
          const summary = done.map((s) => `${s.weight}kg × ${s.reps}`).join('  •  ');
          return `
            <div class="history-ex-item">
              <div style="font-weight:700;">${escapeHtml(ex.name)}</div>
              <div style="font-size:0.79rem;color:var(--text-secondary);font-variant-numeric:tabular-nums;margin-top:2px;">${escapeHtml(summary)}</div>
              ${ex.note ? `<div style="font-size:0.76rem;color:var(--secondary-soft);margin-top:4px;">📝 ${escapeHtml(ex.note)}</div>` : ''}
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function openDayDetailModal(dateKey, sessions) {
  openModal(`
    <div class="sheet-header">
      <div>
        <h3 class="sheet-title" style="text-transform:capitalize;">${escapeHtml(formatLongDatePT(dateKey))}</h3>
        <div style="font-size:0.78rem;color:var(--accent);font-weight:700;">Resumo completo do dia</div>
      </div>
      <button class="icon-btn" id="modal-close-btn" aria-label="Fechar">✕</button>
    </div>
    ${sessions.map((s) => renderSessionBreakdownHtml(s)).join('')}
    <button class="btn btn-primary btn-block" id="modal-done-btn" style="margin-top:16px;">Fechar</button>
  `);
  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('modal-done-btn').addEventListener('click', closeModal);
  document.querySelectorAll('#modal-content [data-del-history]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      app.state.history = app.state.history.filter((h) => h.id !== btn.dataset.delHistory);
      await persist();
      closeModal();
      renderCalendarView();
      showToast('Registro removido do histórico.');
    });
  });
}

function openPlannedWeekdaysModal() {
  let selected = [...resolvePlannedWeekdays(app.state)];
  const renderSheet = () => {
    openModal(`
      <div class="sheet-header">
        <div>
          <h3 class="sheet-title">Dias Planejados na Semana</h3>
          <div style="font-size:0.8rem;color:var(--text-secondary);">Escolha em quais dias você costuma treinar; os demais serão dias de descanso.</div>
        </div>
        <button class="icon-btn" id="modal-close-btn">✕</button>
      </div>
      <div class="weekday-picker">
        ${WEEKDAY_SHORT.map(
          (lbl, idx) => `
          <button class="weekday-btn ${selected.includes(idx) ? 'selected' : ''}" data-wd-idx="${idx}">${lbl}</button>
        `
        ).join('')}
      </div>
      <div style="font-size:0.82rem;color:var(--text-secondary);margin-bottom:14px;text-align:center;">
        Meta selecionada: <strong style="color:var(--accent);">${selected.length} ${selected.length === 1 ? 'dia' : 'dias'}/semana</strong>
      </div>
      <button class="btn btn-primary btn-block" id="btn-save-weekdays">Salvar Rotina</button>
    `);

    document.getElementById('modal-close-btn').addEventListener('click', closeModal);
    document.querySelectorAll('[data-wd-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.wdIdx);
        if (selected.includes(idx)) {
          if (selected.length > 1) selected = selected.filter((x) => x !== idx);
        } else {
          selected.push(idx);
          selected.sort((a, b) => a - b);
        }
        renderSheet();
      });
    });
    document.getElementById('btn-save-weekdays').addEventListener('click', async () => {
      app.state.calendar = {
        ...(app.state.calendar || {}),
        plannedWeekdays: selected
      };
      app.state.profile.daysPerWeek = selected.length;
      await persist();
      updateHeaderSubtitle();
      closeModal();
      renderCalendarView();
      showToast('Dias planejados atualizados no calendário!');
    });
  };
  renderSheet();
}

// ============================================================================
// MODALS / BOTTOM SHEETS
// ============================================================================
function openModal(html) {
  const root = document.getElementById('modal-root');
  const content = document.getElementById('modal-content');
  content.innerHTML = html;
  root.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  const root = document.getElementById('modal-root');
  const content = document.getElementById('modal-content');
  root.classList.add('hidden');
  content.innerHTML = ''; // stops playing YouTube iframes immediately
  document.body.style.overflow = '';
}

/**
 * 1. Execution Video + Anatomical Muscle Map + Step-by-Step Modal
 */
function openVideoModal(exerciseId) {
  const ex = getExerciseById(exerciseId);
  if (!ex) return;
  const isVert = ex.videoOrientation === 'vertical';
  const youtubeSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(ex.name + ' execucao correta academia')}`;

  openModal(`
    <div class="sheet-header">
      <div>
        <h3 class="sheet-title">${escapeHtml(ex.name)}</h3>
        <div style="font-size:0.8rem;color:var(--text-secondary);">${escapeHtml(ex.muscleGroup)} • ${escapeHtml(ex.equipment)}</div>
      </div>
      <button class="icon-btn" id="modal-close-btn" aria-label="Fechar">✕</button>
    </div>

    ${
      ex.videoUrl
        ? `
        <div class="video-frame-wrap ${isVert ? 'vertical' : ''}">
          <iframe src="${escapeHtml(ex.videoUrl)}" title="Vídeo de execução: ${escapeHtml(ex.name)}"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
        </div>
      `
        : ''
    }

    <div class="muscle-detail-panel">
      <div style="height:130px;">
        ${renderMuscleMapSVG(ex.primaryMuscles, ex.secondaryMuscles, { showBoth: true })}
      </div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
        <div style="width:94px;height:94px;background:#0C1016;border-radius:14px;border:1px solid var(--border);padding:4px;">
          ${renderExerciseSVG(ex.svgType)}
        </div>
        <div class="muscle-legend" style="justify-content:center;margin-top:0;">
          <span><i class="legend-dot primary"></i>Principal</span>
          <span><i class="legend-dot secondary"></i>Secundário</span>
        </div>
      </div>
    </div>

    <div style="font-size:0.82rem;color:var(--text-secondary);margin-bottom:12px;">
      <strong style="color:var(--accent);">Principal:</strong> ${escapeHtml(formatMuscleList(ex.primaryMuscles))}<br/>
      ${ex.secondaryMuscles?.length ? `<strong style="color:var(--secondary);">Secundários:</strong> ${escapeHtml(formatMuscleList(ex.secondaryMuscles))}` : ''}
    </div>

    <h4 style="margin:0 0 8px;font-size:0.95rem;">Passo a passo da execução</h4>
    <ol class="step-list">
      ${(ex.steps || ['Execute com controle e amplitude segura.'])
        .map((step, i) => `<li><span class="step-badge">${i + 1}</span><span>${escapeHtml(step)}</span></li>`)
        .join('')}
    </ol>

    ${
      ex.breathing
        ? `<div class="card" style="margin-bottom:10px;padding:11px 13px;font-size:0.84rem;">
            <strong style="color:var(--info);">🌬 Respiração:</strong> ${escapeHtml(ex.breathing)}
          </div>`
        : ''
    }
    ${
      ex.postureTip
        ? `<div class="card" style="margin-bottom:14px;padding:11px 13px;font-size:0.84rem;">
            <strong style="color:var(--secondary);">🛡 Dica de Postura:</strong> ${escapeHtml(ex.postureTip)}
          </div>`
        : ''
    }

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <a href="${youtubeSearchUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Abrir no YouTube ↗</a>
      <button class="btn btn-primary btn-sm" id="modal-done-btn">Entendi!</button>
    </div>
  `);

  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('modal-done-btn').addEventListener('click', closeModal);
}

/**
 * 2. Quick-Swap Sheet (3 Equivalent Alternatives with Visual Preview)
 */
function openQuickSwapModal(exerciseId) {
  const current = getExerciseById(exerciseId);
  if (!current) return;

  const all = getAllExercises();
  const explicitSubs = (current.substitutes || []).map((id) => getExerciseById(id)).filter(Boolean);
  const sameGroupFallback = all.filter(
    (e) => e.muscleGroup === current.muscleGroup && e.id !== current.id && !explicitSubs.some((s) => s.id === e.id)
  );
  const alternatives = [...explicitSubs, ...sameGroupFallback].slice(0, 3);

  openModal(`
    <div class="sheet-header">
      <div>
        <h3 class="sheet-title">Trocar Exercício</h3>
        <div style="font-size:0.8rem;color:var(--text-secondary);">Substitutos equivalentes para <strong>${escapeHtml(current.name)}</strong></div>
      </div>
      <button class="icon-btn" id="modal-close-btn" aria-label="Fechar">✕</button>
    </div>

    <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">
      ${alternatives
        .map(
          (alt) => `
        <div class="card" style="padding:12px;">
          <div style="display:flex;gap:10px;align-items:center;margin-bottom:10px;">
            <div class="ex-svg-thumb" style="width:62px;height:62px;">
              ${renderExerciseSVG(alt.svgType)}
            </div>
            <div class="ex-muscle-thumb" style="width:50px;height:62px;">
              ${renderMuscleMapSVG(alt.primaryMuscles, alt.secondaryMuscles, { compact: true })}
            </div>
            <div style="flex:1;min-width:0;">
              <div style="font-weight:800;font-size:0.95rem;">${escapeHtml(alt.name)}</div>
              <div style="font-size:0.76rem;color:var(--text-secondary);">${escapeHtml(alt.equipment)}</div>
              <div style="font-size:0.74rem;color:var(--accent);margin-top:2px;">${escapeHtml(formatMuscleList(alt.primaryMuscles))}</div>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:auto 1fr;gap:8px;">
            <button class="btn btn-secondary btn-sm" data-swap-preview-vid="${alt.id}">▶ Vídeo</button>
            <button class="btn btn-primary btn-sm" data-confirm-swap="${alt.id}">Trocar por este</button>
          </div>
        </div>
      `
        )
        .join('')}
    </div>

    <button class="btn btn-ghost btn-block btn-sm" id="btn-ask-ai-swap">✨ Perguntar mais opções ao Assistente IA</button>
  `);

  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.querySelectorAll('[data-swap-preview-vid]').forEach((btn) => {
    btn.addEventListener('click', () => openVideoModal(btn.dataset.swapPreviewVid));
  });
  document.querySelectorAll('[data-confirm-swap]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await applyExerciseSwap(exerciseId, btn.dataset.confirmSwap);
      closeModal();
    });
  });
  document.getElementById('btn-ask-ai-swap').addEventListener('click', () => {
    closeModal();
    switchTab('assistant');
    handleSendAIMessage(`O aparelho de ${current.name} está ocupado, quais as melhores opções?`);
  });
}

/**
 * 3. Weekly Frequency (2–6 days) & Goal Split Recommender Wizard
 */
function openFrequencyWizard(isOnboarding = false) {
  const renderWizardBody = () => {
    const { days, goal } = app.wizardState;
    const suggestions = getSuggestedSplits(days, goal);

    openModal(`
      <div class="sheet-header">
        <div>
          <h3 class="sheet-title">${isOnboarding ? 'Bem-vindo ao GymPilot 💪' : 'Sugestão de Treino Semanal'}</h3>
          <div style="font-size:0.8rem;color:var(--text-secondary);">Escolha sua frequência e objetivo para gerar uma divisão equilibrada</div>
        </div>
        <button class="icon-btn" id="modal-close-btn" aria-label="Fechar">✕</button>
      </div>

      <label class="form-label">1. Quantos dias por semana você vai treinar?</label>
      <div class="freq-grid">
        ${[2, 3, 4, 5, 6]
          .map(
            (d) => `
          <button class="choice-tile ${days === d ? 'selected' : ''}" data-wiz-days="${d}">
            ${d}x
            <small>dias</small>
          </button>
        `
          )
          .join('')}
      </div>

      <label class="form-label">2. Qual seu objetivo principal?</label>
      <div class="goal-grid">
        ${Object.values(GOAL_PRESETS)
          .map(
            (g) => `
          <button class="choice-tile ${goal === g.id ? 'selected' : ''}" data-wiz-goal="${g.id}">
            <span style="font-size:0.88rem;">${g.label}</span>
            <small>${g.repsCompound} rep</small>
          </button>
        `
          )
          .join('')}
      </div>

      <label class="form-label">3. Divisões sugeridas para ${days} dias (${GOAL_PRESETS[goal].label}):</label>
      <div>
        ${suggestions
          .map(
            (sug, idx) => `
          <div class="suggestion-card ${idx === 0 ? 'recommended' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
              <strong style="font-size:0.98rem;">${escapeHtml(sug.title)}</strong>
              <span class="meta-tag ${idx === 0 ? 'accent' : ''}">${escapeHtml(sug.badge)}</span>
            </div>
            <p style="margin:0 0 10px;font-size:0.82rem;color:var(--text-secondary);">${escapeHtml(sug.description)}</p>
            <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:12px;">
              ${sug.days.map((d) => `<span class="meta-tag" style="font-size:0.7rem;">${escapeHtml(d.name.split('—')[0].trim())}: ${escapeHtml(d.focus)}</span>`).join('')}
            </div>
            <div style="display:grid;grid-template-columns:1fr auto;gap:8px;">
              <button class="btn btn-primary btn-sm" data-accept-plan="${idx}" data-edit-after="false">Usar Este Plano</button>
              <button class="btn btn-secondary btn-sm" data-accept-plan="${idx}" data-edit-after="true">Editar</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `);

    document.getElementById('modal-close-btn').addEventListener('click', async () => {
      if (isOnboarding) {
        app.state.profile.onboardingDone = true;
        await persist();
      }
      closeModal();
    });

    document.querySelectorAll('[data-wiz-days]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.wizardState.days = Number(btn.dataset.wizDays);
        renderWizardBody();
      });
    });

    document.querySelectorAll('[data-wiz-goal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.wizardState.goal = btn.dataset.wizGoal;
        renderWizardBody();
      });
    });

    document.querySelectorAll('[data-accept-plan]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const chosen = suggestions[Number(btn.dataset.acceptPlan)];
        const editAfter = btn.dataset.editAfter === 'true';
        const preset = GOAL_PRESETS[goal] || GOAL_PRESETS.hipertrofia;

        app.state.profile.daysPerWeek = days;
        app.state.profile.goal = goal;
        app.state.profile.onboardingDone = true;
        app.state.profile.activePlanName = chosen.title;
        app.state.calendar = {
          ...(app.state.calendar || {}),
          plannedWeekdays: null
        };
        app.state.settings.defaultRestSec = preset.restSec;
        app.state.workouts = chosen.workouts;
        app.state.activeWorkoutId = chosen.workouts[0]?.id || null;
        app.state.activeSession = null;

        await persist();
        updateHeaderSubtitle();
        closeModal();
        renderAll();
        showToast(`Plano "${chosen.title}" aplicado!`);
        if (editAfter) switchTab('plans');
        else switchTab('workout');
      });
    });
  };

  renderWizardBody();
}

/**
 * 4. Visual Exercise Library Picker Modal (Search + Muscle Filter + Custom Creator)
 */
function openExercisePickerModal(targetWorkoutId) {
  let searchQuery = '';
  let activeGroup = 'Todos';

  const renderPickerList = () => {
    const all = getAllExercises();
    const q = searchQuery.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const filtered = all.filter((ex) => {
      const groupOk = activeGroup === 'Todos' || ex.muscleGroup === activeGroup;
      const normName = ex.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const normEq = (ex.equipment || '').toLowerCase();
      return groupOk && (!q || normName.includes(q) || normEq.includes(q));
    });

    const countEl = document.getElementById('picker-count');
    if (countEl) countEl.textContent = `${filtered.length} exercícios disponíveis`;

    const listEl = document.getElementById('picker-list');
    if (!listEl) return;
    listEl.innerHTML = filtered.length
      ? filtered
          .map(
            (ex) => `
          <div class="builder-ex-row" style="margin-bottom:0;">
            <div class="builder-ex-thumb">${renderExerciseSVG(ex.svgType)}</div>
            <div class="ex-muscle-thumb" style="width:40px;height:52px;">
              ${renderMuscleMapSVG(ex.primaryMuscles, ex.secondaryMuscles, { compact: true })}
            </div>
            <div class="builder-ex-info">
              <div class="builder-ex-name">${escapeHtml(ex.name)}</div>
              <div class="builder-ex-sub">${escapeHtml(ex.muscleGroup)} • ${escapeHtml(ex.equipment)}</div>
            </div>
            <button class="btn btn-primary btn-xs" data-pick-ex="${ex.id}">+ Add</button>
          </div>
        `
          )
          .join('')
      : '<p style="text-align:center;color:var(--text-muted);padding:16px;">Nenhum exercício encontrado. Crie um exercício customizado!</p>';

    listEl.querySelectorAll('[data-pick-ex]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const w = app.state.workouts.find((x) => x.id === targetWorkoutId);
        if (!w) return;
        const exId = btn.dataset.pickEx;
        const preset = GOAL_PRESETS[app.state.profile.goal] || GOAL_PRESETS.hipertrofia;
        w.exercises.push({
          exerciseId: exId,
          targetSets: preset.setsIsolation,
          targetReps: preset.repsIsolation,
          restSec: preset.restSec
        });
        await persist();
        renderAll();
        const ex = getExerciseById(exId);
        showToast(`"${ex?.name}" adicionado ao treino!`);
        closeModal();
      });
    });
  };

  openModal(`
    <div class="sheet-header">
      <div>
        <h3 class="sheet-title">Biblioteca Visual de Exercícios</h3>
        <div id="picker-count" style="font-size:0.78rem;color:var(--text-secondary);"></div>
      </div>
      <button class="icon-btn" id="modal-close-btn">✕</button>
    </div>

    <div style="display:flex;gap:8px;margin-bottom:10px;">
      <input type="search" id="picker-search" class="form-input" value=""
        placeholder="Buscar por nome ou equipamento..." />
      <button class="btn btn-orange btn-sm" id="picker-custom-btn" style="flex-shrink:0;">+ Custom</button>
    </div>

    <div class="filter-chips" id="picker-groups">
      ${MUSCLE_GROUPS.map(
        (g) => `<button class="filter-chip ${activeGroup === g ? 'active' : ''}" data-pick-group="${g}">${g}</button>`
      ).join('')}
    </div>

    <div id="picker-list" style="display:flex;flex-direction:column;gap:8px;"></div>
  `);

  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('picker-search').addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderPickerList();
  });
  document.getElementById('picker-custom-btn').addEventListener('click', () => {
    openCreateCustomExerciseModal(targetWorkoutId);
  });
  document.querySelectorAll('[data-pick-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeGroup = btn.dataset.pickGroup;
      document.querySelectorAll('[data-pick-group]').forEach((b) => {
        b.classList.toggle('active', b.dataset.pickGroup === activeGroup);
      });
      renderPickerList();
    });
  });

  renderPickerList();
}

/**
 * 5. Create Custom Exercise Modal (with YouTube URL parser)
 */
function openCreateCustomExerciseModal(autoAddToWorkoutId = null) {
  const muscleOptions = Object.entries(app.muscleLabels);

  openModal(`
    <div class="sheet-header">
      <h3 class="sheet-title">Cadastrar Exercício Customizado</h3>
      <button class="icon-btn" id="modal-close-btn">✕</button>
    </div>

    <form id="custom-ex-form">
      <div class="form-field">
        <label class="form-label">Nome do Exercício *</label>
        <input type="text" id="cex-name" class="form-input" required placeholder="Ex: Supino Reto com Halteres" />
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div class="form-field">
          <label class="form-label">Grupo Muscular</label>
          <select id="cex-group" class="form-select">
            ${MUSCLE_GROUPS.filter((g) => g !== 'Todos').map((g) => `<option value="${g}">${g}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label">Músculo Principal</label>
          <select id="cex-primary" class="form-select">
            ${muscleOptions.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-field">
        <label class="form-label">Equipamento</label>
        <input type="text" id="cex-equip" class="form-input" placeholder="Ex: Halteres, Polia, Máquina..." value="Academia" />
      </div>
      <div class="form-field">
        <label class="form-label">Link do Vídeo do YouTube (Normal ou Shorts)</label>
        <input type="url" id="cex-video" class="form-input" placeholder="https://www.youtube.com/watch?v=... ou /shorts/..." />
      </div>
      <div class="form-field">
        <label class="form-label">Dica rápida de execução (opcional)</label>
        <input type="text" id="cex-step" class="form-input" placeholder="Ex: Controle a descida em 2 segundos" />
      </div>
      <button type="submit" class="btn btn-primary btn-block">Salvar Exercício</button>
    </form>
  `);

  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('custom-ex-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('cex-name').value.trim();
    if (!name) return;
    const muscleGroup = document.getElementById('cex-group').value;
    const primary = document.getElementById('cex-primary').value;
    const equipment = document.getElementById('cex-equip').value.trim() || 'Academia';
    const rawVideo = document.getElementById('cex-video').value.trim();
    const step = document.getElementById('cex-step').value.trim();
    const parsedVideo = parseYouTubeUrl(rawVideo);

    const newEx = {
      id: `custom-${Date.now()}`,
      name,
      muscleGroup,
      primaryMuscles: [primary],
      secondaryMuscles: [],
      equipment,
      svgType: 'generic',
      videoUrl: parsedVideo.embedUrl,
      videoOrientation: parsedVideo.orientation,
      steps: step ? [step] : ['Mantenha boa postura e execute com amplitude controlada.'],
      breathing: 'Inspire na descida e expire na fase de esforço.',
      postureTip: 'Ajuste a carga para manter execução limpa.',
      substitutes: [],
      tags: ['custom']
    };

    app.state.customExercises.push(newEx);

    if (autoAddToWorkoutId) {
      const w = app.state.workouts.find((x) => x.id === autoAddToWorkoutId);
      if (w) {
        w.exercises.push({ exerciseId: newEx.id, targetSets: 3, targetReps: '10-12', restSec: 90 });
      }
    }

    await persist();
    renderAll();
    closeModal();
    showToast(`Exercício "${name}" criado!`);
  });
}

/**
 * 6. Create / Rename Workout Split Modal
 */
function openEditSplitModal(workoutId) {
  const existing = workoutId ? app.state.workouts.find((w) => w.id === workoutId) : null;
  openModal(`
    <div class="sheet-header">
      <h3 class="sheet-title">${existing ? 'Editar Divisão' : 'Nova Divisão de Treino'}</h3>
      <button class="icon-btn" id="modal-close-btn">✕</button>
    </div>
    <form id="split-form">
      <div class="form-field">
        <label class="form-label">Nome da Divisão *</label>
        <input type="text" id="split-name" class="form-input" required
          value="${escapeHtml(existing?.name || '')}" placeholder="Ex: Treino A — Peito e Tríceps" />
      </div>
      <div class="form-field">
        <label class="form-label">Foco Muscular</label>
        <input type="text" id="split-focus" class="form-input"
          value="${escapeHtml(existing?.focus || '')}" placeholder="Ex: Peitoral, Ombros e Tríceps" />
      </div>
      <button type="submit" class="btn btn-primary btn-block">${existing ? 'Salvar Alterações' : 'Criar Divisão'}</button>
    </form>
  `);

  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('split-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('split-name').value.trim();
    const focus = document.getElementById('split-focus').value.trim();
    if (!name) return;

    if (existing) {
      existing.name = name;
      existing.focus = focus;
    } else {
      const created = {
        id: `custom-split-${Date.now()}`,
        name,
        focus: focus || 'Treino Personalizado',
        exercises: []
      };
      app.state.workouts.push(created);
      app.state.activeWorkoutId = created.id;
    }
    await persist();
    renderAll();
    closeModal();
    showToast(existing ? 'Divisão atualizada!' : 'Nova divisão criada!');
  });
}

/**
 * 7. Edit Exercise Target Sets / Reps / Rest Modal
 */
function openEditExerciseMetaModal(workoutId, exIndex) {
  const w = app.state.workouts.find((x) => x.id === workoutId);
  const item = w?.exercises[exIndex];
  const ex = item ? getExerciseById(item.exerciseId) : null;
  if (!item || !ex) return;

  openModal(`
    <div class="sheet-header">
      <h3 class="sheet-title">${escapeHtml(ex.name)}</h3>
      <button class="icon-btn" id="modal-close-btn">✕</button>
    </div>
    <form id="meta-form">
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
        <div class="form-field">
          <label class="form-label">Séries</label>
          <input type="number" id="meta-sets" class="form-input" min="1" max="12" value="${item.targetSets}" />
        </div>
        <div class="form-field">
          <label class="form-label">Reps Alvo</label>
          <input type="text" id="meta-reps" class="form-input" value="${escapeHtml(item.targetReps)}" />
        </div>
        <div class="form-field">
          <label class="form-label">Descanso (s)</label>
          <input type="number" id="meta-rest" class="form-input" step="15" min="30" max="300" value="${item.restSec || 90}" />
        </div>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Atualizar Meta</button>
    </form>
  `);

  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('meta-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    item.targetSets = Math.max(1, Number(document.getElementById('meta-sets').value) || 3);
    item.targetReps = document.getElementById('meta-reps').value.trim() || '10-12';
    item.restSec = Math.max(30, Number(document.getElementById('meta-rest').value) || 90);
    await persist();
    renderAll();
    closeModal();
    showToast('Metas atualizadas!');
  });
}

/**
 * 8. Workout Summary Celebration Modal
 */
function openWorkoutSummaryModal(record, streakMetrics = null) {
  openModal(`
    <div style="text-align:center;padding:8px 0 14px;">
      <div style="font-size:2.6rem;margin-bottom:6px;">🔥</div>
      <h3 class="sheet-title" style="font-size:1.38rem;">Treino Concluído!</h3>
      <p style="color:var(--text-secondary);margin:4px 0 12px;">${escapeHtml(record.workoutName)}</p>
      ${
        streakMetrics
          ? `<div style="margin-bottom:14px;"><span class="meta-tag accent">✓ Marcado no Calendário • Sequência: ${streakMetrics.displayValue} ${streakMetrics.displayUnit}</span></div>`
          : ''
      }

      <div class="stats-grid" style="margin-bottom:18px;">
        <div class="stat-card">
          <div class="stat-val">${record.totalSets}</div>
          <div class="stat-label">Séries</div>
        </div>
        <div class="stat-card">
          <div class="stat-val">${record.totalVolume.toLocaleString('pt-BR')}</div>
          <div class="stat-label">Volume (kg)</div>
        </div>
        <div class="stat-card">
          <div class="stat-val">${formatDuration(record.durationSec)}</div>
          <div class="stat-label">Duração</div>
        </div>
      </div>

      <button class="btn btn-primary btn-block" id="btn-summary-ok">Ver no Calendário</button>
    </div>
  `);

  document.getElementById('btn-summary-ok').addEventListener('click', () => {
    closeModal();
    switchTab('calendar');
  });
}

/**
 * 9. Settings & Gemini API Configuration Modal
 */
function openSettingsModal() {
  const s = app.state.settings;
  openModal(`
    <div class="sheet-header">
      <h3 class="sheet-title">Configurações e Gemini API</h3>
      <button class="icon-btn" id="modal-close-btn">✕</button>
    </div>

    <form id="settings-form">
      <div class="card" style="margin-bottom:14px;">
        <div style="font-weight:800;margin-bottom:6px;">✨ Assistente IA (Gemini API)</div>
        <p style="font-size:0.8rem;color:var(--text-secondary);margin:0 0 12px;">
          O assistente já funciona 100% offline localmente. Se quiser ativar respostas generativas avançadas via <strong>Gemini Interactions API</strong>, insira sua chave abaixo (salva apenas neste dispositivo):
        </p>
        <div class="form-field">
          <label class="form-label">Gemini API Key (opcional)</label>
          <input type="password" id="set-gemini-key" class="form-input" value="${escapeHtml(s.geminiApiKey || '')}"
            placeholder="AIza..." autocomplete="off" />
        </div>
        <div class="form-field" style="margin-bottom:0;">
          <label class="form-label">Modelo Gemini</label>
          <select id="set-gemini-model" class="form-select">
            <option value="gemini-4-hydrogen" ${s.geminiModel === 'gemini-4-hydrogen' ? 'selected' : ''}>gemini-4-hydrogen (Rápido e Equilibrado)</option>
            <option value="gemini-4-argon" ${s.geminiModel === 'gemini-4-argon' ? 'selected' : ''}>gemini-4-argon (Raciocínio Eficiente)</option>
            <option value="gemini-4-neon" ${s.geminiModel === 'gemini-4-neon' ? 'selected' : ''}>gemini-4-neon (Alta Inteligência)</option>
          </select>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <label style="display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:pointer;">
          <div>
            <div style="font-weight:700;font-size:0.92rem;">Iniciar cronômetro ao concluir série</div>
            <div style="font-size:0.76rem;color:var(--text-secondary);">Dispara o descanso automaticamente ao marcar o check</div>
          </div>
          <input type="checkbox" id="set-autorest" ${s.autoStartRest ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--accent);" />
        </label>
      </div>

      <button type="submit" class="btn btn-primary btn-block" style="margin-bottom:12px;">Salvar Configurações</button>
    </form>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
      <button class="btn btn-secondary btn-sm" id="btn-export-data">⬇ Exportar Backup</button>
      <button class="btn btn-secondary btn-sm" id="btn-reopen-wizard">⚡ Alterar Frequência</button>
    </div>
  `);

  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    app.state.settings.geminiApiKey = document.getElementById('set-gemini-key').value.trim();
    app.state.settings.geminiModel = document.getElementById('set-gemini-model').value;
    app.state.settings.autoStartRest = document.getElementById('set-autorest').checked;
    aiEngine.resetSession();
    await persist();
    renderAll();
    closeModal();
    showToast('Configurações salvas!');
  });

  document.getElementById('btn-reopen-wizard').addEventListener('click', () => {
    openFrequencyWizard(false);
  });

  document.getElementById('btn-export-data').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(app.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gympilot-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON baixado!');
  });
}

// Launch app
init();
