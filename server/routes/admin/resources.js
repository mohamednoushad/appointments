const express = require('express');
const pool = require('../../db/pool');
const { requireAdmin } = require('../../middleware/requireAuth');

const router = express.Router();
router.use(requireAdmin);

router.get('/', async (req, res) => {
  const result = await pool.query('SELECT * FROM resources ORDER BY name');
  res.json({ resources: result.rows });
});

router.post('/', async (req, res) => {
  const { name, resource_type, slot_duration_minutes } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });

  const result = await pool.query(
    `INSERT INTO resources (name, resource_type, slot_duration_minutes)
     VALUES ($1, $2, $3) RETURNING *`,
    [name, resource_type || 'generic', slot_duration_minutes || 30]
  );
  res.status(201).json({ resource: result.rows[0] });
});

router.put('/:id', async (req, res) => {
  const { name, resource_type, slot_duration_minutes, is_active } = req.body;
  const result = await pool.query(
    `UPDATE resources SET
       name = COALESCE($1, name),
       resource_type = COALESCE($2, resource_type),
       slot_duration_minutes = COALESCE($3, slot_duration_minutes),
       is_active = COALESCE($4, is_active)
     WHERE id = $5 RETURNING *`,
    [name, resource_type, slot_duration_minutes, is_active, req.params.id]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: 'Resource not found' });
  res.json({ resource: result.rows[0] });
});

router.delete('/:id', async (req, res) => {
  const inUse = await pool.query('SELECT 1 FROM appointments WHERE resource_id = $1 LIMIT 1', [
    req.params.id,
  ]);
  if (inUse.rowCount > 0) {
    return res
      .status(409)
      .json({ error: 'Resource has appointments on record; deactivate it instead of deleting.' });
  }
  const result = await pool.query('DELETE FROM resources WHERE id = $1 RETURNING id', [req.params.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Resource not found' });
  res.json({ ok: true });
});

module.exports = router;
