require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const { v4: uuidv4 } = require('uuid');
const { connectDatabase } = require('./config/database');
const { connectRedis } = require('./config/redis');
const { initializeQueue } = require('./config/queue');
const logger = require('./config/logger');
const { errorHandler } = require('./middleware/error-handler');
const { authMiddleware } = require('./middleware/auth');
const { apiLimiter, strictLimiter, webhookLimiter } = require('./middleware/rate-limit');

const app = express();

// ============================================================
// 🔥 SECURITY MIDDLEWARE
// ============================================================

// Helmet for security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https://api.flutterwave.com", "https://api.coingecko.com", "https://api.binance.com"]
    }
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  frameguard: { action: 'deny' },
  referrerPolicy: { policy: 'same-origin' }
}));

// Compression for response bodies
app.use(compression());

// CORS configuration
const corsOrigins = process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000', 'http://localhost:3001'];
app.use(cors({
  origin: corsOrigins,
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Transaction-Ref']
}));

// ============================================================
// 🔥 REQUEST LOGGING
// ============================================================

// Morgan for HTTP logging
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined', {
    stream: {
      write: (message) => logger.info(message.trim())
    }
  }));
}

// Request ID middleware
app.use((req, res, next) => {
  req.id = req.headers['x-request-id'] || uuidv4();
  res.setHeader('X-Request-ID', req.id);
  next();
});

// Request logging middleware
app.use((req, res, next) => {
  logger.debug(`${req.method} ${req.path}`, {
    requestId: req.id,
    ip: req.ip,
    userAgent: req.get('user-agent'),
    query: req.query,
    body: req.method === 'POST' || req.method === 'PUT' ? { ...req.body, password: '***' } : undefined
  });
  next();
});

// ============================================================
// 🔥 BODY PARSING
// ============================================================

// JSON body parser with size limit
app.use(express.json({ 
  limit: '10mb',
  verify: (req, res, buf) => {
    try {
      JSON.parse(buf);
    } catch (e) {
      res.status(400).json({ 
        success: false, 
        error: 'Invalid JSON payload' 
      });
      throw new Error('Invalid JSON');
    }
  }
}));

// URL encoded body parser
app.use(express.urlencoded({ 
  extended: true, 
  limit: '10mb' 
}));

// Raw body parser for webhooks
app.use('/api/webhooks', express.raw({ 
  type: 'application/json',
  limit: '10mb'
}));

// ============================================================
// 🔥 RATE LIMITING
// ============================================================

// Global API rate limit
app.use('/api', apiLimiter);

// Stricter rate limit for sensitive endpoints
app.use('/api/admin', strictLimiter);
app.use('/api/orders', strictLimiter);

// Webhook rate limit
app.use('/api/webhooks', webhookLimiter);

// ============================================================
// 🔥 ROUTES
// ============================================================

// Health check routes (no auth required)
const healthRoutes = require('./routes/health');
app.use('/health', healthRoutes);

// Webhook routes (no auth required)
const webhookRoutes = require('./routes/webhooks');
app.use('/api/webhooks', webhookRoutes);

// Public routes (no auth required)
const publicRoutes = require('./routes/public');
app.use('/api/public', publicRoutes);

// Protected routes (auth required)
app.use(authMiddleware);

// Order routes
const orderRoutes = require('./routes/orders');
app.use('/api/orders', orderRoutes);

// Admin routes
const adminRoutes = require('./routes/admin');
app.use('/api/admin', adminRoutes);

// Wallet routes
const walletRoutes = require('./routes/wallet');
app.use('/api/wallet', walletRoutes);

// ============================================================
// 🔥 API INFO ENDPOINT
// ============================================================

app.get('/api/info', (req, res) => {
  res.json({
    name: 'DubPay API',
    version: require('../package.json').version || '2.0.0',
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    requestId: req.id
  });
});

// ============================================================
// 🔥 404 HANDLER
// ============================================================

app.use((req, res) => {
  logger.warn(`Route not found: ${req.method} ${req.path}`, {
    requestId: req.id,
    ip: req.ip
  });
  
  res.status(404).json({
    success: false,
    error: 'Route not found',
    path: req.path,
    method: req.method,
    requestId: req.id
  });
});

// ============================================================
// 🔥 ERROR HANDLER
// ============================================================

app.use(errorHandler);

// ============================================================
// 🔥 SERVICE INITIALIZATION
// ============================================================

let server = null;
let isShuttingDown = false;

async function initializeServices() {
  try {
    logger.info('🚀 Initializing services...');

    // Connect to database
    await connectDatabase();
    logger.info('✅ Database connected');

    // Connect to Redis
    await connectRedis();
    logger.info('✅ Redis connected');

    // Initialize queue
    await initializeQueue();
    logger.info('✅ Queue initialized');

    // Initialize wallet service
    const walletService = require('./services/wallet');
    logger.info('✅ Wallet service initialized');

    // Initialize exchange service
    const exchangeService = require('./services/exchange');
    await exchangeService.initialize();
    logger.info('✅ Exchange service initialized');

    // Initialize payment service
    const paymentService = require('./services/payment/flutterwave');
    logger.info('✅ Payment service initialized');

    // Start workers
    const workers = require('./workers');
    await workers.start();
    logger.info('✅ Workers started');

    // Start wallet monitor
    const monitor = require('./workers/wallet-monitor');
    const monitorInstance = new monitor();
    await monitorInstance.start();
    logger.info('✅ Wallet monitor started');

    logger.info('🎉 All services initialized successfully');
    return true;
  } catch (error) {
    logger.error('❌ Failed to initialize services:', error);
    throw error;
  }
}

// ============================================================
// 🔥 GRACEFUL SHUTDOWN
// ============================================================

async function gracefulShutdown() {
  if (isShuttingDown) {
    logger.warn('Shutdown already in progress...');
    return;
  }

  isShuttingDown = true;
  logger.info('🛑 Received shutdown signal, gracefully shutting down...');

  const shutdownTimeout = setTimeout(() => {
    logger.error('Shutdown timeout reached, forcing exit');
    process.exit(1);
  }, 30000);

  try {
    // Stop accepting new requests
    if (server) {
      server.close(() => {
        logger.info('HTTP server closed');
      });
    }

    // Stop workers
    const workers = require('./workers');
    await workers.stop();
    logger.info('✅ Workers stopped');

    // Stop wallet monitor
    const monitor = require('./workers/wallet-monitor');
    const monitorInstance = new monitor();
    await monitorInstance.stop();
    logger.info('✅ Wallet monitor stopped');

    // Stop exchange service
    const exchangeService = require('./services/exchange');
    await exchangeService.stop();
    logger.info('✅ Exchange service stopped');

    // Close queue
    const { closeQueue } = require('./config/queue');
    await closeQueue();
    logger.info('✅ Queue closed');

    // Close Redis connection
    const { closeRedis } = require('./config/redis');
    await closeRedis();
    logger.info('✅ Redis connection closed');

    // Close database connection
    const { closeDatabase } = require('./config/database');
    await closeDatabase();
    logger.info('✅ Database connection closed');

    clearTimeout(shutdownTimeout);
    logger.info('✅ Graceful shutdown completed');
    process.exit(0);
  } catch (error) {
    logger.error('❌ Error during graceful shutdown:', error);
    clearTimeout(shutdownTimeout);
    process.exit(1);
  }
}

// ============================================================
// 🔥 PROCESS EVENT HANDLERS
// ============================================================

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('💥 Uncaught Exception:', {
    error: error.message,
    stack: error.stack,
    code: error.code
  });

  // Attempt graceful shutdown
  gracefulShutdown();
});

// Handle unhandled rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('💥 Unhandled Rejection:', {
    reason: reason?.message || reason,
    stack: reason?.stack
  });

  // Attempt graceful shutdown
  gracefulShutdown();
});

// Handle termination signals
process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
process.on('SIGQUIT', gracefulShutdown);

// ============================================================
// 🔥 START SERVER
// ============================================================

const PORT = parseInt(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

async function startServer() {
  try {
    // Initialize services first
    await initializeServices();

    // Start HTTP server
    server = app.listen(PORT, HOST, () => {
      console.log('\n╔════════════════════════════════════════════════════════╗');
      console.log('║   🚀 DubPay Backend v2.0                              ║');
      console.log('║   Production-grade Crypto Payment System              ║');
      console.log('╚════════════════════════════════════════════════════════╝\n');
      
      console.log(`📡 Server running on ${HOST}:${PORT}`);
      console.log(`📍 Health check: http://localhost:${PORT}/health`);
      console.log(`📍 API: http://localhost:${PORT}/api`);
      console.log(`📍 API Info: http://localhost:${PORT}/api/info`);
      console.log(`🌍 Environment: ${process.env.NODE_ENV}`);
      console.log(`🆔 Process ID: ${process.pid}`);
      console.log(`💾 Memory: ${Math.round(process.memoryUsage().rss / 1024 / 1024)}MB`);
      console.log(`📅 Started: ${new Date().toISOString()}\n`);
      
      logger.info(`Server started on port ${PORT}`, {
        host: HOST,
        port: PORT,
        environment: process.env.NODE_ENV,
        pid: process.pid
      });
    });

    // Server error handling
    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        logger.error(`Port ${PORT} is already in use`);
        process.exit(1);
      } else {
        logger.error('Server error:', error);
        throw error;
      }
    });

  } catch (error) {
    logger.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// ============================================================
// 🔥 START APPLICATION
// ============================================================

// Validate environment variables before starting
function validateEnvironment() {
  const required = [
    'FLUTTERWAVE_SECRET_KEY',
    'FLUTTERWAVE_PUBLIC_KEY',
    'FLUTTERWAVE_WEBHOOK_SECRET',
    'ENCRYPTION_KEY',
    'JWT_SECRET',
    'DB_HOST',
    'DB_USER',
    'DB_PASSWORD',
    'DB_NAME',
    'REDIS_HOST'
  ];

  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    console.error('❌ Missing required environment variables:');
    missing.forEach(key => console.error(`   - ${key}`));
    process.exit(1);
  }

  // Validate encryption key length
  if (process.env.ENCRYPTION_KEY && process.env.ENCRYPTION_KEY.length !== 32) {
    console.error('❌ ENCRYPTION_KEY must be exactly 32 characters');
    process.exit(1);
  }

  logger.info('✅ Environment validation passed');
}

// Run validation
validateEnvironment();

// Start the application
if (require.main === module) {
  startServer().catch((error) => {
    console.error('Failed to start application:', error);
    process.exit(1);
  });
}

// ============================================================
// 🔥 EXPORT FOR TESTING
// ============================================================

module.exports = {
  app,
  server,
  startServer,
  gracefulShutdown,
  initializeServices
};