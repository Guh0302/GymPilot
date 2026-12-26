/**
 * GymPilot Persistence Layer
 * IndexedDB primary storage with synchronous localStorage mirror for instant boot and offline reliability.
 */

const DB_NAME = 'GymPilotDB';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const STATE_KEY = 'gympilot_state_v1';

export const DEFAULT_STATE = {
  profile: {
    daysPerWeek: 4,
    goal: 'hipertrofia',
    onboardingDone: false,
    activePlanName: 'Upper / Lower (4x)'
  },
  activeWorkoutId: null,
  workouts: [],
  activeSession: null, // { workoutId, startedAt, entries: { [exerciseId]: [{ weight, reps, done }] } }
  exerciseNotes: {},   // { [exerciseId]: string }
  history: [],         // [{ id, workoutId, workoutName, dateISO, durationSec, totalVolume, totalSets, exercises: [...] }]
  customExercises: [], // User-added exercises
  chatHistory: [],     // [{ id, role, text, cards?: [{ exerciseId, replaceExerciseId, reason }], source, ts }]
  calendar: {
    plannedWeekdays: null, // null = auto from profile.daysPerWeek, or array of weekday indices [0..6]
    bestStreakDays: 0,
    bestStreakWeeks: 0,
    lastCompletedDateKey: null
  },
  settings: {
    geminiApiKey: '',
    geminiModel: 'gemini-4-hydrogen',
    autoStartRest: true,
    defaultRestSec: 90
  }
};

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function mergeWithDefaults(raw) {
  if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_STATE);
  return {
    ...structuredClone(DEFAULT_STATE),
    ...raw,
    profile: { ...DEFAULT_STATE.profile, ...(raw.profile || {}) },
    settings: { ...DEFAULT_STATE.settings, ...(raw.settings || {}) },
    calendar: { ...DEFAULT_STATE.calendar, ...(raw.calendar || {}) },
    exerciseNotes: { ...(raw.exerciseNotes || {}) },
    workouts: Array.isArray(raw.workouts) ? raw.workouts : [],
    history: Array.isArray(raw.history) ? raw.history : [],
    customExercises: Array.isArray(raw.customExercises) ? raw.customExercises : [],
    chatHistory: Array.isArray(raw.chatHistory) ? raw.chatHistory : []
  };
}

export async function loadAppState() {
  // Try IndexedDB first
  try {
    const db = await openDB();
    if (db) {
      const data = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      if (data) {
        return mergeWithDefaults(data);
      }
    }
  } catch (err) {
    console.warn('[Storage] IndexedDB read fallback to localStorage:', err);
  }

  // Fallback to localStorage
  try {
    const ls = localStorage.getItem(STATE_KEY);
    if (ls) {
      return mergeWithDefaults(JSON.parse(ls));
    }
  } catch (err) {
    console.warn('[Storage] localStorage read failed:', err);
  }

  return structuredClone(DEFAULT_STATE);
}

export async function saveAppState(state) {
  // Always mirror to localStorage synchronously for fast recovery
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('[Storage] localStorage write warning:', err);
  }

  // Persist to IndexedDB
  try {
    const db = await openDB();
    if (db) {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(state, STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
  } catch (err) {
    console.warn('[Storage] IndexedDB write warning:', err);
  }
}

/**
 * Finds the most recent recorded best/top set for a given exercise from workout history.
 */
export function getLastPerformance(history, exerciseId) {
  if (!Array.isArray(history)) return null;
  for (const session of history) {
    const ex = session.exercises?.find((e) => e.exerciseId === exerciseId);
    if (ex && Array.isArray(ex.sets) && ex.sets.length > 0) {
      const doneSets = ex.sets.filter((s) => s.done && (Number(s.weight) > 0 || Number(s.reps) > 0));
      const pool = doneSets.length > 0 ? doneSets : ex.sets;
      // Pick heaviest set (or highest reps if bodyweight)
      const best = pool.reduce((acc, cur) => {
        const curW = Number(cur.weight) || 0;
        const accW = Number(acc.weight) || 0;
        if (curW > accW) return cur;
        if (curW === accW && (Number(cur.reps) || 0) > (Number(acc.reps) || 0)) return cur;
        return acc;
      }, pool[0]);
      return {
        weight: Number(best.weight) || 0,
        reps: Number(best.reps) || 0,
        setsCount: pool.length,
        dateISO: session.dateISO
      };
    }
  }
  return null;
}

/**
 * Computes Personal Records (PRs — max weight) across all exercises in history.
 */
export function getPersonalRecords(history) {
  const prs = {};
  if (!Array.isArray(history)) return prs;
  for (const session of history) {
    for (const ex of session.exercises || []) {
      for (const s of ex.sets || []) {
        if (!s.done) continue;
        const w = Number(s.weight) || 0;
        const r = Number(s.reps) || 0;
        if (w <= 0 && r <= 0) continue;
        const prev = prs[ex.exerciseId];
        if (!prev || w > prev.weight || (w === prev.weight && r > prev.reps)) {
          prs[ex.exerciseId] = {
            exerciseId: ex.exerciseId,
            exerciseName: ex.name,
            weight: w,
            reps: r,
            dateISO: session.dateISO
          };
        }
      }
    }
  }
  return prs;
}
