require('dotenv').config();

const path = require('path');
const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);

const pool = require('./db/pool');
const errorHandler = require('./middleware/errorHandler');

const healthRouter = require('./routes/health');
const authRouter = require('./routes/auth');
const publicBoardRouter = require('./routes/publicBoard');
const resourcesRouter = require('./routes/resources');
const appointmentsRouter = require('./routes/appointments');
const adminResourcesRouter = require('./routes/admin/resources');
const adminAvailabilityRouter = require('./routes/admin/availability');
const adminAppointmentsRouter = require('./routes/admin/appointments');

const app = express();

// Behind the Caddy reverse proxy in production, Node only ever sees plain
// HTTP from localhost — trust proxy so req.secure reflects the original
// HTTPS request (required for the secure cookie below to actually get set).
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use(express.json());
app.use(
  session({
    store: new pgSession({ pool, tableName: 'session' }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 24 * 7, // 1 week
    },
  })
);

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/public/board', publicBoardRouter);
app.use('/api/resources', resourcesRouter);
app.use('/api/appointments', appointmentsRouter);
app.use('/api/admin/resources', adminResourcesRouter);
app.use('/api/admin/appointments', adminAppointmentsRouter);
app.use('/api/admin', adminAvailabilityRouter);

app.use(express.static(path.join(__dirname, '..', 'public')));

app.use(errorHandler);

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Appointments server listening on http://localhost:${port}`);
});
