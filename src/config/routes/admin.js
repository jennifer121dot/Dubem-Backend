const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { Order, Payment, Transaction, WalletBalance, ExchangeRate } = require('../models');
const walletService = require('../services/wallet');
const logger = require('../config/logger');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

// All admin routes require authentication and admin role
router.use(authMiddleware);
router.use(adminMiddleware);

// Dashboard stats
router.get('/dashboard', async (req, res) => {
  try {
    const totalOrders = await Order.count();
    const pendingOrders = await Order.count({ where: { status: 'pending' } });
    const completedOrders = await Order.count({ where: { status: 'completed' } });
    const failedOrders = await Order.count({ where: { status: 'failed' } });
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayOrders = await Order.count({
      where: {
        createdAt: { [Op.gte]: today }
      }
    });

    const totalRevenue = await Order.sum('fiatAmount', {
      where: { status: 'completed' }
    });

    // Get wallet balances
    const balances = {};
    const supportedCoins = ['BTC', 'ETH', 'SOL', 'TRX', 'XRP', 'LTC', 'AVAX', 'USDT', 'USDC'];
    for (const coin of supportedCoins) {
      try {
        balances[coin] = await walletService.getBalance(coin);
      } catch (error) {
        balances[coin] = 'Error';
      }
    }

    res.json({
      success: true,
      data: {
        totalOrders,
        pendingOrders,
        completedOrders,
        failedOrders,
        todayOrders,
        totalRevenue: totalRevenue || 0,
        balances
      }
    });
  } catch (error) {
    logger.error('Dashboard stats error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Orders list
router.get('/orders', async (req, res) => {
  try {
    const { page = 1, limit = 50, status } = req.query;
    const offset = (page - 1) * limit;

    const where = {};
    if (status) where.status = status;

    const orders = await Order.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [['createdAt', 'DESC']],
      include: [
        { model: Payment, attributes: ['status', 'amount', 'currency'] },
        { model: Transaction, attributes: ['txHash', 'status'] }
      ]
    });

    res.json({
      success: true,
      data: {
        orders: orders.rows,
        total: orders.count,
        page: parseInt(page),
        totalPages: Math.ceil(orders.count / limit)
      }
    });
  } catch (error) {
    logger.error('Orders list error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Order details
router.get('/orders/:id', async (req, res) => {
  try {
    const order = await Order.findByPk(req.params.id, {
      include: [
        { model: Payment },
        { model: Transaction }
      ]
    });

    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }

    res.json({ success: true, data: order });
  } catch (error) {
    logger.error('Order details error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Wallet balances
router.get('/wallets', async (req, res) => {
  try {
    const supportedCoins = ['BTC', 'ETH', 'SOL', 'TRX', 'XRP', 'LTC', 'AVAX', 'USDT', 'USDC'];
    const balances = {};
    
    for (const coin of supportedCoins) {
      try {
        const balance = await walletService.getBalance(coin);
        const address = await walletService.getDepositAddress(coin);
        balances[coin] = {
          balance,
          address: address.address,
          network: address.network || 'Default'
        };
      } catch (error) {
        balances[coin] = {
          balance: 'Error',
          error: error.message
        };
      }
    }

    res.json({ success: true, data: balances });
  } catch (error) {
    logger.error('Wallet balances error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// System settings
router.get('/settings', (req, res) => {
  res.json({
    success: true,
    data: {
      rateLockDuration: process.env.RATE_LOCK_DURATION || 600,
      maxRetryAttempts: process.env.MAX_RETRY_ATTEMPTS || 3,
      priceRefreshInterval: process.env.PRICE_REFRESH_INTERVAL || 15,
      minLiquidityBuffer: process.env.MIN_LIQUIDITY_BUFFER || 1.2,
      supportedCoins: ['BTC', 'ETH', 'SOL', 'TRX', 'XRP', 'LTC', 'AVAX', 'USDT', 'USDC']
    }
  });
});

module.exports = router;