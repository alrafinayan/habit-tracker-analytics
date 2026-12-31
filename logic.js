/**
 * Habit Tracker Analytics — pure logic (UMD).
 * Works in the browser as window.HabitLogic and in Node via require().
 * No DOM, no localStorage, no network in this file: every function is
 * deterministic given its inputs, which is what the test suite exercises.
 *
 * Data model
 * ----------
 * habit:       { id, name, category, weeklyTarget (1-7), color, icon,
 *                archived (bool), createdAt (ISO date) }
 * completions: { [habitId]: ["YYYY-MM-DD", ...] }  (sorted, unique)
 * state:       { version: 1, habits: [...], completions: {...} }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HabitLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CATEGORIES = ['Health', 'Study', 'Work', 'Mindfulness', 'Fitness', 'Home', 'Social', 'Other'];
  var COLORS = ['#0f766e', '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#0891b2', '#ca8a04'];
  var ICONS = ['✓', '★', '●', '▲', '◆', '♥', '☀', '✎', '♫', '⚑'];
  var DAY_MS = 86400000;

  /* ---------------- Date helpers (all ISO YYYY-MM-DD, UTC-safe) ---------------- */

  function isISODate(value) {
    if (typeof value !== 'string') return false;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }

  function parseISO(iso) {
    if (!isISODate(iso)) throw new Error('Invalid ISO date: ' + iso);
    var p = iso.split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  }

  function formatISO(date) {
    function pad(n) { return String(n).padStart(2, '0'); }
    return date.getUTCFullYear() + '-' + pad(date.getUTCMonth() + 1) + '-' + pad(date.getUTCDate());
  }

  /** ISO date for a Date in the *local* timezone (what the user sees as "today"). */
  function todayISO(now) {
    var d = now ? new Date(now) : new Date();
    function pad(n) { return String(n).padStart(2, '0'); }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function addDaysISO(iso, days) {
    return formatISO(new Date(parseISO(iso).getTime() + Number(days) * DAY_MS));
  }

  /** Whole days from a to b (positive when b is after a). */
  function diffDays(a, b) {
    return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / DAY_MS);
  }

  /** Inclusive list of ISO dates from start to end (empty if start > end). */
  function dateRange(start, end) {
    var out = [];
    var n = diffDays(start, end);
    for (var i = 0; i <= n; i++) out.push(addDaysISO(start, i));
    return out;
  }

  /** The n ISO dates ending at `end`, oldest first. */
  function lastNDays(end, n) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    if (!n) return [];
    return dateRange(addDaysISO(end, -(n - 1)), end);
  }

  /** Monday of the week containing iso. */
  function startOfWeekISO(iso) {
    var dow = parseISO(iso).getUTCDay(); // 0 Sun .. 6 Sat
    var offset = (dow + 6) % 7;          // days since Monday
    return addDaysISO(iso, -offset);
  }

  function weekdayLabel(iso) {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][parseISO(iso).getUTCDay()];
  }

  /* ---------------- Completions ---------------- */

  function cleanDates(dates) {
    var seen = {};
    (Array.isArray(dates) ? dates : []).forEach(function (d) { if (isISODate(d)) seen[d] = true; });
    return Object.keys(seen).sort();
  }

  function isCompleted(completions, habitId, date) {
    var list = completions && completions[habitId];
    return Array.isArray(list) && list.indexOf(date) !== -1;
  }

  /** Returns a NEW completions object with date toggled for habitId. */
  function toggleCompletion(completions, habitId, date) {
    if (!isISODate(date)) throw new Error('Invalid ISO date: ' + date);
    var next = {};
    Object.keys(completions || {}).forEach(function (k) { next[k] = cleanDates(completions[k]); });
    var list = next[habitId] || [];
    next[habitId] = list.indexOf(date) !== -1
      ? list.filter(function (d) { return d !== date; })
      : cleanDates(list.concat(date));
    return next;
  }

  function countOnDate(habits, completions, date) {
    var active = (habits || []).filter(function (h) { return !h.archived; });
    var done = active.filter(function (h) { return isCompleted(completions, h.id, date); }).length;
    return { done: done, total: active.length, percent: percent(done, active.length) };
  }

  function percent(done, total) {
    if (!total) return 0;
    return Math.round((done / total) * 1000) / 10;
  }

  /* ---------------- Streaks & rates ---------------- */

  /**
   * Current streak ending today — with a one-day grace: if today is not
   * done yet but yesterday was, the streak is still alive (counted from
   * yesterday). If neither today nor yesterday is done, streak is 0.
   */
  function currentStreak(dates, today) {
    var set = {};
    cleanDates(dates).forEach(function (d) { set[d] = true; });
    var cursor = set[today] ? today : addDaysISO(today, -1);
    if (!set[cursor]) return 0;
    var streak = 0;
    while (set[cursor]) { streak++; cursor = addDaysISO(cursor, -1); }
    return streak;
  }

  function longestStreak(dates) {
    var list = cleanDates(dates);
    var best = 0, run = 0, prev = null;
    list.forEach(function (d) {
      run = prev && diffDays(prev, d) === 1 ? run + 1 : 1;
      if (run > best) best = run;
      prev = d;
    });
    return best;
  }

  /** Completion over the `days`-day window ending at `end`. */
  function completionRate(dates, end, days) {
    var window = lastNDays(end, days);
    var set = {};
    cleanDates(dates).forEach(function (d) { set[d] = true; });
    var done = window.filter(function (d) { return set[d]; }).length;
    return { done: done, total: window.length, percent: percent(done, window.length) };
  }

  /** Aggregate completion across active habits over a window. */
  function overallCompletion(habits, completions, end, days) {
    var active = (habits || []).filter(function (h) { return !h.archived; });
    var done = 0;
    active.forEach(function (h) {
      done += completionRate((completions || {})[h.id] || [], end, days).done;
    });
    var total = active.length * Math.max(0, Math.floor(Number(days) || 0));
    return { done: done, total: total, percent: percent(done, total) };
  }

  /* ---------------- Weekly goals, categories, series ---------------- */

  function weeklyGoalProgress(habit, dates, refDate) {
    var weekStart = startOfWeekISO(refDate);
    var weekEnd = addDaysISO(weekStart, 6);
    var target = Math.min(7, Math.max(1, Math.floor(Number(habit && habit.weeklyTarget) || 1)));
    var done = cleanDates(dates).filter(function (d) { return d >= weekStart && d <= weekEnd; }).length;
    return {
      weekStart: weekStart, weekEnd: weekEnd, done: done, target: target,
      remaining: Math.max(0, target - done), met: done >= target,
      percent: Math.min(100, percent(done, target))
    };
  }

  function categoryStats(habits, completions, end, days) {
    var byCat = {};
    (habits || []).forEach(function (h) {
      var cat = h.category || 'Other';
      if (!byCat[cat]) byCat[cat] = { category: cat, habits: 0, active: 0, done: 0, possible: 0 };
      byCat[cat].habits++;
      if (!h.archived) {
        byCat[cat].active++;
        byCat[cat].done += completionRate((completions || {})[h.id] || [], end, days).done;
        byCat[cat].possible += Math.max(0, Math.floor(Number(days) || 0));
      }
    });
    return Object.keys(byCat).sort().map(function (cat) {
      var s = byCat[cat];
      s.percent = percent(s.done, s.possible);
      return s;
    });
  }

  /** Last `weeks` Mon–Sun weeks ending with the week containing `end`. */
  function weeklySeries(habits, completions, end, weeks) {
    weeks = Math.max(1, Math.floor(Number(weeks) || 8));
    var active = (habits || []).filter(function (h) { return !h.archived; });
    var thisMonday = startOfWeekISO(end);
    var out = [];
    for (var i = weeks - 1; i >= 0; i--) {
      var weekStart = addDaysISO(thisMonday, -7 * i);
      var weekEnd = addDaysISO(weekStart, 6);
      var daysInRange = dateRange(weekStart, weekEnd < end ? weekEnd : end);
      var done = 0;
      active.forEach(function (h) {
        var set = {};
        cleanDates((completions || {})[h.id] || []).forEach(function (d) { set[d] = true; });
        daysInRange.forEach(function (d) { if (set[d]) done++; });
      });
      var possible = active.length * daysInRange.length;
      out.push({
        weekStart: weekStart, weekEnd: weekEnd, label: weekStart.slice(5),
        done: done, possible: possible, percent: percent(done, possible)
      });
    }
    return out;
  }

  /* ---------------- Heatmap ---------------- */

  /**
   * Grid for a GitHub-style heatmap: `weeks` columns (oldest first), each a
   * Mon–Sun array of { date, weekday, isFuture, isToday } cells. The last
   * column is the week containing `end`.
   */
  function heatmapGrid(end, weeks) {
    weeks = Math.max(1, Math.floor(Number(weeks) || 12));
    var firstMonday = addDaysISO(startOfWeekISO(end), -7 * (weeks - 1));
    var grid = [];
    for (var w = 0; w < weeks; w++) {
      var column = [];
      for (var d = 0; d < 7; d++) {
        var date = addDaysISO(firstMonday, w * 7 + d);
        column.push({ date: date, weekday: d, isFuture: date > end, isToday: date === end });
      }
      grid.push(column);
    }
    return grid;
  }

  /** 0 = nothing done … 4 = everything done. */
  function heatmapIntensity(done, total) {
    if (!total || !done) return 0;
    var ratio = done / total;
    if (ratio >= 1) return 4;
    if (ratio >= 0.66) return 3;
    if (ratio >= 0.34) return 2;
    return 1;
  }

  function summarizeHabit(habit, dates, today) {
    var list = cleanDates(dates);
    return {
      id: habit.id, name: habit.name, totalDone: list.length,
      currentStreak: currentStreak(list, today),
      longestStreak: longestStreak(list),
      last7: completionRate(list, today, 7),
      last28: completionRate(list, today, 28),
      last90: completionRate(list, today, 90),
      weeklyGoal: weeklyGoalProgress(habit, list, today),
      doneToday: list.indexOf(today) !== -1
    };
  }

  /* ---------------- Import / export ---------------- */

  function normalizeHabit(raw, fallbackDate) {
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.name === 'string' ? raw.name.trim() : '';
    var id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
    if (!name || !id) return null;
    return {
      id: id,
      name: name.slice(0, 80),
      category: CATEGORIES.indexOf(raw.category) !== -1 ? raw.category : 'Other',
      weeklyTarget: Math.min(7, Math.max(1,
        isFinite(Number(raw.weeklyTarget)) && raw.weeklyTarget !== null && raw.weeklyTarget !== ''
          ? Math.floor(Number(raw.weeklyTarget)) : 3)),
      color: COLORS.indexOf(raw.color) !== -1 ? raw.color : COLORS[0],
      icon: ICONS.indexOf(raw.icon) !== -1 ? raw.icon : ICONS[0],
      archived: raw.archived === true,
      createdAt: isISODate(raw.createdAt) ? raw.createdAt : (fallbackDate || todayISO())
    };
  }

  /**
   * Validate an imported state object. Returns { valid, errors, data } where
   * data is a normalized copy (unknown fields dropped, bad dates removed).
   */
  function validateImport(raw) {
    var errors = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { valid: false, errors: ['Import must be a JSON object.'], data: null };
    }
    if (!Array.isArray(raw.habits)) errors.push('"habits" must be an array.');
    if (!raw.completions || typeof raw.completions !== 'object' || Array.isArray(raw.completions)) {
      errors.push('"completions" must be an object keyed by habit id.');
    }
    if (errors.length) return { valid: false, errors: errors, data: null };

    var habits = [], seen = {};
    raw.habits.forEach(function (h, i) {
      var n = normalizeHabit(h);
      if (!n) { errors.push('Habit at index ' + i + ' is missing a valid id or name.'); return; }
      if (seen[n.id]) { errors.push('Duplicate habit id "' + n.id + '".'); return; }
      seen[n.id] = true;
      habits.push(n);
    });

    var completions = {};
    Object.keys(raw.completions).forEach(function (id) {
      if (!seen[id]) return; // drop completions for unknown habits
      var cleaned = cleanDates(raw.completions[id]);
      if (Array.isArray(raw.completions[id]) && cleaned.length !== raw.completions[id].length) {
        errors.push('Some completion dates for "' + id + '" were invalid or duplicated and were cleaned.');
      }
      completions[id] = cleaned;
    });
    habits.forEach(function (h) { if (!completions[h.id]) completions[h.id] = []; });

    // Structural problems (missing id/name, duplicates) fail the import;
    // cleaned-date notes are warnings, so only fail on the former.
    var fatal = errors.filter(function (e) { return e.indexOf('were invalid') === -1; });
    return {
      valid: fatal.length === 0,
      errors: errors,
      data: fatal.length === 0 ? { version: 1, habits: habits, completions: completions } : null
    };
  }

  /**
   * Merge imported data into current: habits matched by id take the imported
   * fields, new habits are added, completion dates are unioned. Nothing in
   * current is deleted.
   */
  function mergeData(current, imported) {
    var cur = validateImport(current).data || { version: 1, habits: [], completions: {} };
    var imp = validateImport(imported);
    if (!imp.valid) throw new Error('Cannot merge invalid import: ' + imp.errors.join(' '));
    var byId = {};
    cur.habits.forEach(function (h) { byId[h.id] = h; });
    imp.data.habits.forEach(function (h) { byId[h.id] = h; });
    var completions = {};
    Object.keys(byId).forEach(function (id) {
      completions[id] = cleanDates(
        (cur.completions[id] || []).concat(imp.data.completions[id] || []));
    });
    return {
      version: 1,
      habits: Object.keys(byId).map(function (id) { return byId[id]; }),
      completions: completions
    };
  }

  function escapeCSV(value) {
    var s = String(value == null ? '' : value);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /** One row per completion, sorted by date then habit name. */
  function toCSV(habits, completions) {
    var rows = [['date', 'habit_id', 'habit_name', 'category', 'completed']];
    var entries = [];
    (habits || []).forEach(function (h) {
      cleanDates((completions || {})[h.id] || []).forEach(function (date) {
        entries.push({ date: date, habit: h });
      });
    });
    entries.sort(function (a, b) {
      return a.date === b.date
        ? a.habit.name.localeCompare(b.habit.name)
        : (a.date < b.date ? -1 : 1);
    });
    entries.forEach(function (e) {
      rows.push([e.date, e.habit.id, e.habit.name, e.habit.category || 'Other', 'yes']);
    });
    return rows.map(function (r) { return r.map(escapeCSV).join(','); }).join('\n') + '\n';
  }

  /* ---------------- Sample data (explicit loader only) ---------------- */

  /**
   * Deterministic example data relative to `today`, so the heatmap and
   * analytics have something to show. Only used when the user clicks
   * "Load sample data" — never seeded silently.
   */
  function createSampleData(today) {
    var habits = [
      { id: 'sample-read', name: 'Read 20 minutes', category: 'Study', weeklyTarget: 5, color: COLORS[1], icon: '✎', archived: false, createdAt: addDaysISO(today, -83) },
      { id: 'sample-walk', name: 'Morning walk', category: 'Fitness', weeklyTarget: 4, color: COLORS[5], icon: '☀', archived: false, createdAt: addDaysISO(today, -83) },
      { id: 'sample-code', name: 'Code practice', category: 'Work', weeklyTarget: 6, color: COLORS[2], icon: '★', archived: false, createdAt: addDaysISO(today, -83) },
      { id: 'sample-meditate', name: 'Meditate 10 minutes', category: 'Mindfulness', weeklyTarget: 3, color: COLORS[0], icon: '♥', archived: false, createdAt: addDaysISO(today, -83) }
    ];
    // Fixed weekly patterns (Mon..Sun) with a deterministic skip every Nth week.
    var patterns = {
      'sample-read': [1, 1, 1, 1, 1, 0, 1],
      'sample-walk': [1, 0, 1, 0, 1, 1, 0],
      'sample-code': [1, 1, 1, 1, 1, 1, 0],
      'sample-meditate': [1, 0, 1, 0, 1, 0, 0]
    };
    var completions = {};
    habits.forEach(function (h, hi) {
      var dates = [];
      for (var back = 83; back >= 0; back--) {
        var date = addDaysISO(today, -back);
        var weekday = (parseISO(date).getUTCDay() + 6) % 7; // Mon=0
        var weekIndex = Math.floor(back / 7);
        if (patterns[h.id][weekday] && (weekIndex + hi) % 5 !== 4) dates.push(date);
      }
      completions[h.id] = dates;
    });
    return { version: 1, habits: habits, completions: completions };
  }

  return {
    CATEGORIES: CATEGORIES, COLORS: COLORS, ICONS: ICONS,
    isISODate: isISODate, parseISO: parseISO, formatISO: formatISO,
    todayISO: todayISO, addDaysISO: addDaysISO, diffDays: diffDays,
    dateRange: dateRange, lastNDays: lastNDays, startOfWeekISO: startOfWeekISO,
    weekdayLabel: weekdayLabel,
    cleanDates: cleanDates, isCompleted: isCompleted,
    toggleCompletion: toggleCompletion, countOnDate: countOnDate, percent: percent,
    currentStreak: currentStreak, longestStreak: longestStreak,
    completionRate: completionRate, overallCompletion: overallCompletion,
    weeklyGoalProgress: weeklyGoalProgress, categoryStats: categoryStats,
    weeklySeries: weeklySeries,
    heatmapGrid: heatmapGrid, heatmapIntensity: heatmapIntensity,
    summarizeHabit: summarizeHabit,
    normalizeHabit: normalizeHabit, validateImport: validateImport,
    mergeData: mergeData, escapeCSV: escapeCSV, toCSV: toCSV,
    createSampleData: createSampleData
  };
});
