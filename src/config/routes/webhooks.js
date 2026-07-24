const express = require('express');
const router = express.Router();
const flutterwaveService = require('../services/payment/flutterwave');
const logger = require('../config/logger');
const { webhookLimiter } = require('../middleware/rate-limit');

// Flutterwave webhook
router.post('/flutterwave', webhookLimiter, async (req, res) => {
  try {
    const signature = req.headers['verif-hash'];
    
    if (!signature) {
      logger.warn('Webhook signature missing');
      return res.status(401).send('Missing signature');
    }

    const result = await flutterwaveService.handleWebhook(req.body, signature);
    
    if (result.processed) {
      logger.info('Webhook processed successfully');
      return res.status(200).send('Webhook processed');
    }

    res.status(400).send('Webhook processing failed');

  } catch (error) {
    logger.error('Webhook error:', error);
    res.status(500).send('Webhook error');
  }
});

// Test webhook endpoint
router.post('/test', async (req, res) => {
  try {
    logger.info('Test webhook received:', req.body);
    res.json({
      success: true,
      message: 'Test webhook received',
      data: req.body
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;