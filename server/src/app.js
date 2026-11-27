const cors = require('cors');
const cookieParser = require('cookie-parser');
const express = require('express');
const helmet = require('helmet');
const authRoutes = require('./routes/authRoutes');
const healthRoutes = require('./routes/healthRoutes');
const userRoutes = require('./routes/userRoutes');
const subscriptionRoutes = require('./routes/subscriptionRoutes');
const stripeWebhookRoutes = require('./routes/stripeWebhookRoutes');
const supportRoutes = require('./routes/supportRoutes');
const legalRoutes = require('./routes/legalRoutes');
const aiRoutes = require('./routes/aiRoutes');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');

const configuredOrigins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const developmentOrigins = process.env.NODE_ENV !== 'production'
  ? ['http://localhost:8081', 'http://localhost:8082', 'http://localhost:8083']
  : [];
const allowedOrigins = new Set([...configuredOrigins, ...developmentOrigins]);

const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }

    const error = new Error('Origin is not allowed by CORS.');
    error.status = 403;
    callback(error);
  },
}));
app.use('/api/subscriptions/webhook', stripeWebhookRoutes);
app.use('/api/stripe/webhook', stripeWebhookRoutes);
app.use('/api/webhooks/stripe', stripeWebhookRoutes);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.get('/health', (_req, res) => {
  res.json({ ok: true });
});
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/ai', aiRoutes);
app.use('/', legalRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
