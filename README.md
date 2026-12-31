# Habit Tracker Analytics

A habit tracker with streaks, a 12-week heatmap and real analytics — built with
plain HTML, CSS and JavaScript. No frameworks, no CDN, no build step, and no
account: everything is stored in your own browser's `localStorage`.

**Live demo:** https://alrafinayan.github.io/habit-tracker-analytics/

## Features

### Today
- Check off today's habits with one tap; a progress bar and `done / total`
  counter update instantly.
- Add, edit, archive/restore and delete habits.
- Each habit has a **category** (Health, Study, Work, Mindfulness, Fitness,
  Home, Social, Other), a **weekly target** (1–7 days), and a **colour and
  icon** chosen from preset lists.
- Every habit row shows its current streak and this week's goal progress
  (e.g. `3/5`).
- Archived habits are kept out of the way but never lose their history.

### Calendar / Heatmap
- GitHub-style heatmap of the **last 12 weeks** (Monday–Sunday columns),
  with a Less → More legend and today outlined.
- Switch between **all active habits** (darker = more habits done that day)
  and a **single habit**.
- Click any past day: in single-habit mode it toggles that day directly;
  in all-habits mode it opens a day panel where each habit can be toggled.
  Future days are shown faded and cannot be edited.

### Analytics
- Best current streak, and overall completion for the **last 7, 28 and
  90 days**.
- **CSS bar chart** of the last 8 weeks' completion percentage.
- **Per-category stats** over the last 28 days (habits, completions,
  percentage bars).
- Per-habit table: current streak, longest streak, 7/28/90-day completion,
  total completions, and weekly-goal progress with a progress bar.
- Streaks have a one-day grace: if today isn't done yet but yesterday was,
  the streak is still alive until the day ends.

### Data
- **localStorage** persistence under a single key
  (`habit-tracker-analytics:v1`); nothing leaves the browser.
- **Export JSON** backup and **import JSON with merge** (file picker or
  paste): habits are matched by id, completion dates are unioned, and
  nothing already stored is deleted by an import. Invalid imports are
  rejected with a readable error; bad/duplicate dates are cleaned.
- **Export CSV** — one row per completion
  (`date,habit_id,habit_name,category,completed`), properly quoted.
- **Sample data loader** adds four example habits with 12 weeks of history
  so the heatmap and analytics can be explored immediately. Sample data is
  only ever added when you click the button — the app starts empty.
- **Reset** clears everything, after a confirmation.

## How to run

Just open `index.html` in a browser, or serve the folder with any static
server:

```bash
# from this folder
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Project structure

| File | Purpose |
| --- | --- |
| `index.html` | Page structure: hero, tabs (Today / Heatmap / Analytics / Data) |
| `styles.css` | Responsive styling, heatmap levels, CSS bar chart |
| `app.js` | UI layer: rendering, tabs, forms, localStorage, import/export |
| `logic.js` | Pure logic (UMD): date helpers, streaks, rates, heatmap grid, weekly goals, category stats, import validation/merge, CSV, sample data |
| `tests/logic.test.js` | Automated tests for `logic.js` using `node:test` |

The split matters: all calculations live in `logic.js` with no DOM access,
so they can be tested in Node and reused anywhere; `app.js` only renders
what the logic returns.

## Tests

Requires Node.js (18+). No dependencies to install:

```bash
node --test
```

The suite covers ISO date handling (including leap years and month/year
boundaries), streak calculation with the one-day grace, completion rates,
weekly goals, category stats, the 8-week series, heatmap grid generation
and intensity levels, import validation/normalisation, merge behaviour,
CSV escaping, and the deterministic sample-data generator.

## Data format

```json
{
  "version": 1,
  "habits": [
    {
      "id": "h-abc123",
      "name": "Read 20 minutes",
      "category": "Study",
      "weeklyTarget": 5,
      "color": "#2563eb",
      "icon": "✎",
      "archived": false,
      "createdAt": "2026-12-31"
    }
  ],
  "completions": {
    "h-abc123": ["2026-12-29", "2026-12-30", "2026-12-31"]
  }
}
```

## License

MIT © Al Rafi Nayan — see [LICENSE](LICENSE).
