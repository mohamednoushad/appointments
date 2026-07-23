const express = require('express');
const pool = require('../db/pool');
const { requireGrower } = require('../middleware/requireAuth');

const router = express.Router();

router.post('/', requireGrower, async (req, res) => {
  const { resource_id, start_time, end_time } = req.body;
  if (!resource_id || !start_time || !end_time) {
    return res.status(400).json({ error: 'resource_id, start_time, and end_time are required' });
  }

  const result = await pool.query(
    `INSERT INTO appointments (resource_id, user_id, start_time, end_time, status)
     VALUES ($1, $2, $3, $4, 'booked')
     RETURNING id, resource_id, start_time, end_time, status`,
    [resource_id, req.session.user.id, start_time, end_time]
  );
  res.status(201).json({ appointment: result.rows[0] });
});

router.get('/mine', requireGrower, async (req, res) => {
  const result = await pool.query(
    `SELECT a.id, a.resource_id, r.name AS resource_name, a.start_time, a.end_time, a.status
     FROM appointments a
     JOIN resources r ON r.id = a.resource_id
     WHERE a.user_id = $1
     ORDER BY a.start_time DESC`,
    [req.session.user.id]
  );
  res.json({ appointments: result.rows });
});

router.patch('/:id/cancel', requireGrower, async (req, res) => {
  const result = await pool.query(
    `UPDATE appointments SET status = 'cancelled', updated_at = now()
     WHERE id = $1 AND user_id = $2 AND status = 'booked'
     RETURNING id, status`,
    [req.params.id, req.session.user.id]
  );
  if (result.rowCount === 0) {
    return res.status(404).json({ error: 'Appointment not found, not yours, or not cancellable' });
  }
  res.json({ appointment: result.rows[0] });
});

module.exports = router;
