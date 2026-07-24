const redis = require('redis');
const logger = require('./logger');

let client = null;
let subscriber = null;

async function connectRedis() {
  try {
    const redisConfig = {
      url: `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`,
      password: process.env.REDIS_PASSWORD || undefined,
      database: parseInt(process.env.REDIS_DB) || 0,
      retry_strategy: (options) => {
        if (options.error && options.error.code === 'ECONNREFUSED') {
          logger.error('Redis connection refused. Retrying...');
          return 3000;
        }
        if (options.total_retry_time > 1000 * 60 * 60) {
          logger.error('Redis retry time exhausted');
          return new Error('Retry time exhausted');
        }
        return Math.min(options.attempt * 1000, 10000);
      }
    };

    client = redis.createClient(redisConfig);
    subscriber = redis.createClient(redisConfig);

    await client.connect();
    await subscriber.connect();

    client.on('error', (error) => {
      logger.error('Redis client error:', error);
    });

    subscriber.on('error', (error) => {
      logger.error('Redis subscriber error:', error);
    });

    client.on('connect', () => {
      logger.info('Redis client connected');
    });

    subscriber.on('connect', () => {
      logger.info('Redis subscriber connected');
    });

    logger.info('Redis connections established successfully');
    
    return { client, subscriber };
  } catch (error) {
    logger.error('Failed to connect to Redis:', error);
    throw error;
  }
}

async function closeRedis() {
  try {
    if (client) await client.quit();
    if (subscriber) await subscriber.quit();
    logger.info('Redis connections closed');
  } catch (error) {
    logger.error('Error closing Redis connections:', error);
    throw error;
  }
}

function getRedisClient() {
  if (!client) {
    throw new Error('Redis client not initialized');
  }
  return client;
}

function getRedisSubscriber() {
  if (!subscriber) {
    throw new Error('Redis subscriber not initialized');
  }
  return subscriber;
}

module.exports = {
  connectRedis,
  closeRedis,
  getRedisClient,
  getRedisSubscriber
};