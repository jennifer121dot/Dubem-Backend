const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { Order, Payment, Transaction } = require('../models');
const walletService = require('../services/wallet');
const flutterwaveService = require('../services/payment/flutterwave');
const exchangeService = require('../services/exchange');
const logger = require('../config/logger');
const { authMiddleware } = require('../middleware/auth');
const { validateOrder } = require('../middleware/validation');

// Create order
router.post('/', validateOrder, async (req, res) => {
  try {
    const {
      coinSymbol,
      network,
      cryptoAmount,
      recipientAddress,
      customerEmail,
      customerName,
      fiatCurrency = 'NGN'
    } = req.body;

    // Get current price
    const price = await exchangeService.getPrice(coinSymbol, fiatCurrency);
    if (!price) {
      return res.status(400).json({
        success: false,
        error: `Price not available for ${coinSymbol}`
      });
    }

    // Check liquidity
    const balance = await walletService.getBalance(coinSymbol, network);
    if (balance < cryptoAmount) {
      return res.status(400).json({
        success: false,
        error: `Insufficient liquidity: ${balance} ${coinSymbol} available`
      });
    }

    // Calculate fiat amount
    const fiatAmount = cryptoAmount * price;
    
    // Lock rate
    const rateLockDuration = parseInt(process.env.RATE_LOCK_DURATION) || 600;
    const rateLockExpiresAt = new Date(Date.now() + rateLockDuration * 1000);

    // Generate transaction reference
    const txRef = `DP_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

    // Create order
    const order = await Order.create({
      txRef,
      userId: req.user?.id || null,
      coinSymbol,
      network: network || 'ERC20',
      cryptoAmount,
      fiatAmount,
      fiatCurrency,
      lockedPrice: price,
      rateLockExpiresAt,
      recipientAddress,
      customerEmail,
      customerName,
      status: 'pending'
    });

    // Create payment
    const payment = await flutterwaveService.createPayment(order);

    // Queue rate lock expiration check
    setTimeout(async () => {
      try {
        const currentOrder = await Order.findByPk(order.id);
        if (currentOrder && currentOrder.status === 'pending') {
          currentOrder.status = 'expired';
          await currentOrder.save();
          logger.info(`Order ${order.txRef} expired due to rate lock timeout`);
        }
      } catch (error) {
        logger.error('Rate lock expiration check error:', error);
      }
    }, rateLockDuration * 1000);

    res.json({
      success: true,
      data: {
        order: {
          id: order.id,
          txRef: order.txRef,
          coinSymbol: order.coinSymbol,
          cryptoAmount: order.cryptoAmount,
          fiatAmount: order.fiatAmount,
          fiatCurrency: order.fiatCurrency,
          lockedPrice: order.lockedPrice,
          rateLockExpiresAt: order.rateLockExpiresAt,
          status: order.status,
          recipientAddress: order.recipientAddress
        },
        payment: {
          link: payment.paymentLink,
          txRef: payment.txRef
        }
      }
    });

  } catch (error) {
    logger.error('Order creation error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get order by txRef
router.get('/:txRef', async (req, res) => {
  try {
    const order = await Order.findOne({
      where: { txRef: req.params.txRef },
      include: [
        { model: Payment, attributes: ['status', 'amount', 'currency'] },
        { model: Transaction, attributes: ['txHash', 'status', 'amount'] }
      ]
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: 'Order not found'
      });
    }

    res.json({
      success: true,
      data: order
    });
  } catch (error) {
    logger.error('Order fetch error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Verify payment
router.get('/:txRef/verify', async (req, res) => {
  try {
    const order = await Order.findOne({
      where: { txRef: req.params.txRef }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: 'Order not found'
      });
    }

    const verification = await flutterwaveService.verifyPayment(order.txRef);

    if (verification.status === 'success' && verification.data.status === 'successful') {
      order.status = 'payment_received';
      await order.save();

      return res.json({
        success: true,
        message: 'Payment verified! Crypto will be sent shortly.',
        data: {
          order,
          payment: verification.data
        }
      });
    }

    res.json({
      success: false,
      message: 'Payment not confirmed yet',
      data: { order }
    });

  } catch (error) {
    logger.error('Payment verification error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;