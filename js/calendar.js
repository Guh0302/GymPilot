/**
 * GymPilot Calendar & Routine Consistency Engine
 * Computes local-timezone date keys, weekly/monthly calendar grids, planned vs rest days,
 * weekly goal progress, and persistent streak metrics without altering existing history.
 */

export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAY_LETTER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export function toLocalDateKey(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getDefaultPlannedWeekdays(daysPerWeek) {
  const map = {
    2: [2, 4],             // Ter, Qui
    3: [1, 3, 5],          // Seg, Qua, Sex
    4: [1, 2, 4, 5],       // Seg, Ter, Qui, Sex
    5: [1, 2, 3, 4, 5],    // Seg a Sex
    6: [1, 2, 3, 4, 5, 6]  // Seg a Sáb
  };
  const d = Math.min(6, Math.max(2, Number(daysPerWeek) || 4));
  return map[d] || map[4];
}

export function resolvePlannedWeekdays(state) {
  const custom = state?.calendar?.plannedWeekdays;
  if (Array.isArray(custom) && custom.length > 0) return custom;
  return getDefaultPlannedWeekdays(state?.profile?.daysPerWeek || 4);
}

export function groupHistoryByDate(history = []) {
  const map = {};
  for (const session of history) {
    const key = session.dateKey || toLocalDateKey(session.dateISO);
    if (!key) continue;
    if (!map[key]) map[key] = [];
    map[key].push(session);
  }
  return map;
}

export function getWeekStart(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - d.getDay()); // Sunday start (standard in Brazil calendars)
  return d;
}

export function getWeekDays(referenceDate, historyMap, plannedWeekdays) {
  const start = getWeekStart(referenceDate);
  const todayKey = toLocalDateKey(new Date());
  const days = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = toLocalDateKey(cur);
    const sessions = historyMap[key] || [];
    const completed = sessions.length > 0;
    const planned = plannedWeekdays.includes(cur.getDay());
    days.push({
      date: cur,
      dateKey: key,
      dayNum: cur.getDate(),
      dayOfWeek: cur.getDay(),
      shortLabel: WEEKDAY_SHORT[cur.getDay()],
      letter: WEEKDAY_LETTER[cur.getDay()],
      sessions,
      completed,
      planned,
      rest: !planned,
      isToday: key === todayKey
    });
  }
  return days;
}

export function getWeeklyProgress(history = [], daysPerWeek = 4, plannedWeekdays = []) {
  const historyMap = groupHistoryByDate(history);
  const days = getWeekDays(new Date(), historyMap, plannedWeekdays);
  // Count distinct workout sessions in current week (or unique days with workouts)
  const completedSessions = days.reduce((sum, d) => sum + (d.completed ? 1 : 0), 0);
  const target = Math.max(1, Number(daysPerWeek) || plannedWeekdays.length || 4);
  const pct = Math.min(100, Math.round((completedSessions / target) * 100));
  return {
    completedCount: completedSessions,
    targetCount: target,
    pct,
    goalMet: completedSessions >= target,
    days
  };
}

export function getMonthCalendarData(year, monthIndex, history = [], plannedWeekdays = []) {
  const historyMap = groupHistoryByDate(history);
  const todayKey = toLocalDateKey(new Date());
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset = firstDay.getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push({ empty: true });
  }

  let totalWorkoutsInMonth = 0;
  let activeDaysInMonth = 0;
  let totalVolumeInMonth = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, monthIndex, day);
    const key = toLocalDateKey(d);
    const sessions = historyMap[key] || [];
    const completed = sessions.length > 0;
    const planned = plannedWeekdays.includes(d.getDay());

    if (completed) {
      activeDaysInMonth += 1;
      totalWorkoutsInMonth += sessions.length;
      for (const s of sessions) totalVolumeInMonth += Number(s.totalVolume) || 0;
    }

    cells.push({
      empty: false,
      date: d,
      dateKey: key,
      dayNum: day,
      dayOfWeek: d.getDay(),
      sessions,
      completed,
      planned,
      rest: !planned,
      isToday: key === todayKey
    });
  }

  return {
    year,
    monthIndex,
    label: `${MONTH_NAMES[monthIndex]} ${year}`,
    shortMonth: MONTH_NAMES[monthIndex],
    totalWorkoutsInMonth,
    activeDaysInMonth,
    totalVolumeInMonth,
    cells
  };
}

/**
 * Computes consistent Streak metrics:
 * - weekStreak: consecutive calendar weeks meeting the weekly workout goal
 * - routineDayStreak: consecutive days (ignoring scheduled rest days!) without missing a planned workout
 */
export function computeStreakMetrics(history = [], daysPerWeek = 4, plannedWeekdays = [], savedCalendar = {}) {
  const historyMap = groupHistoryByDate(history);
  const target = Math.max(1, Number(daysPerWeek) || 4);
  const today = new Date();
  const todayKey = toLocalDateKey(today);

  // 1. Weekly goal streak
  let weekStreak = 0;
  const curWeekStart = getWeekStart(today);
  const countWeekDone = (weekStart) => {
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i);
      if ((historyMap[toLocalDateKey(d)] || []).length > 0) count += 1;
    }
    return count;
  };

  const thisWeekDone = countWeekDone(curWeekStart);
  if (thisWeekDone >= target) {
    weekStreak = 1;
    // Check prior weeks
    let cursor = new Date(curWeekStart);
    for (let w = 0; w < 52; w++) {
      cursor.setDate(cursor.getDate() - 7);
      if (countWeekDone(cursor) >= target) weekStreak += 1;
      else break;
    }
  } else {
    // This week is still in progress: check previous consecutive weeks
    let cursor = new Date(curWeekStart);
    for (let w = 0; w < 52; w++) {
      cursor.setDate(cursor.getDate() - 7);
      if (countWeekDone(cursor) >= target) weekStreak += 1;
      else break;
    }
  }

  // 2. Active routine streak (counts completed workout days consecutively, allowing planned rest days in between!)
  let activeDaysStreak = 0;
  const checkCursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  // If user hasn't trained yet today, start checking from yesterday so streak doesn't reset mid-day
  if (!(historyMap[todayKey]?.length > 0)) {
    checkCursor.setDate(checkCursor.getDate() - 1);
  }

  for (let i = 0; i < 365; i++) {
    const key = toLocalDateKey(checkCursor);
    const trained = (historyMap[key] || []).length > 0;
    const isPlanned = plannedWeekdays.includes(checkCursor.getDay());
    if (trained) {
      activeDaysStreak += 1;
    } else if (!isPlanned) {
      // Scheduled rest day does not break streak, continue checking earlier days
      if (activeDaysStreak === 0 && i > 7) break;
    } else {
      // Missed a planned workout day
      break;
    }
    checkCursor.setDate(checkCursor.getDate() - 1);
  }

  const bestStreakWeeks = Math.max(weekStreak, Number(savedCalendar?.bestStreakWeeks) || 0);
  const bestStreakDays = Math.max(activeDaysStreak, Number(savedCalendar?.bestStreakDays) || 0);

  // Display weeks if >= 1 week goal achieved, otherwise show active streak days!
  const showWeeks = weekStreak >= 1;
  return {
    weekStreak,
    activeDaysStreak,
    bestStreakWeeks,
    bestStreakDays,
    displayValue: showWeeks ? weekStreak : activeDaysStreak,
    displayUnit: showWeeks
      ? (weekStreak === 1 ? 'semana' : 'semanas')
      : (activeDaysStreak === 1 ? 'dia' : 'dias'),
    subtitle: showWeeks
      ? `${activeDaysStreak} ${activeDaysStreak === 1 ? 'treino' : 'treinos'} na sequência • Recorde: ${bestStreakWeeks} sem.`
      : `Recorde: ${bestStreakDays} ${bestStreakDays === 1 ? 'dia seguido' : 'dias seguidos'}`
  };
}

export function formatLongDatePT(dateKey) {
  const d = parseDateKey(dateKey);
  try {
    return d.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
  } catch {
    return dateKey;
  }
}
