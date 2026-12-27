const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

let iceServers = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

if (process.env.ICE_SERVERS) {
  try {
    const parsed = JSON.parse(process.env.ICE_SERVERS);
    if (Array.isArray(parsed) && parsed.length > 0) {
      iceServers = parsed;
    }
  } catch (err) {
    console.warn('[config] Invalid ICE_SERVERS JSON, using default STUN servers.');
  }
}

module.exports = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/collaborative_code',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-change-in-production-secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  executionMode: (process.env.EXECUTION_MODE || 'auto').toLowerCase(),
  judge0ApiUrl: (process.env.JUDGE0_API_URL || '').trim().replace(/\/+$/, ''),
  judge0ApiKey: (process.env.JUDGE0_API_KEY || '').trim(),
  judge0ApiHost: (process.env.JUDGE0_API_HOST || 'judge0-ce.p.rapidapi.com').trim(),
  executionTimeoutMs: Number(process.env.EXECUTION_TIMEOUT_MS) || 5000,
  openaiApiKey: (process.env.OPENAI_API_KEY || '').trim(),
  openaiBaseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
  openaiModel: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
  aiRateLimitMax: Number(process.env.AI_RATE_LIMIT_MAX) || 30,
  aiRateLimitWindowMs: Number(process.env.AI_RATE_LIMIT_WINDOW_MS) || 60000,
  iceServers,
};
