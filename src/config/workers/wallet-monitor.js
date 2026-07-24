const cron = require('node-cron');
const { Op } = require('sequelize');
const logger = require('../config/logger');
const { Order, WalletBalance, ExchangeRate } = require('../models');
const walletService = require('../services/wallet');
const notificationService = require('../services/notification');
const exchangeService = require('../services/exchange');
const { getQueue } = require('../config/queue');
const { BLOCKCHAIN, ORDER, QUEUE, MONITORING } = require('../utils/constants');

class WalletMonitorWorker {
  constructor() {
    this.isRunning = false;
    this.cronJobs = [];
    this.alertCooldowns = new Map();
    this.COOLDOWN_PERIOD = 5 * 60 * 1000; // 5 minutes
  }

  async start() {
    if (this.isRunning) {
      logger.warn('Wallet monitor is already running');
      return;
    }

    try {
      logger.info('Starting wallet monitor...');

      // Schedule balance checks
      this.cronJobs.push(
        cron.schedule('*/1 * * * *', async () => {
          await this.checkWalletBalances();
        })
      );

      // Schedule liquidity checks
      this.cronJobs.push(
        cron.schedule('*/5 * * * *', async () => {
          await this.checkLiquidity();
        })
      );

      // Schedule transaction confirmation checks
      this.cronJobs.push(
        cron.schedule('*/2 * * * *', async () => {
          await this.checkTransactionConfirmations();
        })
      );

      // Schedule order expiration check
      this.cronJobs.push(
        cron.schedule('*/5 * * * *', async () => {
          await this.checkExpiredOrders();
        })
      );

      // Schedule price monitoring
      this.cronJobs.push(
        cron.schedule('*/1 * * * *', async () => {
          await this.monitorPriceChanges();
        })
      );

      // Schedule health checks
      this.cronJobs.push(
        cron.schedule('*/10 * * * *', async () => {
          await this.checkSystemHealth();
        })
      );

      this.isRunning = true;
      logger.info('Wallet monitor started successfully');

      // Run initial checks
      await this.checkWalletBalances();
      await this.checkLiquidity();
      await this.checkExpiredOrders();

    } catch (error) {
      logger.error('Failed to start wallet monitor:', error);
      throw error;
    }
  }

  async checkWalletBalances() {
    try {
      logger.debug('Checking wallet balances...');

      const supportedCoins = Object.keys(BLOCKCHAIN);
      const balances = {};

      for (const coin of supportedCoins) {
        try {
          const balance = await walletService.getBalance(coin);
          balances[coin] = balance;

          // Update database
          const [walletBalance, created] = await WalletBalance.findOrCreate({
            where: { coinSymbol: coin },
            defaults: {
              coinSymbol: coin,
              address: await walletService.getDepositAddress(coin).then(res => res.address),
              balance: balance,
              availableBalance: balance,
              lastCheckedAt: new Date()
            }
          });

          if (!created) {
            await walletBalance.update({
              balance: balance,
              availableBalance: balance,
              lastCheckedAt: new Date()
            });
          }

          // Check for low balance alerts
          const threshold = parseFloat(process.env.MIN_BALANCE_ALERT) || 0.1;
          if (balance < threshold) {
            await this.alertLowBalance(coin, balance, threshold);
          }

          // Check if balance is sufficient for pending orders
          await this.checkBalanceForPendingOrders(coin, balance);

        } catch (error) {
          logger.error(`Failed to check balance for ${coin}:`, error);
          balances[coin] = 'Error';
        }
      }

      // Log total balance
      const totalBalance = Object.values(balances)
        .filter(val => typeof val === 'number')
        .reduce((sum, val) => sum + val, 0);

      logger.info(`Wallet balances checked: ${totalBalance.toFixed(8)} total units`);

      return balances;

    } catch (error) {
      logger.error('Error checking wallet balances:', error);
      throw error;
    }
  }

  async checkLiquidity() {
    try {
      logger.debug('Checking liquidity...');

      const supportedCoins = Object.keys(BLOCKCHAIN);
      const liquidityStatus = {};

      for (const coin of supportedCoins) {
        try {
          // Get current balance
          const balance = await walletService.getBalance(coin);
          
          // Get pending orders for this coin
          const pendingOrders = await Order.findAll({
            where: {
              coinSymbol: coin,
              status: {
                [Op.in]: [ORDER.STATUS.PENDING, ORDER.STATUS.PAYMENT_RECEIVED]
              }
            }
          });

          const totalPendingAmount = pendingOrders.reduce(
            (sum, order) => sum + parseFloat(order.cryptoAmount),
            0
          );

          // Calculate liquidity ratio
          const liquidityRatio = balance / (totalPendingAmount || 1);
          const isLowLiquidity = liquidityRatio < 1.2; // 20% buffer

          liquidityStatus[coin] = {
            balance,
            pendingAmount: totalPendingAmount,
            liquidityRatio,
            isLowLiquidity,
            pendingOrders: pendingOrders.length
          };

          // Alert if liquidity is low
          if (isLowLiquidity) {
            await this.alertLowLiquidity(coin, balance, totalPendingAmount);
          }

          // Update exchange rates with liquidity info
          const rate = await exchangeService.getPrice(coin);
          if (rate) {
            await ExchangeRate.update(
              { 
                metadata: {
                  ...(await ExchangeRate.findOne({ 
                    where: { coinSymbol: coin } 
                  }))?.metadata || {},
                  liquidity: {
                    balance,
                    pendingAmount: totalPendingAmount,
                    liquidityRatio,
                    timestamp: new Date().toISOString()
                  }
                }
              },
              { where: { coinSymbol: coin } }
            );
          }

        } catch (error) {
          logger.error(`Failed to check liquidity for ${coin}:`, error);
          liquidityStatus[coin] = { error: error.message };
        }
      }

      return liquidityStatus;

    } catch (error) {
      logger.error('Error checking liquidity:', error);
      throw error;
    }
  }

  async checkTransactionConfirmations() {
    try {
      logger.debug('Checking transaction confirmations...');

      // Find pending transactions older than 5 minutes
      const pendingTxs = await Transaction.findAll({
        where: {
          status: 'pending',
          createdAt: {
            [Op.lt]: new Date(Date.now() - 5 * 60 * 1000)
          }
        },
        include: [{
          model: Order,
          required: true
        }],
        limit: 100
      });

      logger.info(`Checking ${pendingTxs.length} pending transactions`);

      for (const tx of pendingTxs) {
        try {
          const order = tx.Order;
          if (!order) continue;

          // Check transaction status
          const status = await walletService.getTransactionStatus(
            order.coinSymbol,
            tx.txHash
          );

          // Update transaction
          await tx.update({
            confirmations: status.confirmations || 0,
            status: status.confirmed ? 'confirmed' : 'pending'
          });

          if (status.confirmed) {
            // Transaction confirmed - update order
            await order.update({
              status: ORDER.STATUS.COMPLETED,
              completedAt: new Date()
            });

            // Send notification
            await notificationService.sendOrderSuccess(order);

            logger.info(`Transaction ${tx.txHash} confirmed for order ${order.txRef}`);
          }

        } catch (error) {
          logger.error(`Error checking transaction ${tx.id}:`, error);
        }
      }

      return { checked: pendingTxs.length };

    } catch (error) {
      logger.error('Error checking transaction confirmations:', error);
      throw error;
    }
  }

  async checkExpiredOrders() {
    try {
      logger.debug('Checking expired orders...');

      // Find expired orders
      const expiredOrders = await Order.findAll({
        where: {
          status: ORDER.STATUS.PENDING,
          rateLockExpiresAt: {
            [Op.lt]: new Date()
          }
        }
      });

      if (expiredOrders.length > 0) {
        logger.info(`Found ${expiredOrders.length} expired orders`);

        for (const order of expiredOrders) {
          try {
            // Update order status
            await order.update({
              status: ORDER.STATUS.EXPIRED,
              lastError: 'Rate lock expired'
            });

            // Send notification
            await notificationService.sendOrderFailure(order.id, new Error('Rate lock expired'));

            logger.info(`Order ${order.txRef} marked as expired`);
          } catch (error) {
            logger.error(`Error expiring order ${order.id}:`, error);
          }
        }
      }

      return { expired: expiredOrders.length };

    } catch (error) {
      logger.error('Error checking expired orders:', error);
      throw error;
    }
  }

  async monitorPriceChanges() {
    try {
      logger.debug('Monitoring price changes...');

      const supportedCoins = Object.keys(BLOCKCHAIN);
      const priceChanges = [];

      for (const coin of supportedCoins) {
        try {
          // Get current price
          const currentPrice = await exchangeService.getPrice(coin);
          if (!currentPrice) continue;

          // Get historical price (1 hour ago)
          const historicalPrice = await ExchangeRate.findOne({
            where: {
              coinSymbol: coin,
              timestamp: {
                [Op.lte]: new Date(Date.now() - 60 * 60 * 1000)
              }
            },
            order: [['timestamp', 'DESC']]
          });

          if (historicalPrice) {
            const oldPrice = parseFloat(historicalPrice.price);
            const changePercent = ((currentPrice - oldPrice) / oldPrice) * 100;

            // Alert if price changed significantly
            if (Math.abs(changePercent) > 5) {
              await notificationService.sendAdminAlert(
                `Price Alert: ${coin}`,
                `${coin} price changed by ${changePercent.toFixed(2)}% in the last hour\n` +
                `Old: $${oldPrice.toFixed(2)}\n` +
                `New: $${currentPrice.toFixed(2)}`,
                Math.abs(changePercent) > 10 ? 'critical' : 'warning'
              );
            }

            priceChanges.push({
              coin,
              changePercent,
              oldPrice,
              currentPrice
            });
          }

          // Store current price
          await ExchangeRate.create({
            coinSymbol: coin,
            price: currentPrice,
            fiatCurrency: 'USD',
            timestamp: new Date()
          });

        } catch (error) {
          logger.error(`Error monitoring price for ${coin}:`, error);
        }
      }

      return priceChanges;

    } catch (error) {
      logger.error('Error monitoring price changes:', error);
      throw error;
    }
  }

  async checkSystemHealth() {
    try {
      logger.debug('Checking system health...');

      const health = {
        timestamp: new Date().toISOString(),
        services: {},
        metrics: {}
      };

      // Check database
      try {
        const dbCheck = await WalletBalance.findOne({ limit: 1 });
        health.services.database = 'healthy';
      } catch (error) {
        health.services.database = 'unhealthy';
        health.services.databaseError = error.message;
        await this.alertSystemHealth('Database', error);
      }

      // Check Redis
      try {
        const { getRedisClient } = require('../config/redis');
        const redis = getRedisClient();
        await redis.ping();
        health.services.redis = 'healthy';
      } catch (error) {
        health.services.redis = 'unhealthy';
        health.services.redisError = error.message;
        await this.alertSystemHealth('Redis', error);
      }

      // Check wallet services
      const supportedCoins = Object.keys(BLOCKCHAIN);
      health.services.wallets = {};
      
      for (const coin of supportedCoins.slice(0, 3)) { // Check first 3 coins to avoid rate limits
        try {
          const walletHealth = await walletService.getBalance(coin);
          health.services.wallets[coin] = 'healthy';
        } catch (error) {
          health.services.wallets[coin] = 'unhealthy';
          await this.alertSystemHealth(`Wallet ${coin}`, error);
        }
      }

      // Check queue
      try {
        const { getQueue } = require('../config/queue');
        const queue = getQueue();
        const stats = await queue.getJobCounts();
        health.services.queue = 'healthy';
        health.metrics.queue = stats;
      } catch (error) {
        health.services.queue = 'unhealthy';
        health.services.queueError = error.message;
        await this.alertSystemHealth('Queue', error);
      }

      // Check pending jobs
      try {
        const { getQueue } = require('../config/queue');
        const queue = getQueue();
        const failed = await queue.getJobs(['failed']);
        const active = await queue.getJobs(['active']);
        const waiting = await queue.getJobs(['waiting']);

        health.metrics.jobs = {
          waiting: waiting.length,
          active: active.length,
          failed: failed.length
        };

        // Alert if too many failed jobs
        if (failed.length > 10) {
          await notificationService.sendAdminAlert(
            'High Failure Rate',
            `${failed.length} failed jobs in queue. Please investigate.`,
            'critical'
          );
        }
      } catch (error) {
        logger.error('Error checking queue status:', error);
      }

      // Log health status
      if (Object.values(health.services).some(s => s === 'unhealthy')) {
        logger.warn('System health check detected issues:', health);
      } else {
        logger.debug('System health check passed');
      }

      return health;

    } catch (error) {
      logger.error('Error checking system health:', error);
      throw error;
    }
  }

  async alertLowBalance(coin, balance, threshold) {
    const key = `${coin}_low_balance`;
    const lastAlert = this.alertCooldowns.get(key);

    if (lastAlert && Date.now() - lastAlert < this.COOLDOWN_PERIOD) {
      return; // Cooldown active
    }

    await notificationService.sendLowBalanceAlert(coin, balance, threshold);
    this.alertCooldowns.set(key, Date.now());

    // Log alert
    logger.warn(`Low balance alert: ${coin} balance ${balance} is below threshold ${threshold}`);
  }

  async alertLowLiquidity(coin, balance, pendingAmount) {
    const key = `${coin}_low_liquidity`;
    const lastAlert = this.alertCooldowns.get(key);

    if (lastAlert && Date.now() - lastAlert < this.COOLDOWN_PERIOD) {
      return; // Cooldown active
    }

    const message = `⚠️ Low liquidity for ${coin}\nBalance: ${balance}\nPending amount: ${pendingAmount}\nRatio: ${(balance / pendingAmount * 100).toFixed(1)}%`;
    
    await notificationService.sendAdminAlert(
      'Low Liquidity Alert',
      message,
      'critical'
    );

    this.alertCooldowns.set(key, Date.now());

    // Log alert
    logger.warn(`Low liquidity alert: ${coin} balance ${balance} with pending ${pendingAmount}`);
  }

  async alertSystemHealth(service, error) {
    const key = `system_health_${service}`;
    const lastAlert = this.alertCooldowns.get(key);

    if (lastAlert && Date.now() - lastAlert < this.COOLDOWN_PERIOD) {
      return; // Cooldown active
    }

    await notificationService.sendAdminAlert(
      `⚠️ System Health Alert: ${service}`,
      `Service ${service} is reporting issues:\n${error.message}`,
      'critical'
    );

    this.alertCooldowns.set(key, Date.now());
  }

  async checkBalanceForPendingOrders(coin, balance) {
    try {
      // Get pending orders for this coin
      const pendingOrders = await Order.findAll({
        where: {
          coinSymbol: coin,
          status: ORDER.STATUS.PAYMENT_RECEIVED
        }
      });

      if (pendingOrders.length === 0) return;

      const totalPending = pendingOrders.reduce(
        (sum, order) => sum + parseFloat(order.cryptoAmount),
        0
      );

      if (balance < totalPending) {
        const key = `${coin}_insufficient_balance_pending`;
        const lastAlert = this.alertCooldowns.get(key);

        if (!lastAlert || Date.now() - lastAlert > this.COOLDOWN_PERIOD) {
          await notificationService.sendAdminAlert(
            `⚠️ Insufficient Balance for Pending Orders`,
            `${coin} balance (${balance}) is less than pending orders (${totalPending})\n` +
            `Orders: ${pendingOrders.length}`,
            'critical'
          );
          this.alertCooldowns.set(key, Date.now());
        }
      }
    } catch (error) {
      logger.error(`Error checking balance for pending orders for ${coin}:`, error);
    }
  }

  async stop() {
    try {
      logger.info('Stopping wallet monitor...');
      
      for (const job of this.cronJobs) {
        job.stop();
      }
      
      this.cronJobs = [];
      this.isRunning = false;
      
      logger.info('Wallet monitor stopped');
    } catch (error) {
      logger.error('Error stopping wallet monitor:', error);
      throw error;
    }
  }

  // Manual trigger methods
  async triggerBalanceCheck() {
    return await this.checkWalletBalances();
  }

  async triggerLiquidityCheck() {
    return await this.checkLiquidity();
  }

  async triggerHealthCheck() {
    return await this.checkSystemHealth();
  }
}

module.exports = WalletMonitorWorker;