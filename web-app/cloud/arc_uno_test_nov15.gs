/**
 * The Arduino UNO sleeve test of Nov 15, 2026 (airhold1116 over USB, web app on 127.0.0.1:5173),
 * recovered from the web app's saved state in Chrome. Only the moments the web app recorded are
 * left: 5 moves detected by the sleeve and 3 presses of "I repositioned them". The continuous
 * angle was not saved that day (the 5-minute log was added to the web app that afternoon).
 *
 * Add this as a script file next to arc_telemetry.gs and Run loadUnoTestNov15() once.
 * Rows go in as device "uno-test". Running it again replaces them (same rows, no duplicates).
 *
 * Each row is one 5-minute block that had an event. Because only event moments exist:
 *   knee_avg / knee_min / knee_max = the knee angle at those moments (not a 5-minute average),
 *   readings = how many events (not sensor readings), moves = moves the sleeve detected.
 */

const UNO_TEST_DEVICE = 'uno-test';

// t (block start, ms), time_et, knee_avg, knee_min, knee_max, moves, events, note
const UNO_TEST_ROWS = [
  [1794765600000, '2026-11-15 13:00', 8, 8, 8, 1, 1, 'sleeve move'],
  [1794771300000, '2026-11-15 14:35', -24, -42, -6, 2, 2, 'sleeve moves'],
  [1794771600000, '2026-11-15 14:40', -7, -7, -7, 1, 1, 'sleeve move'],
  [1794772200000, '2026-11-15 14:50', 14, 14, 14, 0, 3, '3 x "I repositioned them" (button test)'],
  [1794773100000, '2026-11-15 15:05', 73, 73, 73, 1, 1, 'sleeve move'],
];

function loadUnoTestNov15() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = sheet_();
    const last = sh.getLastRow();
    if (last > 1) {                                   // drop earlier copies of these rows
      const all = sh.getRange(2, 1, last - 1, HEAD.length).getValues();
      const keep = all.filter(r => r[2] !== UNO_TEST_DEVICE);
      if (keep.length !== all.length) {
        sh.getRange(2, 1, last - 1, HEAD.length).clearContent();
        if (keep.length) sh.getRange(2, 1, keep.length, HEAD.length).setValues(keep);
      }
    }
    const now = new Date().toISOString();
    const rows = UNO_TEST_ROWS.map(r => [r[0], r[1], UNO_TEST_DEVICE, r[2], r[3], r[4], '', '', r[5], '',
      'Day', 'test: ' + r[7], r[6], now]);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEAD.length).setValues(rows);
    Logger.log('UNO test rows written: ' + rows.length);
  } finally {
    lock.releaseLock();
  }
}
