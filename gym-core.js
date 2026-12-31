// Weekly workout plan and strength history. No page or storage access.
(function (root) {
  'use strict';

  // Estimated one-rep max: one number that rises with both weight and reps.
  function strength(set, bw) {
    if (bw) return set.reps;
    return set.reps < 2 ? set.weight : set.weight * (1 + set.reps / 30);
  }
  function dayKey(date) {
    var d = new Date(date);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  // The strongest set of each training day, oldest first.
  function sessions(logs, bw) {
    var best = {};
    (logs || []).forEach(function (l) {
      var k = dayKey(l.date);
      if (!best[k] || strength(l, bw) > strength(best[k], bw)) best[k] = l;
    });
    return Object.keys(best).sort().map(function (k) { return best[k]; });
  }

  // Weekday (0 is Sunday) to workout id. Days that are missing are rest days.
  function weekPlan(saved, days) {
    if (saved) return saved;
    var plan = {};
    [1, 3, 5].forEach(function (weekday, i) { if (days[i]) plan[weekday] = days[i].id; });
    return plan;
  }
  function planError(plan) {
    var n = Object.keys(plan).length;
    return n === 3 ? '' : 'Choose exactly 3 workout days (4 rest days). You have ' + n + '.';
  }

  var api = { strength: strength, dayKey: dayKey, sessions: sessions, weekPlan: weekPlan, planError: planError };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GymCore = api;
})(this);
