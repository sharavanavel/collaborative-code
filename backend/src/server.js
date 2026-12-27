const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { Server } = require('socket.io');

const env = require('./config/env');
const { connectDatabase } = require('./config/db');
const store = require('./services/store');
const { getExecutionProvider } = require('./services/executionService');
const { getAiProvider } = require('./services/aiService');
const { initSockets } = require('./sockets/socketHandler');

const authRoutes = require('./routes/auth');
const roomRoutes = require('./routes/rooms');
const executionRoutes = require('./routes/execution');
const aiRoutes = require('./routes/ai');
const versionRoutes = require('./routes/versions');
const chatRoutes = require('./routes/chat');

const app = express();
const server = http.createServer(app);

const allowedOrigins = [
  env.clientUrl,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://localhost:5000',
  'http://127.0.0.1:5000',
].filter(Boolean);

function isOriginAllowed(origin) {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  // Allow HTTPS preview/tunnel domains (Render, Railway, Vercel, Cloudflare Tunnel, ngrok)
  if (
    /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(onrender\.com|up\.railway\.app|vercel\.app|netlify\.app|trycloudflare\.com|ngrok-free\.app|ngrok\.io)$/i.test(
      origin
    )
  ) {
    return true;
  }
  return false;
}

const io = new Server(server, {
  cors: {
    origin: (origin, cb) => cb(null, isOriginAllowed(origin)),
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
  maxHttpBufferSize: 5e6,
});

app.set('io', io);
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: (origin, cb) => cb(null, isOriginAllowed(origin)),
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'CollaborativeCode API',
    database: store.backendMode(),
    executionProvider: getExecutionProvider(),
    aiProvider: getAiProvider(),
    timestamp: new Date().toISOString(),
  });
});

// REST API routes
app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/rooms/:roomId/versions', versionRoutes);
app.use('/api/rooms/:roomId/messages', chatRoutes);
app.use('/api/execute', executionRoutes);
app.use('/api/ai', aiRoutes);

// Serve built React frontend from the same single URL when frontend/dist exists
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// 404 handler for unknown API routes
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('[server] Error:', err.message);
  const status = err.status || 500;
  res.status(status).json({
    error: env.nodeEnv === 'production' && status === 500 ? 'Internal server error' : err.message,
  });
});

initSockets(io);

async function start() {
  await connectDatabase();
  server.listen(env.port, '0.0.0.0', () => {
    console.log('======================================================');
    console.log('  CollaborativeCode Server Running');
    console.log(`  URL:       http://localhost:${env.port}`);
    console.log(`  Frontend:  ${fs.existsSync(path.join(frontendDist, 'index.html')) ? 'serving frontend/dist' : 'separate dev server'}`);
    console.log(`  Database:  ${store.backendMode()}`);
    console.log(`  Execution: ${getExecutionProvider()}`);
    console.log(`  AI Engine: ${getAiProvider()}`);
    console.log('======================================================');
  });
}

start();
