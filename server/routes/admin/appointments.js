const express = require('express');
const pool = require('../../db/pool');
const { requireAdmin } = require('../../middleware/requireAuth');

const router = express.Router();
router.use(requireAdmin);

const ALLOWED_TRANSITIONS = {
  booked: ['checked_in', 'cancelled', 'no_show'],
  checked_in: ['completed', 'cancelled'],
};

router.get('/', async (req, res) => {
  const { date, resource_id, status } = req.query;
  const conditions = [];
  const params = [];

  if (date) {
    params.push(date);
    conditions.push(`a.start_time::date = $${params.length}::date`);
  }
  if (resource_id) {
    params.push(resource_id);
    conditions.push(`a.resource_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conditions.push(`a.status = $${params.length}`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT a.id, a.resource_id, r.name AS resource_name, a.user_id,
            u.full_name, u.company_name, u.email,
            a.start_time, a.end_time, a.status, a.notes
     FROM appointments a
     JOIN resources r ON r.id = a.resource_id
     JOIN users u ON u.id = a.user_id
     ${whereClause}
     ORDER BY a.start_time`,
    params
  );
  res.json({ appointments: result.rows });
});

router.patch('/:id/status', async (req, res) => {
  const { status } = req.body;
  const current = await pool.query('SELECT status FROM appointments WHERE id = $1', [req.params.id]);
  if (current.rowCount === 0) return res.status(404).json({ error: 'Appointment not found' });

  const currentStatus = current.rows[0].status;
  const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: `Cannot move appointment from ${currentStatus} to ${status}` });
  }

  const result = await pool.query(
    `UPDATE appointments SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`,
    [status, req.params.id]
  );
  res.json({ appointment: result.rows[0] });
});

module.exports = router;
