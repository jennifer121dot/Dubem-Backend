const { getQueue } = require('../config/queue');
const logger = require('../config/logger');
const CryptoSenderWorker = require('./crypto-sender');
const WalletMonitorWorker = require('./wallet-monitor');

let workers = [];

async function start() {
  try {
    const queue = getQueue();
    
    // Start crypto sender worker
    const cryptoWorker = new CryptoSenderWorker(queue);
    workers.push(cryptoWorker);
    
    // Start wallet monitor
    const monitorWorker = new WalletMonitorWorker();
    await monitorWorker.start();
    workers.push(monitorWorker);
    
    logger.info('All workers started successfully');
    
    return workers;
  } catch (error) {
    logger.error('Failed to start workers:', error);
    throw error;
  }
}

async function stop() {
  try {
    for (const worker of workers) {
      if (worker && typeof worker.close === 'function') {
        await worker.close();
      }
    }
    workers = [];
    logger.info('All workers stopped');
  } catch (error) {
    logger.error('Error stopping workers:', error);
    throw error;
  }
}

module.exports = {
  start,
  stop,
  workers
};