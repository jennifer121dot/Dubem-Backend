const { Worker } = require('bull');
const logger = require('../config/logger');
const { Order, Transaction, sequelize } = require('../models');
const walletService = require('../services/wallet');
const notificationService = require('../services/notification');
const exchangeService = require('../services/exchange');

class CryptoSenderWorker {
  constructor(queue) {
    this.queue = queue;
    this.worker = null;
    this.initialize();
  }

  initialize() {
    this.worker = new Worker(
      'send-crypto',
      async (job) => {
        const { orderId, txRef } = job.data;
        await this.processOrder(orderId, txRef, job);
      },
      {
        concurrency: parseInt(process.env.QUEUE_CONCURRENCY) || 5,
        limiter: {
          max: 10,
          duration: 1000
        }
      }
    );

    this.worker.on('completed', (job) => {
      logger.info(`Job ${job.id} completed for order ${job.data.orderId}`);
    });

    this.worker.on('failed', (job, error) => {
      logger.error(`Job ${job.id} failed for order ${job.data.orderId}:`, error);
      this.handleFailure(job.data.orderId, error);
    });

    this.worker.on('error', (error) => {
      logger.error('Worker error:', error);
    });

    logger.info('Crypto sender worker initialized');
  }

  async processOrder(orderId, txRef, job) {
    const transaction = await sequelize.transaction();

    try {
      // Get order with locking
      const order = await Order.findByPk(orderId, {
        lock: true,
        transaction
      });

      if (!order) {
        throw new Error(`Order ${orderId} not found`);
      }

      // Check if already processed
      if (order.status === 'completed') {
        logger.info(`Order ${txRef} already completed`);
        await transaction.commit();
        return { success: true, alreadyCompleted: true };
      }

      // Check if rate lock expired
      if (new Date() > order.rateLockExpiresAt) {
        logger.warn(`Rate lock expired for order ${txRef}`);
        // Recalculate amount with current rate
        const currentRate = await exchangeService.getPrice(order.coinSymbol);
        if (currentRate) {
          const newAmount = order.fiatAmount / currentRate;
          order.cryptoAmount = newAmount;
          order.lockedPrice = currentRate;
          order.rateLockExpiresAt = new Date(Date.now() + 300000); // 5 more minutes
          logger.info(`Rate recalculated for order ${txRef}: ${newAmount} ${order.coinSymbol}`);
        }
      }

      // Check balance
      const balance = await walletService.getBalance(order.coinSymbol, order.network);
      if (balance < order.cryptoAmount) {
        throw new Error(
          `Insufficient balance: ${balance} ${order.coinSymbol} available, ` +
          `${order.cryptoAmount} ${order.coinSymbol} needed`
        );
      }

      // Send crypto
      const result = await walletService.send(
        order.coinSymbol,
        order.recipientAddress,
        parseFloat(order.cryptoAmount),
        {
          network: order.network,
          memo: order.txRef
        }
      );

      // Create transaction record
      const txRecord = await Transaction.create({
        orderId: order.id,
        txHash: result.txId,
        fromAddress: result.fromAddress,
        toAddress: result.toAddress,
        amount: result.amount,
        coinSymbol: order.coinSymbol,
        network: order.network,
        status: 'pending',
        gasUsed: result.gasUsed || null,
        gasPrice: result.gasPrice || null,
        fee: result.fee || null,
        metadata: result
      }, { transaction });

      // Update order
      order.status = 'completed';
      order.txHash = result.txId;
      order.explorerUrl = result.explorerUrl;
      order.transactionId = txRecord.id;
      order.completedAt = new Date();
      await order.save({ transaction });

      await transaction.commit();

      // Send notifications
      await notificationService.sendOrderSuccess(order);

      logger.info(`✅ Crypto sent for order ${txRef}: ${result.txId}`);

      return {
        success: true,
        txId: result.txId,
        explorerUrl: result.explorerUrl
      };

    } catch (error) {
      await transaction.rollback();

      // Update order with error
      await Order.update(
        {
          retryCount: sequelize.literal('retry_count + 1'),
          lastError: error.message,
          status: 'failed'
        },
        { where: { id: orderId } }
      );

      // Send failure notification
      await notificationService.sendOrderFailure(orderId, error);

      throw error;
    }
  }

  async handleFailure(orderId, error) {
    try {
      // Notify admin
      await notificationService.sendAdminAlert(
        'Crypto Send Failed',
        `Order ${orderId} failed: ${error.message}`
      );

      // Update order
      await Order.update(
        {
          status: 'failed',
          lastError: error.message
        },
        { where: { id: orderId } }
      );
    } catch (notifyError) {
      logger.error('Failed to send failure notification:', notifyError);
    }
  }

  async close() {
    if (this.worker) {
      await this.worker.close();
    }
  }
}

module.exports = CryptoSenderWorker;