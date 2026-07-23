// Postgres error codes we translate into clean HTTP responses.
const PG_UNIQUE_VIOLATION = '23505';
const PG_EXCLUSION_VIOLATION = '23P01';

function errorHandler(err, req, res, next) {
  if (err.code === PG_EXCLUSION_VIOLATION) {
    return res.status(409).json({ error: 'That time slot was just booked by someone else. Please pick another.' });
  }
  if (err.code === PG_UNIQUE_VIOLATION) {
    return res.status(409).json({ error: 'That record already exists.' });
  }
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
}

module.exports = errorHandler;
