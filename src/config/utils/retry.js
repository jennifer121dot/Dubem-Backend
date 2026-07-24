const logger = require('../config/logger');

class RetryHandler {
  constructor(options = {}) {
    this.maxRetries = options.maxRetries || 3;
    this.baseDelay = options.baseDelay || 1000;
    this.maxDelay = options.maxDelay || 30000;
    this.backoffMultiplier = options.backoffMultiplier || 2;
    this.shouldRetry = options.shouldRetry || (() => true);
  }

  async execute(fn, context = {}) {
    let lastError;
    let attempt = 0;

    while (attempt < this.maxRetries) {
      try {
        attempt++;
        logger.debug(`Attempt ${attempt}/${this.maxRetries}`, context);
        
        const result = await fn();
        
        logger.debug(`Attempt ${attempt} succeeded`, context);
        return result;
      } catch (error) {
        lastError = error;
        logger.warn(`Attempt ${attempt} failed:`, {
          error: error.message,
          context
        });

        if (attempt < this.maxRetries && this.shouldRetry(error)) {
          const delay = this.calculateDelay(attempt);
          logger.debug(`Retrying in ${delay}ms`, context);
          await this.sleep(delay);
        } else {
          break;
        }
      }
    }

    throw lastError;
  }

  calculateDelay(attempt) {
    const delay = this.baseDelay * Math.pow(this.backoffMultiplier, attempt - 1);
    return Math.min(delay, this.maxDelay);
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Pre-defined retry policies
  static blockchainPolicy() {
    return new RetryHandler({
      maxRetries: 5,
      baseDelay: 2000,
      maxDelay: 60000,
      backoffMultiplier: 2,
      shouldRetry: (error) => {
        // Retry on network errors, timeouts, and specific blockchain errors
        const retryableErrors = [
          'ECONNRESET',
          'ETIMEDOUT',
          'ECONNREFUSED',
          'Network error',
          'timeout',
          'RPC error',
          'rate limit'
        ];
        return retryableErrors.some(err => 
          error.message?.includes(err) || error.code === err
        );
      }
    });
  }

  static paymentPolicy() {
    return new RetryHandler({
      maxRetries: 3,
      baseDelay: 1000,
      maxDelay: 10000,
      backoffMultiplier: 2,
      shouldRetry: (error) => {
        const retryableErrors = [
          'timeout',
          'network',
          'rate limit',
          'service unavailable'
        ];
        return retryableErrors.some(err => 
          error.message?.toLowerCase().includes(err)
        );
      }
    });
  }

  static databasePolicy() {
    return new RetryHandler({
      maxRetries: 5,
      baseDelay: 500,
      maxDelay: 5000,
      backoffMultiplier: 1.5,
      shouldRetry: (error) => {
        const retryableErrors = [
          'SequelizeConnectionError',
          'SequelizeConnectionAcquireTimeoutError',
          'SequelizeTimeoutError'
        ];
        return retryableErrors.some(err => error.name === err);
      }
    });
  }
}

module.exports = {
  RetryHandler,
  executeWithRetry: (fn, policy = 'blockchain') => {
    let retryHandler;
    switch (policy) {
      case 'payment':
        retryHandler = RetryHandler.paymentPolicy();
        break;
      case 'database':
        retryHandler = RetryHandler.databasePolicy();
        break;
      default:
        retryHandler = RetryHandler.blockchainPolicy();
    }
    return retryHandler.execute(fn);
  }
};