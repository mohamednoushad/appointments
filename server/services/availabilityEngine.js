const pool = require('../db/pool');
const { toMinutes, subtractInterval, chunkIntoSlots } = require('./timeUtils');

// Minutes-since-midnight -> real Date, interpreted in the process TZ (see .env TZ).
function minutesToDate(dateStr, minutes) {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return new Date(`${dateStr}T${h}:${m}:00`);
}

function getWeeklyWindows(rules, dayOfWeek) {
  return rules
    .filter((r) => r.day_of_week === dayOfWeek)
    .map((r) => ({ start: toMinutes(r.start_time), end: toMinutes(r.end_time) }));
}

function applyExceptions(windows, exceptions) {
  let result = windows;
  for (const ex of exceptions) {
    if (ex.exception_type === 'closed') {
      if (ex.start_time == null) {
        return []; // whole day closed
      }
      result = subtractInterval(result, toMinutes(ex.start_time), toMinutes(ex.end_time));
    } else if (ex.exception_type === 'custom_hours') {
      result = [{ start: toMinutes(ex.start_time), end: toMinutes(ex.end_time) }];
    }
  }
  return result;
}

function generateCandidateSlots(windows, slotDurationMinutes, dateStr) {
  return chunkIntoSlots(windows, slotDurationMinutes).map((s) => ({
    start_time: minutesToDate(dateStr, s.startMin),
    end_time: minutesToDate(dateStr, s.endMin),
  }));
}

function removeBookedSlots(candidateSlots, existingAppointments) {
  return candidateSlots.map((slot) => {
    const overlaps = existingAppointments.some(
      (a) => slot.start_time < a.end_time && slot.end_time > a.start_time
    );
    return { ...slot, available: !overlaps };
  });
}

function removePastSlots(slots, now) {
  return slots.filter((s) => s.start_time > now);
}

// Orchestrator: given a resource + date, return the bookable slot list.
async function getAvailableSlots({ resourceId, dateStr, now = new Date() }) {
  const resourceResult = await pool.query(
    'SELECT id, slot_duration_minutes, is_active FROM resources WHERE id = $1',
    [resourceId]
  );
  const resource = resourceResult.rows[0];
  if (!resource || !resource.is_active) {
    const err = new Error('Resource not found or inactive');
    err.status = 404;
    throw err;
  }

  const dayOfWeek = new Date(`${dateStr}T00:00:00`).getDay();

  const [rulesResult, exceptionsResult, appointmentsResult] = await Promise.all([
    pool.query('SELECT day_of_week, start_time, end_time FROM availability_rules WHERE resource_id = $1', [
      resourceId,
    ]),
    pool.query(
      'SELECT exception_type, start_time, end_time FROM availability_exceptions WHERE resource_id = $1 AND exception_date = $2',
      [resourceId, dateStr]
    ),
    pool.query(
      `SELECT start_time, end_time FROM appointments
       WHERE resource_id = $1 AND start_time::date = $2::date AND status <> 'cancelled'`,
      [resourceId, dateStr]
    ),
  ]);

  let windows = getWeeklyWindows(rulesResult.rows, dayOfWeek);
  windows = applyExceptions(windows, exceptionsResult.rows);

  let slots = generateCandidateSlots(windows, resource.slot_duration_minutes, dateStr);
  slots = removeBookedSlots(slots, appointmentsResult.rows);
  slots = removePastSlots(slots, now);

  return slots;
}

module.exports = {
  getAvailableSlots,
  // exported for unit testing / reuse
  getWeeklyWindows,
  applyExceptions,
  generateCandidateSlots,
  removeBookedSlots,
  removePastSlots,
};
