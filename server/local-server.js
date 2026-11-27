require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });

const app = require('./src/app');

function startServer({
  application = app,
  env = process.env,
  port = Number(env.PORT || 5000),
  logger = console,
} = {}) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const missingVariables = [];
  if (!env.GEMINI_API_KEY) missingVariables.push('GEMINI_API_KEY');
  if (!env.GEMINI_MODEL) missingVariables.push('GEMINI_MODEL');
  if (!env.MONGODB_URI) missingVariables.push('MONGODB_URI');
  if (!env.JWT_ACCESS_SECRET && !env.JWT_SECRET) {
    missingVariables.push('JWT_ACCESS_SECRET or JWT_SECRET');
  }
  if (!env.SUPABASE_URL) missingVariables.push('SUPABASE_URL');
  if (!env.SUPABASE_PUBLISHABLE_KEY && !env.SUPABASE_ANON_KEY) {
    missingVariables.push('SUPABASE_PUBLISHABLE_KEY or SUPABASE_ANON_KEY');
  }
  if (!env.SUPABASE_SERVICE_ROLE_KEY) missingVariables.push('SUPABASE_SERVICE_ROLE_KEY');
  if (missingVariables.length) {
    logger.warn(`Missing environment variables: ${missingVariables.join(', ')}. Related features will return configuration errors.`);
  }

  return application.listen(port, '0.0.0.0', () => {
    logger.log(`CustomApp Studio API listening on port ${port}.`);
  });
}

if (require.main === module) {
  try {
    startServer();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { startServer };
