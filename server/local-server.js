require('dotenv').config();

const app = require('./src/app');
const { connectToDatabase } = require('./src/config/database');

const port = Number(process.env.PORT || 4000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT must be an integer between 1 and 65535.');
  process.exit(1);
}

app.listen(port, () => {
  console.log(`CustomStudio App API listening on port ${port}.`);
});

connectToDatabase().catch(() => {
  console.error('MongoDB connection failed. Check MONGODB_URI and Atlas network access.');
});
