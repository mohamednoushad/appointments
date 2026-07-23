const express = require('express');
const pool = require('../db/pool');
const { requireAnyUser } = require('../middleware/requireAuth');
const { getAvailableSlots } = require('../services/availabilityEngine');

const router = express.Router();

router.get('/', requireAnyUser, async (req, res) => {
  const result = await pool.query(
    `SELECT id, name, resource_type, slot_duration_minutes
     FROM resources WHERE is_active = true ORDER BY name`
  );
  res.json({ resources: result.rows });
});

router.get('/:id/availability', requireAnyUser, async (req, res) => {
  const { date } = req.query;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'date query param (YYYY-MM-DD) is required' });
  }
  const slots = await getAvailableSlots({ resourceId: req.params.id, dateStr: date });
  res.json({ slots });
});

module.exports = router;
