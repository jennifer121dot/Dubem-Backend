const express = require('express');
const router = express.Router();

// Import routes
const healthRoutes = require('./health');
const orderRoutes = require('./orders');
const webhookRoutes = require('./webhooks');
const adminRoutes = require('./admin');

// Health checks
router.use('/health', healthRoutes);

// Webhook routes (no auth required)
router.use('/webhooks', webhookRoutes);

// Order routes
router.use('/orders', orderRoutes);

// Admin routes
router.use('/admin', adminRoutes);

// API info
router.get('/info', (req, res) => {
  res.json({
    name: 'DubPay API',
    version: '2.0.0',
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString()
  });
});

module.exports = router;