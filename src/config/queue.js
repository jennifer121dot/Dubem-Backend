const { Queue, Worker, QueueScheduler } = require('bull');
const { getRedisClient } = require('./redis');
const logger = require('./logger');

let queue = null;
let queueScheduler = null;

async function initializeQueue() {
  try {
    const redisClient = getRedisClient();
    const redisConfig = {
      redis: {
        host: process.env.REDIS_HOST,
        port: parseInt(process.env.REDIS_PORT),
        password: process.env.REDIS_PASSWORD || undefined,
        db: parseInt(process.env.REDIS_DB) || 0
      },
      prefix: process.env.QUEUE_PREFIX || 'dubpay'
    };

    queue = new Queue('dubpay', redisConfig);
    
    // Clean up old jobs
    await queue.clean(1000, 'completed');
    await queue.clean(1000, 'failed');
    
    // Set up queue scheduler
    queueScheduler = new QueueScheduler('dubpay', redisConfig);
    
    // Events
    queue.on('error', (error) => {
      logger.error('Queue error:', error);
    });

    queue.on('waiting', (jobId) => {
      logger.debug(`Job ${jobId} is waiting`);
    });

    queue.on('active', (job) => {
      logger.debug(`Job ${job.id} is active`);
    });

    queue.on('completed', (job, result) => {
      logger.info(`Job ${job.id} completed successfully`);
    });

    queue.on('failed', (job, error) => {
      logger.error(`Job ${job.id} failed:`, error);
    });

    queue.on('stalled', (job) => {
      logger.warn(`Job ${job.id} stalled`);
    });

    logger.info('Queue initialized successfully');
    
    return queue;
  } catch (error) {
    logger.error('Failed to initialize queue:', error);
    throw error;
  }
}

async function closeQueue() {
  try {
    if (queueScheduler) {
      await queueScheduler.close();
    }
    if (queue) {
      await queue.close();
    }
    logger.info('Queue closed successfully');
  } catch (error) {
    logger.error('Error closing queue:', error);
    throw error;
  }
}

function getQueue() {
  if (!queue) {
    throw new Error('Queue not initialized');
  }
  return queue;
}

module.exports = {
  initializeQueue,
  closeQueue,
  getQueue
};