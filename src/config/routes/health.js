const express = require('express');
const router = express.Router();
const { sequelize } = require('../config/database');
const { getRedisClient } = require('../config/redis');
const logger = require('../config/logger');

// Health check
router.get('/', async (req, res) => {
  try {
    // Check database
    await sequelize.authenticate();
    const dbStatus = 'ok';

    // Check Redis
    const redisClient = getRedisClient();
    await redisClient.ping();
    const redisStatus = 'ok';

    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      services: {
        database: dbStatus,
        redis: redisStatus,
        api: 'ok'
      },
      version: '2.0.0',
      environment: process.env.NODE_ENV
    });
  } catch (error) {
    logger.error('Health check error:', error);
    
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error.message,
      services: {
        database: error.name === 'SequelizeConnectionError' ? 'error' : 'unknown',
        redis: error.name === 'RedisError' ? 'error' : 'unknown',
        api: 'ok'
      }
    });
  }
});

// Readiness probe
router.get('/ready', async (req, res) => {
  try {
    // Check if database is ready
    await sequelize.authenticate();
    
    // Check if Redis is ready
    const redisClient = getRedisClient();
    await redisClient.ping();

    res.status(200).json({ status: 'ready' });
  } catch (error) {
    res.status(503).json({ status: 'not ready', error: error.message });
  }
});

// Liveness probe
router.get('/live', (req, res) => {
  res.status(200).json({ status: 'alive' });
});

module.exports = router;