'use strict';
/* Habit Tracker Analytics — UI layer. All calculations live in logic.js. */
(function () {
  var L = window.HabitLogic;
  var KEY = 'habit-tracker-analytics:v1';
  var state = load();
  var selectedColor = L.COLORS[0];
  var selectedIcon = L.ICONS[0];
  var heatMode = 'all'; // 'all' or a habit id
  var detailDate = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function today() { return L.todayISO(); }
  function activeHabits() { return state.habits.filter(function (h) { return !h.archived; }); }
  function habitById(id) { return state.habits.find(function (h) { return h.id === id; }); }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var parsed = L.validateImport(JSON.parse(raw));
        if (parsed.valid) return parsed.data;
      }
    } catch (e) { /* corrupted storage falls through to a fresh state */ }
    return { version: 1, habits: [], completions: {} };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

  /* ---------------- Tabs ---------------- */
  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      document.querySelectorAll('.tab').forEach(function (t) {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      document.querySelectorAll('.panel').forEach(function (p) {
        p.classList.toggle('active', p.id === 'panel-' + tab.dataset.tab);
      });
    });
  });

  /* ---------------- Form setup ---------------- */
  $('fCategory').innerHTML = L.CATEGORIES.map(function (c) {
    return '<option>' + esc(c) + '</option>';
  }).join('');

  function renderSwatches() {
    $('fColors').innerHTML = L.COLORS.map(function (c) {
      return '<button type="button" class="swatch' + (c === selectedColor ? ' sel' : '') +
        '" data-color="' + c + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>';
    }).join('');
    $('fIcons').innerHTML = L.ICONS.map(function (i) {
      return '<button type="button" class="swatch' + (i === selectedIcon ? ' sel' : '') +
        '" data-icon="' + esc(i) + '" aria-label="Icon ' + esc(i) + '">' + esc(i) + '</button>';
    }).join('');
    $('fColors').querySelectorAll('[data-color]').forEach(function (b) {
      b.addEventListener('click', function () { selectedColor = b.dataset.color; renderSwatches(); });
    });
    $('fIcons').querySelectorAll('[data-icon]').forEach(function (b) {
      b.addEventListener('click', function () { selectedIcon = b.dataset.icon; renderSwatches(); });
    });
  }

  function resetForm() {
    $('habitForm').reset();
    $('fId').value = '';
    $('fTarget').value = '5';
    selectedColor = L.COLORS[0]; selectedIcon = L.ICONS[0];
    $('formTitle').textContent = 'Add a habit';
    $('formSubmit').textContent = 'Add habit';
    $('formCancel').classList.add('hidden');
    $('formHint').textContent = '';
    renderSwatches();
  }
  $('formCancel').addEventListener('click', resetForm);

  $('habitForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('fName').value.trim();
    if (!name) { $('formHint').textContent = 'Give the habit a name first.'; return; }
    var id = $('fId').value;
    var fields = {
      name: name, category: $('fCategory').value,
      weeklyTarget: Number($('fTarget').value),
      color: selectedColor, icon: selectedIcon
    };
    if (id && habitById(id)) {
      Object.assign(habitById(id), fields);
    } else {
      var newId = 'h-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
      state.habits.push(Object.assign({
        id: newId, archived: false, createdAt: today()
      }, fields));
      state.completions[newId] = [];
    }
    save(); resetForm(); render();
  });

  /* ---------------- Today ---------------- */
  function habitRow(h, date, opts) {
    opts = opts || {};
    var done = L.isCompleted(state.completions, h.id, date);
    var summary = L.summarizeHabit(h, state.completions[h.id] || [], today());
    var ops = opts.ops === false ? '' :
      '<div class="ops">' +
      '<button class="mini" data-act="edit" data-id="' + esc(h.id) + '">Edit</button>' +
      '<button class="mini" data-act="archive" data-id="' + esc(h.id) + '">' +
        (h.archived ? 'Restore' : 'Archive') + '</button>' +
      '<button class="mini danger" data-act="delete" data-id="' + esc(h.id) + '">Delete</button></div>';
    return '<div class="habit' + (done ? ' done' : '') + (h.archived ? ' archived-row' : '') + '">' +
      '<div class="badge" style="background:' + esc(h.color) + '">' + esc(h.icon) + '</div>' +
      '<div class="meta"><b>' + esc(h.name) + '</b><span>' + esc(h.category) +
      ' &middot; target ' + h.weeklyTarget + '/week &middot; streak ' + summary.currentStreak +
      ' day' + (summary.currentStreak === 1 ? '' : 's') +
      ' &middot; this week ' + summary.weeklyGoal.done + '/' + summary.weeklyGoal.target +
      '</span></div>' + ops +
      '<button class="check' + (done ? ' on' : '') + '" data-act="toggle" data-id="' + esc(h.id) +
      '" data-date="' + date + '" aria-label="Mark ' + esc(h.name) + ' on ' + date +
      (done ? ' not done' : ' done') + '">&#10003;</button></div>';
  }

  function renderToday() {
    var t = today();
    $('todayTitle').textContent = 'Today — ' + L.weekdayLabel(t) + ' ' + t;
    var count = L.countOnDate(state.habits, state.completions, t);
    $('todayPill').textContent = count.done + ' / ' + count.total + ' done';
    $('todayBar').style.width = count.percent + '%';

    var active = activeHabits();
    $('habitList').innerHTML = active.length
      ? active.map(function (h) { return habitRow(h, t); }).join('')
      : '<div class="empty">No active habits yet.<br>Add your first habit, or load sample data from the Data tab to explore.</div>';

    var archived = state.habits.filter(function (h) { return h.archived; });
    $('archivedBox').innerHTML = archived.length
      ? '<div class="archived"><h3>Archived</h3>' +
        archived.map(function (h) { return habitRow(h, t); }).join('') + '</div>'
      : '';
  }

  /* ---------------- Heatmap ---------------- */
  function renderHeatmap() {
    var sel = $('heatSelect');
    var current = heatMode;
    sel.innerHTML = '<option value="all">All active habits</option>' + activeHabits().map(function (h) {
      return '<option value="' + esc(h.id) + '">' + esc(h.name) + '</option>';
    }).join('');
    sel.value = (current === 'all' || habitById(current)) ? current : 'all';
    heatMode = sel.value;

    $('heatHint').textContent = heatMode === 'all'
      ? 'Each square is a day; darker means more habits completed. Click any past day to review or change it.'
      : 'Click any past day to toggle this habit for that day.';

    var grid = L.heatmapGrid(today(), 12);
    var active = activeHabits();
    $('heatmap').innerHTML = grid.map(function (column) {
      return column.map(function (cell) {
        var done, total;
        if (heatMode === 'all') {
          var c = L.countOnDate(state.habits, state.completions, cell.date);
          done = c.done; total = c.total;
        } else {
          done = L.isCompleted(state.completions, heatMode, cell.date) ? 1 : 0;
          total = 1;
        }
        var lvl = cell.isFuture ? 0 : L.heatmapIntensity(done, total);
        var label = cell.date + ': ' + (cell.isFuture ? 'in the future' : done + ' of ' + total + ' done');
        return '<button type="button" class="cell lvl' + lvl +
          (cell.isFuture ? ' future' : '') + (cell.isToday ? ' today' : '') +
          '" data-date="' + cell.date + '"' + (cell.isFuture ? ' disabled' : '') +
          ' title="' + label + '" aria-label="' + label + '"></button>';
      }).join('');
    }).join('');

    $('heatmap').querySelectorAll('[data-date]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (heatMode === 'all') {
          detailDate = b.dataset.date;
          renderDayDetail();
        } else {
          state.completions = L.toggleCompletion(state.completions, heatMode, b.dataset.date);
          save(); render();
        }
      });
    });
    renderDayDetail();
  }

  function renderDayDetail() {
    var box = $('dayDetail');
    if (!detailDate || heatMode !== 'all') { box.innerHTML = ''; return; }
    var active = activeHabits();
    box.innerHTML = '<h3>' + L.weekdayLabel(detailDate) + ' ' + detailDate + '</h3>' +
      (active.length
        ? active.map(function (h) { return habitRow(h, detailDate, { ops: false }); }).join('')
        : '<p class="hint">No active habits.</p>');
  }
  $('heatSelect').addEventListener('change', function () {
    heatMode = this.value; detailDate = null; renderHeatmap();
  });

  /* ---------------- Analytics ---------------- */
  function renderAnalytics() {
    var t = today();
    var active = activeHabits();
    var bestStreak = active.reduce(function (m, h) {
      return Math.max(m, L.currentStreak(state.completions[h.id] || [], t));
    }, 0);
    var r7 = L.overallCompletion(state.habits, state.completions, t, 7);
    var r28 = L.overallCompletion(state.habits, state.completions, t, 28);
    var r90 = L.overallCompletion(state.habits, state.completions, t, 90);
    var goalsMet = active.filter(function (h) {
      return L.weeklyGoalProgress(h, state.completions[h.id] || [], t).met;
    }).length;

    $('analyticsStats').innerHTML = [
      [bestStreak + ' day' + (bestStreak === 1 ? '' : 's'), 'Best current streak'],
      [r7.percent + '%', 'Completion, last 7 days'],
      [r28.percent + '%', 'Completion, last 28 days'],
      [r90.percent + '%', 'Completion, last 90 days'],
      [goalsMet + ' / ' + active.length, 'Weekly goals met this week']
    ].map(function (s) {
      return '<div class="stat"><b>' + s[0] + '</b><span>' + s[1] + '</span></div>';
    }).join('');

    var series = L.weeklySeries(state.habits, state.completions, t, 8);
    $('barChart').innerHTML = series.map(function (w) {
      return '<div class="bar-col" title="Week of ' + w.weekStart + ': ' + w.done + '/' + w.possible + '">' +
        '<span class="bar-val">' + w.percent + '%</span>' +
        '<div class="bar" style="height:' + Math.max(2, w.percent * 1.25) + 'px"></div>' +
        '<span class="bar-lab">' + esc(w.label) + '</span></div>';
    }).join('');

    var cats = L.categoryStats(state.habits, state.completions, t, 28)
      .filter(function (c) { return c.active > 0; });
    $('categoryStats').innerHTML = cats.length ? cats.map(function (c) {
      return '<div class="cat-row"><div class="cat-top"><span><b>' + esc(c.category) + '</b> (' +
        c.active + ' habit' + (c.active === 1 ? '' : 's') + ')</span><span>' + c.done + '/' +
        c.possible + ' &middot; ' + c.percent + '%</span></div>' +
        '<div class="cat-bar"><div style="width:' + c.percent + '%"></div></div></div>';
    }).join('') : '<p class="hint">No active habits yet.</p>';

    var head = '<tr><th>Habit</th><th>Streak</th><th>Longest</th><th>7d</th><th>28d</th>' +
      '<th>90d</th><th>Total</th><th>Weekly goal</th></tr>';
    var rows = active.map(function (h) {
      var s = L.summarizeHabit(h, state.completions[h.id] || [], t);
      return '<tr><td><b>' + esc(h.icon) + ' ' + esc(h.name) + '</b><br><span class="hint">' +
        esc(h.category) + '</span></td><td>' + s.currentStreak + '</td><td>' + s.longestStreak +
        '</td><td>' + s.last7.percent + '%</td><td>' + s.last28.percent + '%</td><td>' +
        s.last90.percent + '%</td><td>' + s.totalDone + '</td><td>' + s.weeklyGoal.done + '/' +
        s.weeklyGoal.target + (s.weeklyGoal.met ? ' &#10003;' : '') +
        '<div class="goalbar"><div style="width:' + s.weeklyGoal.percent + '%"></div></div></td></tr>';
    }).join('');
    $('habitTable').innerHTML = head + (rows ||
      '<tr><td colspan="8" class="hint">No active habits yet.</td></tr>');
  }

  /* ---------------- Hero + Data ---------------- */
  function renderHero() {
    var t = today();
    var count = L.countOnDate(state.habits, state.completions, t);
    var r28 = L.overallCompletion(state.habits, state.completions, t, 28);
    var best = activeHabits().reduce(function (m, h) {
      return Math.max(m, L.currentStreak(state.completions[h.id] || [], t));
    }, 0);
    $('heroStats').innerHTML = [
      [count.done + '/' + count.total, 'done today'],
      [best, 'best current streak (days)'],
      [r28.percent + '%', 'last 28 days'],
      [activeHabits().length, 'active habits']
    ].map(function (s) {
      return '<div class="hero-stat"><b>' + s[0] + '</b><span>' + s[1] + '</span></div>';
    }).join('');
  }

  function renderData() {
    var total = Object.keys(state.completions).reduce(function (n, id) {
      return n + state.completions[id].length;
    }, 0);
    $('storageInfo').textContent = state.habits.length + ' habit(s), ' + total +
      ' recorded completion(s), stored locally in this browser.';
  }

  function download(filename, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 500);
  }
  $('exportJson').addEventListener('click', function () {
    download('habit-tracker-backup-' + today() + '.json',
      JSON.stringify(state, null, 2), 'application/json');
  });
  $('exportCsv').addEventListener('click', function () {
    download('habit-completions-' + today() + '.csv',
      L.toCSV(state.habits, state.completions), 'text/csv');
  });

  function mergeImported(text, source) {
    var msg = $('importMsg');
    var parsed;
    try { parsed = JSON.parse(text); }
    catch (e) { msg.textContent = source + ' is not valid JSON: ' + e.message; return; }
    var check = L.validateImport(parsed);
    if (!check.valid) { msg.textContent = 'Import rejected: ' + check.errors.join(' '); return; }
    state = L.mergeData(state, parsed);
    save(); render();
    msg.textContent = 'Merged ' + check.data.habits.length + ' habit(s) from ' + source + '.' +
      (check.errors.length ? ' Notes: ' + check.errors.join(' ') : '');
  }
  $('importFile').addEventListener('change', function () {
    var file = this.files[0];
    if (!file) return;
    file.text().then(function (text) { mergeImported(text, file.name); });
    this.value = '';
  });
  $('importPaste').addEventListener('click', function () {
    mergeImported($('importText').value, 'pasted JSON');
  });
  $('loadSample').addEventListener('click', function () {
    state = L.mergeData(state, L.createSampleData(today()));
    save(); render();
    $('dataMsg').textContent = 'Sample data loaded: 4 example habits with 12 weeks of history. ' +
      'Delete or archive them any time from the Today tab.';
  });
  $('resetAll').addEventListener('click', function () {
    if (!window.confirm('Delete all habits and completions stored in this browser? Export a backup first if unsure.')) return;
    state = { version: 1, habits: [], completions: {} };
    detailDate = null; heatMode = 'all';
    save(); resetForm(); render();
    $('dataMsg').textContent = 'Everything has been reset.';
  });

  /* ---------------- Row actions (event delegation) ---------------- */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var h = habitById(btn.dataset.id);
    if (!h) return;
    if (btn.dataset.act === 'toggle') {
      state.completions = L.toggleCompletion(state.completions, h.id, btn.dataset.date);
      save(); render();
    } else if (btn.dataset.act === 'edit') {
      $('fId').value = h.id; $('fName').value = h.name;
      $('fCategory').value = h.category; $('fTarget').value = String(h.weeklyTarget);
      selectedColor = h.color; selectedIcon = h.icon;
      $('formTitle').textContent = 'Edit habit';
      $('formSubmit').textContent = 'Save changes';
      $('formCancel').classList.remove('hidden');
      renderSwatches();
      document.querySelector('[data-tab="today"]').click();
      $('fName').focus();
    } else if (btn.dataset.act === 'archive') {
      h.archived = !h.archived; save(); render();
    } else if (btn.dataset.act === 'delete') {
      if (!window.confirm('Delete "' + h.name + '" and its whole history?')) return;
      state.habits = state.habits.filter(function (x) { return x.id !== h.id; });
      delete state.completions[h.id];
      if (heatMode === h.id) heatMode = 'all';
      save(); render();
    }
  });

  function render() {
    renderHero(); renderToday(); renderHeatmap(); renderAnalytics(); renderData();
  }
  renderSwatches();
  render();
})();
