const logger = require('../../config/logger');

class BaseWallet {
  constructor(config) {
    this.config = config;
    this.coinSymbol = config.coinSymbol;
    this.network = config.network;
    this.address = config.address;
    this.privateKey = config.privateKey;
    this.minConfirmations = config.minConfirmations || 1;
  }

  // Abstract methods
  async send(toAddress, amount, options = {}) {
    throw new Error('send() must be implemented by child class');
  }

  async getBalance() {
    throw new Error('getBalance() must be implemented by child class');
  }

  async getDepositAddress(options = {}) {
    throw new Error('getDepositAddress() must be implemented by child class');
  }

  async getTransaction(txHash) {
    throw new Error('getTransaction() must be implemented by child class');
  }

  async getTransactionStatus(txHash) {
    throw new Error('getTransactionStatus() must be implemented by child class');
  }

  validateAddress(address) {
    throw new Error('validateAddress() must be implemented by child class');
  }

  async getEstimatedFee(options = {}) {
    throw new Error('getEstimatedFee() must be implemented by child class');
  }

  // Helper methods
  formatAmount(amount) {
    return parseFloat(amount);
  }

  log(message, data = {}) {
    logger.info(`[${this.coinSymbol}] ${message}`, { 
      coin: this.coinSymbol,
      network: this.network,
      ...data 
    });
  }

  logError(error, context = {}) {
    logger.error(`[${this.coinSymbol}] Error:`, { 
      coin: this.coinSymbol,
      network: this.network,
      error: error.message,
      stack: error.stack,
      ...context 
    });
  }

  async withRetry(fn, maxRetries = 3) {
    let lastError;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        this.logError(error, { attempt, maxRetries });
        if (attempt < maxRetries) {
          const delay = Math.min(1000 * Math.pow(2, attempt), 30000);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    throw lastError;
  }

  // Health check
  async healthCheck() {
    try {
      const balance = await this.getBalance();
      return { 
        healthy: true, 
        coin: this.coinSymbol, 
        address: this.address,
        balance 
      };
    } catch (error) {
      return { 
        healthy: false, 
        coin: this.coinSymbol, 
        error: error.message 
      };
    }
  }
}

module.exports = BaseWallet;