const Joi = require('joi');

const validateOrder = (req, res, next) => {
  const schema = Joi.object({
    coinSymbol: Joi.string().required().valid('BTC', 'ETH', 'SOL', 'TRX', 'XRP', 'LTC', 'AVAX', 'USDT', 'USDC'),
    network: Joi.string().valid('ERC20', 'TRC20', 'BEP20', 'SOL', 'Default').optional(),
    cryptoAmount: Joi.number().positive().required(),
    recipientAddress: Joi.string().required(),
    customerEmail: Joi.string().email().optional(),
    customerName: Joi.string().max(100).optional(),
    fiatCurrency: Joi.string().default('NGN')
  });

  const { error } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({
      success: false,
      error: 'Validation error',
      details: error.details.map(d => d.message)
    });
  }
  next();
};

const validatePayment = (req, res, next) => {
  const schema = Joi.object({
    txRef: Joi.string().required(),
    orderId: Joi.string().required(),
    amount: Joi.number().positive().required(),
    currency: Joi.string().default('NGN')
  });

  const { error } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({
      success: false,
      error: 'Validation error',
      details: error.details.map(d => d.message)
    });
  }
  next();
};

const validateWebhook = (req, res, next) => {
  const schema = Joi.object({
    event: Joi.string().required(),
    data: Joi.object().required()
  });

  const { error } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({
      success: false,
      error: 'Invalid webhook payload'
    });
  }
  next();
};

module.exports = {
  validateOrder,
  validatePayment,
  validateWebhook
};