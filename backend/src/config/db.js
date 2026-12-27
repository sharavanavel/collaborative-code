const mongoose = require('mongoose');
const env = require('./env');

let mongoConnected = false;

async function connectDatabase() {
  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 2500,
    });
    mongoConnected = true;
    console.log(`[db] Connected to MongoDB at ${env.mongoUri}`);
    return true;
  } catch (err) {
    mongoConnected = false;
    console.warn(`[db] MongoDB unavailable (${err.message}).`);
    console.warn('[db] Falling back to persistent local JSON store at backend/data/store.json for localhost dev.');
    return false;
  }
}

function isMongoConnected() {
  return mongoConnected && mongoose.connection.readyState === 1;
}

module.exports = { connectDatabase, isMongoConnected };
