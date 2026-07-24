const rateLimit = require('express-rate-limit');
const logger = require('../config/logger');

// General API rate limit
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: {
    success: false,
    error: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
    res.status(429).json({
      success: false,
      error: 'Too many requests, please try again later.'
    });
  }
});

// Stricter rate limit for sensitive endpoints
const strictLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20, // 20 requests per hour
  message: {
    success: false,
    error: 'Too many requests, please try again later.'
  }
});

// Webhook rate limit (higher limit)
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 50, // 50 requests per minute
  skip: (req) => req.path === '/api/webhooks/flutterwave',
  message: {
    success: false,
    error: 'Too many webhook requests'
  }
});

module.exports = {
  apiLimiter,
  strictLimiter,
  webhookLimiter
};