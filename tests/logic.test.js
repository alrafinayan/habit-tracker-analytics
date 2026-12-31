'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const habit = (over) => Object.assign({
  id: 'h1', name: 'Read', category: 'Study', weeklyTarget: 5,
  color: L.COLORS[0], icon: L.ICONS[0], archived: false, createdAt: '2026-01-01'
}, over || {});

test('isISODate accepts real dates and rejects impossible ones', () => {
  assert.equal(L.isISODate('2026-12-31'), true);
  assert.equal(L.isISODate('2024-02-29'), true);   // leap year
  assert.equal(L.isISODate('2026-02-29'), false);  // not a leap year
  assert.equal(L.isISODate('2026-13-01'), false);
  assert.equal(L.isISODate('31-12-2026'), false);
  assert.equal(L.isISODate(null), false);
});

test('addDaysISO crosses month and year boundaries', () => {
  assert.equal(L.addDaysISO('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDaysISO('2026-03-01', -1), '2026-02-28');
  assert.equal(L.addDaysISO('2026-01-15', 0), '2026-01-15');
});

test('diffDays and dateRange are consistent and inclusive', () => {
  assert.equal(L.diffDays('2026-01-01', '2026-01-08'), 7);
  assert.equal(L.diffDays('2026-01-08', '2026-01-01'), -7);
  assert.deepEqual(L.dateRange('2026-01-30', '2026-02-02'),
    ['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-02']);
  assert.deepEqual(L.dateRange('2026-02-02', '2026-01-30'), []);
});

test('lastNDays returns n oldest-first dates ending at end', () => {
  assert.deepEqual(L.lastNDays('2026-01-07', 3), ['2026-01-05', '2026-01-06', '2026-01-07']);
  assert.deepEqual(L.lastNDays('2026-01-07', 0), []);
});

test('startOfWeekISO returns the Monday of the week', () => {
  assert.equal(L.startOfWeekISO('2026-12-31'), '2026-12-28'); // Thu -> Mon
  assert.equal(L.startOfWeekISO('2026-12-28'), '2026-12-28'); // Monday itself
  assert.equal(L.startOfWeekISO('2027-01-03'), '2026-12-28'); // Sunday -> previous Mon
});

test('toggleCompletion adds, removes, sorts and does not mutate input', () => {
  const before = { h1: ['2026-01-03'] };
  const added = L.toggleCompletion(before, 'h1', '2026-01-01');
  assert.deepEqual(added.h1, ['2026-01-01', '2026-01-03']);
  assert.deepEqual(before.h1, ['2026-01-03']); // untouched
  const removed = L.toggleCompletion(added, 'h1', '2026-01-03');
  assert.deepEqual(removed.h1, ['2026-01-01']);
  assert.throws(() => L.toggleCompletion({}, 'h1', 'not-a-date'));
});

test('currentStreak counts today, allows one-day grace, else zero', () => {
  const dates = ['2026-01-05', '2026-01-06', '2026-01-07'];
  assert.equal(L.currentStreak(dates, '2026-01-07'), 3);
  assert.equal(L.currentStreak(dates, '2026-01-08'), 3); // today pending, streak alive
  assert.equal(L.currentStreak(dates, '2026-01-09'), 0); // missed a full day
  assert.equal(L.currentStreak([], '2026-01-07'), 0);
});

test('longestStreak finds the longest run across gaps and duplicates', () => {
  const dates = ['2026-01-01', '2026-01-02', '2026-01-04', '2026-01-05',
    '2026-01-06', '2026-01-06', '2026-01-10'];
  assert.equal(L.longestStreak(dates), 3);
  assert.equal(L.longestStreak([]), 0);
});

test('completionRate measures only inside the window', () => {
  const dates = ['2025-12-01', '2026-01-05', '2026-01-06', '2026-01-07'];
  assert.deepEqual(L.completionRate(dates, '2026-01-07', 7),
    { done: 3, total: 7, percent: 42.9 });
  assert.deepEqual(L.completionRate(dates, '2026-01-07', 0),
    { done: 0, total: 0, percent: 0 });
});

test('overallCompletion aggregates active habits only', () => {
  const habits = [habit(), habit({ id: 'h2', archived: true })];
  const completions = { h1: ['2026-01-07'], h2: ['2026-01-07', '2026-01-06'] };
  assert.deepEqual(L.overallCompletion(habits, completions, '2026-01-07', 7),
    { done: 1, total: 7, percent: 14.3 });
});

test('countOnDate reports done/total for a single day', () => {
  const habits = [habit(), habit({ id: 'h2' }), habit({ id: 'h3', archived: true })];
  const completions = { h1: ['2026-01-07'], h2: [], h3: ['2026-01-07'] };
  assert.deepEqual(L.countOnDate(habits, completions, '2026-01-07'),
    { done: 1, total: 2, percent: 50 });
});

test('weeklyGoalProgress counts Mon-Sun week against target', () => {
  // Week of Mon 2026-12-28 .. Sun 2027-01-03; ref Thu 2026-12-31.
  const dates = ['2026-12-28', '2026-12-29', '2026-12-31', '2026-12-20'];
  const p = L.weeklyGoalProgress(habit({ weeklyTarget: 3 }), dates, '2026-12-31');
  assert.equal(p.weekStart, '2026-12-28');
  assert.equal(p.weekEnd, '2027-01-03');
  assert.equal(p.done, 3);
  assert.equal(p.met, true);
  assert.equal(p.remaining, 0);
  assert.equal(p.percent, 100);
});

test('categoryStats groups habits and computes percentages', () => {
  const habits = [habit(), habit({ id: 'h2', category: 'Fitness' })];
  const completions = { h1: L.lastNDays('2026-01-07', 7), h2: ['2026-01-07'] };
  const stats = L.categoryStats(habits, completions, '2026-01-07', 7);
  assert.deepEqual(stats.map((s) => s.category), ['Fitness', 'Study']);
  assert.equal(stats[1].percent, 100);
  assert.equal(stats[0].done, 1);
  assert.equal(stats[0].possible, 7);
});

test('weeklySeries returns 8 weeks ending with the current week', () => {
  const habits = [habit()];
  const completions = { h1: L.lastNDays('2026-12-31', 4) }; // Mon-Thu of current week
  const series = L.weeklySeries(habits, completions, '2026-12-31', 8);
  assert.equal(series.length, 8);
  assert.equal(series[7].weekStart, '2026-12-28');
  assert.equal(series[7].done, 4);
  assert.equal(series[7].possible, 4); // future Fri-Sun excluded
  assert.equal(series[7].percent, 100);
  assert.equal(series[0].possible, 7);
});

test('heatmapGrid builds 12 Mon-Sun columns ending in the current week', () => {
  const grid = L.heatmapGrid('2026-12-31', 12); // Thursday
  assert.equal(grid.length, 12);
  assert.ok(grid.every((col) => col.length === 7));
  assert.equal(grid[11][0].date, '2026-12-28'); // Monday of current week
  assert.equal(grid[11][3].isToday, true);      // Thursday
  assert.equal(grid[11][4].isFuture, true);     // Friday not yet reached
  assert.equal(grid[0][0].date, L.addDaysISO('2026-12-28', -77));
});

test('heatmapIntensity maps ratios to levels 0-4', () => {
  assert.equal(L.heatmapIntensity(0, 4), 0);
  assert.equal(L.heatmapIntensity(1, 4), 1);
  assert.equal(L.heatmapIntensity(2, 4), 2);
  assert.equal(L.heatmapIntensity(3, 4), 3);
  assert.equal(L.heatmapIntensity(4, 4), 4);
  assert.equal(L.heatmapIntensity(0, 0), 0);
});

test('validateImport normalizes good data and rejects bad shapes', () => {
  const good = L.validateImport({
    habits: [habit({ category: 'Nope', weeklyTarget: 99, extra: 'drop me' })],
    completions: { h1: ['2026-01-02', '2026-01-01', '2026-01-01', 'bogus'], ghost: ['2026-01-01'] }
  });
  assert.equal(good.valid, true);
  assert.equal(good.data.habits[0].category, 'Other');
  assert.equal(good.data.habits[0].weeklyTarget, 7);
  assert.equal(good.data.habits[0].extra, undefined);
  assert.deepEqual(good.data.completions.h1, ['2026-01-01', '2026-01-02']);
  assert.equal(good.data.completions.ghost, undefined);

  assert.equal(L.validateImport(null).valid, false);
  assert.equal(L.validateImport({ habits: 'x', completions: {} }).valid, false);
  assert.equal(L.validateImport({ habits: [{ name: 'No id' }], completions: {} }).valid, false);
  assert.equal(L.validateImport({
    habits: [habit(), habit()], completions: {}
  }).valid, false); // duplicate ids
});

test('mergeData unions completions, adds new habits, deletes nothing', () => {
  const current = { version: 1, habits: [habit()], completions: { h1: ['2026-01-01'] } };
  const imported = {
    version: 1,
    habits: [habit({ name: 'Read more' }), habit({ id: 'h2', name: 'Walk' })],
    completions: { h1: ['2026-01-02'], h2: ['2026-01-02'] }
  };
  const merged = L.mergeData(current, imported);
  assert.equal(merged.habits.length, 2);
  assert.equal(merged.habits.find((h) => h.id === 'h1').name, 'Read more');
  assert.deepEqual(merged.completions.h1, ['2026-01-01', '2026-01-02']);
  assert.deepEqual(merged.completions.h2, ['2026-01-02']);
  assert.throws(() => L.mergeData(current, { habits: 'x' }));
});

test('toCSV escapes commas/quotes and sorts by date', () => {
  const habits = [habit({ name: 'Read, "daily"' }), habit({ id: 'h2', name: 'Walk' })];
  const csv = L.toCSV(habits, { h1: ['2026-01-02'], h2: ['2026-01-01'] });
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'date,habit_id,habit_name,category,completed');
  assert.equal(lines[1], '2026-01-01,h2,Walk,Study,yes');
  assert.equal(lines[2], '2026-01-02,h1,"Read, ""daily""",Study,yes');
});

test('summarizeHabit bundles streaks, rates and weekly goal', () => {
  const dates = L.lastNDays('2026-12-31', 10);
  const s = L.summarizeHabit(habit({ weeklyTarget: 4 }), dates, '2026-12-31');
  assert.equal(s.currentStreak, 10);
  assert.equal(s.longestStreak, 10);
  assert.equal(s.totalDone, 10);
  assert.equal(s.last7.percent, 100);
  assert.equal(s.doneToday, true);
  assert.equal(s.weeklyGoal.done, 4); // Mon-Thu this week
});

test('createSampleData is deterministic, valid and in the past 12 weeks', () => {
  const a = L.createSampleData('2026-12-31');
  const b = L.createSampleData('2026-12-31');
  assert.deepEqual(a, b);
  assert.equal(L.validateImport(a).valid, true);
  assert.equal(a.habits.length, 4);
  for (const h of a.habits) {
    const dates = a.completions[h.id];
    assert.ok(dates.length > 20, h.id + ' should have history');
    assert.ok(dates.every((d) => d <= '2026-12-31' && d >= L.addDaysISO('2026-12-31', -83)));
  }
});

test('normalizeHabit rejects missing id/name and clamps target', () => {
  assert.equal(L.normalizeHabit({ name: 'x' }), null);
  assert.equal(L.normalizeHabit({ id: 'x', name: '  ' }), null);
  assert.equal(L.normalizeHabit(habit({ weeklyTarget: 0 })).weeklyTarget, 1);
});
