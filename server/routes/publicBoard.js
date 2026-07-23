const express = require('express');
const pool = require('../db/pool');
const { getWeeklyWindows, applyExceptions } = require('../services/availabilityEngine');

const router = express.Router();

function minutesToHHMM(min) {
  const h = String(Math.floor(min / 60)).padStart(2, '0');
  const m = String(min % 60).padStart(2, '0');
  return `${h}:${m}`;
}

router.get('/', async (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const dayOfWeek = new Date(`${date}T00:00:00`).getDay();

  const [resourcesResult, appointmentsResult] = await Promise.all([
    pool.query(
      'SELECT id, name, resource_type FROM resources WHERE is_active = true ORDER BY name'
    ),
    pool.query(
      `SELECT a.id, a.resource_id, a.start_time, a.end_time, a.status, u.company_name
       FROM appointments a
       JOIN users u ON u.id = a.user_id
       WHERE a.start_time::date = $1::date AND a.status <> 'cancelled'
       ORDER BY a.start_time`,
      [date]
    ),
  ]);

  const resourceIds = resourcesResult.rows.map((r) => r.id);
  const [rulesResult, exceptionsResult] = await Promise.all([
    resourceIds.length
      ? pool.query('SELECT resource_id, day_of_week, start_time, end_time FROM availability_rules WHERE resource_id = ANY($1)', [resourceIds])
      : { rows: [] },
    resourceIds.length
      ? pool.query(
          `SELECT resource_id, exception_type, start_time, end_time FROM availability_exceptions
           WHERE resource_id = ANY($1) AND exception_date = $2`,
          [resourceIds, date]
        )
      : { rows: [] },
  ]);

  const board = resourcesResult.rows.map((resource) => {
    const rules = rulesResult.rows.filter((r) => r.resource_id === resource.id);
    const exceptions = exceptionsResult.rows.filter((e) => e.resource_id === resource.id);
    const windows = applyExceptions(getWeeklyWindows(rules, dayOfWeek), exceptions);

    return {
      ...resource,
      hours: windows.map((w) => ({ start_time: minutesToHHMM(w.start), end_time: minutesToHHMM(w.end) })),
      appointments: appointmentsResult.rows.filter((a) => a.resource_id === resource.id),
    };
  });

  res.json({ date, board });
});

module.exports = router;
