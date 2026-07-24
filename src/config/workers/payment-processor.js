const { Worker } = require('bull');
const { Op } = require('sequelize');
const logger = require('../config/logger');
const { Order, Payment, Transaction, WebhookLog } = require('../models');
const flutterwaveService = require('../services/payment/flutterwave');
const notificationService = require('../services/notification');
const { getQueue } = require('../config/queue');
const { RetryHandler } = require('../utils/retry');
const { ORDER, QUEUE } = require('../utils/constants');

class PaymentProcessorWorker {
  constructor(queue) {
    this.queue = queue;
    this.worker = null;
    this.retryHandler = new RetryHandler({
      maxRetries: 3,
      baseDelay: 1000,
      maxDelay: 10000,
      backoffMultiplier: 2
    });
    this.initialize();
  }

  initialize() {
    this.worker = new Worker(
      QUEUE.NAMES.PROCESS_PAYMENT,
      async (job) => {
        const { orderId, txRef, paymentId } = job.data;
        await this.processPayment(orderId, txRef, paymentId, job);
      },
      {
        concurrency: parseInt(process.env.QUEUE_CONCURRENCY) || 5,
        limiter: {
          max: 10,
          duration: 1000
        },
        settings: {
          stalledInterval: 30000,
          maxStalledCount: 3
        }
      }
    );

    this.worker.on('completed', (job) => {
      logger.info(`Payment processing job ${job.id} completed for order ${job.data.orderId}`);
    });

    this.worker.on('failed', (job, error) => {
      logger.error(`Payment processing job ${job.id} failed for order ${job.data.orderId}:`, error);
      this.handleFailure(job.data.orderId, error);
    });

    this.worker.on('error', (error) => {
      logger.error('Payment processor worker error:', error);
    });

    this.worker.on('stalled', (job) => {
      logger.warn(`Payment processing job ${job.id} stalled for order ${job.data.orderId}`);
      this.handleStalled(job);
    });

    logger.info('Payment processor worker initialized');
  }

  async processPayment(orderId, txRef, paymentId, job) {
    try {
      logger.info(`Processing payment for order ${orderId} (${txRef})`);

      // Get order with locking
      const order = await Order.findByPk(orderId, {
        lock: true,
        transaction: job.transaction
      });

      if (!order) {
        throw new Error(`Order ${orderId} not found`);
      }

      // Check if already processed
      if (order.status === ORDER.STATUS.COMPLETED) {
        logger.info(`Order ${txRef} already completed`);
        return { success: true, alreadyCompleted: true };
      }

      if (order.status === ORDER.STATUS.PAYMENT_RECEIVED) {
        logger.info(`Order ${txRef} already has payment received`);
        // Queue crypto sending
        const queue = getQueue();
        await queue.add(QUEUE.NAMES.SEND_CRYPTO, {
          orderId: order.id,
          txRef: order.txRef
        }, {
          attempts: parseInt(process.env.MAX_RETRY_ATTEMPTS) || 3,
          backoff: {
            type: 'exponential',
            delay: parseInt(process.env.RETRY_DELAYS?.split(',')[0]) || 5000
          }
        });
        return { success: true, alreadyProcessed: true };
      }

      // Verify payment with Flutterwave
      const verification = await this.retryHandler.execute(
        async () => {
          return await flutterwaveService.verifyPayment(txRef);
        },
        { context: 'payment_verification', txRef }
      );

      // Check verification status
      if (verification.status !== 'success') {
        throw new Error(`Payment verification failed: ${verification.message}`);
      }

      const paymentData = verification.data;

      // Check if payment is successful
      if (paymentData.status === 'successful') {
        // Update order status
        await order.update({
          status: ORDER.STATUS.PAYMENT_RECEIVED
        });

        // Create or update payment record
        const [payment, created] = await Payment.findOrCreate({
          where: { orderId: order.id },
          defaults: {
            txRef: order.txRef,
            flutterwaveTxRef: paymentData.flw_ref || paymentData.id,
            amount: paymentData.amount,
            currency: paymentData.currency,
            status: 'completed',
            paymentData: paymentData,
            completedAt: new Date()
          }
        });

        if (!created) {
          await payment.update({
            flutterwaveTxRef: paymentData.flw_ref || paymentData.id,
            status: 'completed',
            paymentData: paymentData,
            completedAt: new Date()
          });
        }

        // Update webhook logs
        await WebhookLog.update(
          { 
            processed: true, 
            processedAt: new Date(),
            status: 'processed'
          },
          { 
            where: { 
              'data.tx_ref': txRef,
              processed: false
            } 
          }
        );

        // Send notification
        await notificationService.sendOrderSuccess(order);

        // Queue crypto sending
        const queue = getQueue();
        await queue.add(QUEUE.NAMES.SEND_CRYPTO, {
          orderId: order.id,
          txRef: order.txRef
        }, {
          attempts: parseInt(process.env.MAX_RETRY_ATTEMPTS) || 3,
          backoff: {
            type: 'exponential',
            delay: parseInt(process.env.RETRY_DELAYS?.split(',')[0]) || 5000
          },
          priority: QUEUE.PRIORITIES.HIGH
        });

        logger.info(`Payment processed successfully for order ${txRef}`);

        return {
          success: true,
          orderId: order.id,
          txRef: order.txRef,
          queued: true
        };

      } else if (paymentData.status === 'pending') {
        // Payment is still pending - requeue for later
        logger.info(`Payment for order ${txRef} is still pending, will retry later`);
        
        // Check if we should retry
        const retryCount = job.attemptsMade || 0;
        if (retryCount < 5) {
          // Requeue with delay
          const queue = getQueue();
          await queue.add(QUEUE.NAMES.PROCESS_PAYMENT, {
            orderId: order.id,
            txRef: order.txRef,
            paymentId: paymentId
          }, {
            delay: 30000, // 30 seconds
            attempts: 5,
            backoff: {
              type: 'exponential',
              delay: 30000
            }
          });
          
          return {
            success: false,
            status: 'pending',
            message: 'Payment is still pending, will retry later'
          };
        } else {
          // Max retries reached - mark as failed
          await order.update({
            status: ORDER.STATUS.FAILED,
            lastError: 'Payment verification timeout'
          });
          
          throw new Error('Payment verification timeout - max retries reached');
        }

      } else {
        // Payment failed
        await order.update({
          status: ORDER.STATUS.FAILED,
          lastError: `Payment failed: ${paymentData.status}`
        });

        throw new Error(`Payment failed with status: ${paymentData.status}`);
      }

    } catch (error) {
      logger.error(`Payment processing error for order ${orderId}:`, error);
      
      // Update order with error
      await Order.update(
        {
          retryCount: job.attemptsMade || 0,
          lastError: error.message,
          status: ORDER.STATUS.FAILED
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
      logger.error(`Handling payment failure for order ${orderId}:`, error);
      
      // Update order
      await Order.update(
        {
          status: ORDER.STATUS.FAILED,
          lastError: error.message
        },
        { where: { id: orderId } }
      );

      // Send admin alert
      await notificationService.sendAdminAlert(
        'Payment Processing Failed',
        `Order ${orderId} failed: ${error.message}`,
        'critical'
      );

      // Log to database
      await WebhookLog.create({
        event: 'payment_processing_failed',
        data: { orderId, error: error.message },
        status: 'failed',
        error: error.message
      });

    } catch (notifyError) {
      logger.error('Failed to send failure notification:', notifyError);
    }
  }

  async handleStalled(job) {
    try {
      logger.warn(`Handling stalled job ${job.id} for order ${job.data.orderId}`);
      
      // Check if order was actually processed
      const order = await Order.findByPk(job.data.orderId);
      if (order && order.status === ORDER.STATUS.PAYMENT_RECEIVED) {
        // Order was processed, job can be removed
        await job.remove();
        logger.info(`Stalled job ${job.id} removed - order already processed`);
        return;
      }

      // Requeue the job
      const queue = getQueue();
      await queue.add(QUEUE.NAMES.PROCESS_PAYMENT, job.data, {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5000
        }
      });

      logger.info(`Stalled job ${job.id} requeued`);
    } catch (error) {
      logger.error(`Error handling stalled job ${job.id}:`, error);
    }
  }

  // Process pending payments (scheduled job)
  async processPendingPayments() {
    try {
      logger.info('Processing pending payments...');

      // Find orders that are pending but have payments
      const pendingOrders = await Order.findAll({
        where: {
          status: ORDER.STATUS.PENDING,
          createdAt: {
            [Op.lt]: new Date(Date.now() - 5 * 60 * 1000) // Older than 5 minutes
          }
        },
        include: [{
          model: Payment,
          required: false,
          where: {
            status: 'pending'
          }
        }],
        limit: 50
      });

      logger.info(`Found ${pendingOrders.length} pending orders to process`);

      for (const order of pendingOrders) {
        try {
          // Check if payment exists
          const payment = await Payment.findOne({
            where: { orderId: order.id }
          });

          if (payment) {
            // Queue for processing
            const queue = getQueue();
            await queue.add(QUEUE.NAMES.PROCESS_PAYMENT, {
              orderId: order.id,
              txRef: order.txRef,
              paymentId: payment.id
            }, {
              attempts: 3,
              backoff: {
                type: 'exponential',
                delay: 5000
              }
            });

            logger.info(`Queued pending payment for order ${order.txRef}`);
          }
        } catch (error) {
          logger.error(`Error processing pending payment for order ${order.id}:`, error);
        }
      }

      return { processed: pendingOrders.length };
    } catch (error) {
      logger.error('Error processing pending payments:', error);
      throw error;
    }
  }

  // Verify and update payment status
  async verifyPendingPayments() {
    try {
      logger.info('Verifying pending payments...');

      // Find recent payments that are still pending
      const pendingPayments = await Payment.findAll({
        where: {
          status: 'pending',
          createdAt: {
            [Op.lt]: new Date(Date.now() - 10 * 60 * 1000) // Older than 10 minutes
          }
        },
        include: [{
          model: Order,
          required: true
        }],
        limit: 50
      });

      logger.info(`Found ${pendingPayments.length} pending payments to verify`);

      for (const payment of pendingPayments) {
        try {
          const order = payment.Order;
          if (!order) continue;

          // Verify with Flutterwave
          const verification = await flutterwaveService.verifyPayment(order.txRef);
          
          if (verification.status === 'success' && verification.data.status === 'successful') {
            // Payment is successful - queue for processing
            const queue = getQueue();
            await queue.add(QUEUE.NAMES.PROCESS_PAYMENT, {
              orderId: order.id,
              txRef: order.txRef,
              paymentId: payment.id
            }, {
              priority: QUEUE.PRIORITIES.HIGH
            });

            logger.info(`Found completed payment for order ${order.txRef}`);
          } else if (verification.data.status === 'failed') {
            // Payment failed
            await order.update({
              status: ORDER.STATUS.FAILED,
              lastError: 'Payment failed'
            });

            await payment.update({
              status: 'failed'
            });

            logger.info(`Payment failed for order ${order.txRef}`);
          }
        } catch (error) {
          logger.error(`Error verifying payment ${payment.id}:`, error);
        }
      }

      return { verified: pendingPayments.length };
    } catch (error) {
      logger.error('Error verifying pending payments:', error);
      throw error;
    }
  }

  async close() {
    if (this.worker) {
      await this.worker.close();
    }
  }
}

module.exports = PaymentProcessorWorker;