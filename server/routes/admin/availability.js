const express = require('express');
const pool = require('../../db/pool');
const { requireAdmin } = require('../../middleware/requireAuth');

const router = express.Router();
router.use(requireAdmin);

// --- Weekly recurring rules -------------------------------------------------

router.get('/resources/:id/rules', async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM availability_rules WHERE resource_id = $1 ORDER BY day_of_week, start_time',
    [req.params.id]
  );
  res.json({ rules: result.rows });
});

router.post('/resources/:id/rules', async (req, res) => {
  const { day_of_week, start_time, end_time } = req.body;
  if (day_of_week === undefined || !start_time || !end_time) {
    return res.status(400).json({ error: 'day_of_week, start_time, and end_time are required' });
  }
  const result = await pool.query(
    `INSERT INTO availability_rules (resource_id, day_of_week, start_time, end_time)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [req.params.id, day_of_week, start_time, end_time]
  );
  res.status(201).json({ rule: result.rows[0] });
});

router.put('/rules/:ruleId', async (req, res) => {
  const { day_of_week, start_time, end_time } = req.body;
  const result = await pool.query(
    `UPDATE availability_rules SET
       day_of_week = COALESCE($1, day_of_week),
       start_time = COALESCE($2, start_time),
       end_time = COALESCE($3, end_time)
     WHERE id = $4 RETURNING *`,
    [day_of_week, start_time, end_time, req.params.ruleId]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: 'Rule not found' });
  res.json({ rule: result.rows[0] });
});

router.delete('/rules/:ruleId', async (req, res) => {
  const result = await pool.query('DELETE FROM availability_rules WHERE id = $1 RETURNING id', [
    req.params.ruleId,
  ]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Rule not found' });
  res.json({ ok: true });
});

// --- Date-specific exceptions (closures / custom hours) --------------------

router.get('/resources/:id/exceptions', async (req, res) => {
  const { from, to } = req.query;
  const params = [req.params.id];
  let query = 'SELECT * FROM availability_exceptions WHERE resource_id = $1';
  if (from) {
    params.push(from);
    query += ` AND exception_date >= $${params.length}`;
  }
  if (to) {
    params.push(to);
    query += ` AND exception_date <= $${params.length}`;
  }
  query += ' ORDER BY exception_date';
  const result = await pool.query(query, params);
  res.json({ exceptions: result.rows });
});

router.post('/resources/:id/exceptions', async (req, res) => {
  const { exception_date, exception_type, start_time, end_time, reason } = req.body;
  if (!exception_date) return res.status(400).json({ error: 'exception_date is required' });

  const result = await pool.query(
    `INSERT INTO availability_exceptions (resource_id, exception_date, exception_type, start_time, end_time, reason)
     VALUES ($1, $2, COALESCE($3, 'closed'), $4, $5, $6) RETURNING *`,
    [req.params.id, exception_date, exception_type, start_time || null, end_time || null, reason || null]
  );
  res.status(201).json({ exception: result.rows[0] });
});

router.delete('/exceptions/:exceptionId', async (req, res) => {
  const result = await pool.query('DELETE FROM availability_exceptions WHERE id = $1 RETURNING id', [
    req.params.exceptionId,
  ]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Exception not found' });
  res.json({ ok: true });
});

module.exports = router;
