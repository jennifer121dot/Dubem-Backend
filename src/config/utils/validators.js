const Joi = require('joi');
const { ethers } = require('ethers');
const { PublicKey } = require('@solana/web3.js');
const TronWeb = require('tronweb');
const { RippleAPI } = require('ripple-lib');

class Validators {
  // Generic validation methods
  static isUUID(value) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(value);
  }

  static isEmail(value) {
    return Joi.string().email().validate(value).error === undefined;
  }

  static isPhoneNumber(value) {
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    return phoneRegex.test(value);
  }

  static isPositiveNumber(value) {
    return typeof value === 'number' && value > 0;
  }

  static isInteger(value) {
    return Number.isInteger(value);
  }

  static isString(value) {
    return typeof value === 'string';
  }

  static isObject(value) {
    return value && typeof value === 'object' && !Array.isArray(value);
  }

  static isArray(value) {
    return Array.isArray(value);
  }

  static isBoolean(value) {
    return typeof value === 'boolean';
  }

  static isDate(value) {
    return value instanceof Date && !isNaN(value);
  }

  static isISOString(value) {
    try {
      return new Date(value).toISOString() === value;
    } catch {
      return false;
    }
  }

  // Blockchain address validators
  static validateBTCAddress(address) {
    try {
      const bitcoin = require('bitcoinjs-lib');
      // Check if it's a valid Bitcoin address
      bitcoin.address.toOutputScript(address, bitcoin.networks.bitcoin);
      return true;
    } catch {
      // Try testnet
      try {
        const bitcoin = require('bitcoinjs-lib');
        bitcoin.address.toOutputScript(address, bitcoin.networks.testnet);
        return true;
      } catch {
        return false;
      }
    }
  }

  static validateETHAddress(address) {
    try {
      return ethers.isAddress(address);
    } catch {
      return false;
    }
  }

  static validateSOLAddress(address) {
    try {
      new PublicKey(address);
      return true;
    } catch {
      return false;
    }
  }

  static validateTRONAddress(address) {
    try {
      const tronWeb = new TronWeb({
        fullHost: 'https://api.trongrid.io'
      });
      return tronWeb.isAddress(address);
    } catch {
      return false;
    }
  }

  static validateXRPAddress(address) {
    try {
      const api = new RippleAPI({ server: 'wss://s1.ripple.com' });
      return api.isValidAddress(address);
    } catch {
      // Basic XRP address validation
      return /^r[1-9A-HJ-NP-Za-km-z]{25,34}$/.test(address);
    }
  }

  static validateLTCAddress(address) {
    try {
      const bitcoin = require('bitcoinjs-lib');
      const litecoin = {
        messagePrefix: '\x19Litecoin Signed Message:\n',
        bech32: 'ltc',
        bip32: {
          public: 0x019da462,
          private: 0x019d9cfe
        },
        pubKeyHash: 0x30,
        scriptHash: 0x32,
        wif: 0xb0
      };
      bitcoin.address.toOutputScript(address, litecoin);
      return true;
    } catch {
      return false;
    }
  }

  static validateAVAXAddress(address) {
    try {
      return ethers.isAddress(address);
    } catch {
      return false;
    }
  }

  static validateBNBAddress(address) {
    try {
      return ethers.isAddress(address);
    } catch {
      return false;
    }
  }

  // Network specific validators
  static validateCoinAddress(coinSymbol, address) {
    const validators = {
      BTC: this.validateBTCAddress,
      ETH: this.validateETHAddress,
      SOL: this.validateSOLAddress,
      TRX: this.validateTRONAddress,
      XRP: this.validateXRPAddress,
      LTC: this.validateLTCAddress,
      AVAX: this.validateAVAXAddress,
      BNB: this.validateBNBAddress,
      USDT: (addr) => this.validateETHAddress(addr) || this.validateTRONAddress(addr) || this.validateSOLAddress(addr),
      USDC: (addr) => this.validateETHAddress(addr) || this.validateSOLAddress(addr)
    };

    const validator = validators[coinSymbol];
    if (!validator) {
      throw new Error(`No validator found for coin: ${coinSymbol}`);
    }

    return validator(address);
  }

  // Amount validators
  static validateAmount(amount, min = 0, max = Infinity) {
    if (!this.isPositiveNumber(amount)) {
      throw new Error('Amount must be a positive number');
    }
    if (amount < min) {
      throw new Error(`Amount must be at least ${min}`);
    }
    if (amount > max) {
      throw new Error(`Amount must not exceed ${max}`);
    }
    return true;
  }

  static validateCryptoAmount(amount, coinSymbol) {
    const minAmounts = {
      BTC: 0.00000001,
      ETH: 0.00000001,
      SOL: 0.00000001,
      TRX: 0.00000001,
      XRP: 0.00000001,
      LTC: 0.00000001,
      AVAX: 0.00000001,
      BNB: 0.00000001,
      USDT: 0.01,
      USDC: 0.01
    };

    const maxAmounts = {
      BTC: 1000,
      ETH: 10000,
      SOL: 10000,
      TRX: 1000000,
      XRP: 1000000,
      LTC: 10000,
      AVAX: 10000,
      BNB: 10000,
      USDT: 1000000,
      USDC: 1000000
    };

    const min = minAmounts[coinSymbol] || 0.00000001;
    const max = maxAmounts[coinSymbol] || Infinity;

    return this.validateAmount(amount, min, max);
  }

  // Transaction validators
  static validateTxHash(coinSymbol, txHash) {
    const patterns = {
      BTC: /^[a-fA-F0-9]{64}$/,
      ETH: /^0x[a-fA-F0-9]{64}$/,
      SOL: /^[a-zA-Z0-9]{88}$/,
      TRX: /^[a-fA-F0-9]{64}$/,
      XRP: /^[a-fA-F0-9]{64}$/,
      LTC: /^[a-fA-F0-9]{64}$/,
      AVAX: /^0x[a-fA-F0-9]{64}$/,
      BNB: /^0x[a-fA-F0-9]{64}$/
    };

    const pattern = patterns[coinSymbol];
    if (!pattern) {
      return true; // Skip validation for unknown coins
    }

    return pattern.test(txHash);
  }

  // Webhook validators
  static validateWebhookSignature(signature, expectedSignature) {
    return signature === expectedSignature;
  }

  static validateWebhookPayload(payload) {
    const schema = Joi.object({
      event: Joi.string().required(),
      data: Joi.object().required(),
      timestamp: Joi.number().integer().optional()
    });

    const { error } = schema.validate(payload);
    return error === null;
  }

  // API key validators
  static validateAPIKey(apiKey) {
    const pattern = /^dp_[a-f0-9]{32}$/;
    return pattern.test(apiKey);
  }

  // Password validators
  static validatePassword(password) {
    const minLength = 8;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);

    if (password.length < minLength) {
      return { valid: false, error: `Password must be at least ${minLength} characters` };
    }
    if (!hasUpperCase) {
      return { valid: false, error: 'Password must contain at least one uppercase letter' };
    }
    if (!hasLowerCase) {
      return { valid: false, error: 'Password must contain at least one lowercase letter' };
    }
    if (!hasNumber) {
      return { valid: false, error: 'Password must contain at least one number' };
    }
    if (!hasSpecialChar) {
      return { valid: false, error: 'Password must contain at least one special character' };
    }

    return { valid: true };
  }

  // URL validators
  static validateURL(url) {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  static validateRedirectURL(url) {
    if (!this.validateURL(url)) {
      return false;
    }
    // Must be HTTPS in production
    if (process.env.NODE_ENV === 'production' && !url.startsWith('https://')) {
      return false;
    }
    return true;
  }

  // Order validators
  static validateOrderData(orderData) {
    const schema = Joi.object({
      coinSymbol: Joi.string().required().valid(
        'BTC', 'ETH', 'SOL', 'TRX', 'XRP', 'LTC', 'AVAX', 'BNB', 'USDT', 'USDC'
      ),
      network: Joi.string().valid('ERC20', 'TRC20', 'BEP20', 'SOL', 'Default').optional(),
      cryptoAmount: Joi.number().positive().required(),
      recipientAddress: Joi.string().required(),
      customerEmail: Joi.string().email().optional(),
      customerName: Joi.string().max(100).optional(),
      fiatCurrency: Joi.string().default('NGN'),
      fiatAmount: Joi.number().positive().optional()
    });

    const { error } = schema.validate(orderData);
    return error === null;
  }

  // Payment validators
  static validatePaymentData(paymentData) {
    const schema = Joi.object({
      txRef: Joi.string().required(),
      amount: Joi.number().positive().required(),
      currency: Joi.string().length(3).required(),
      customer: Joi.object({
        email: Joi.string().email().required(),
        name: Joi.string().optional()
      }).required()
    });

    const { error } = schema.validate(paymentData);
    return error === null;
  }

  // Admin validators
  static validateAdminAction(action, data) {
    const validActions = [
      'view_dashboard',
      'view_orders',
      'update_order',
      'view_wallets',
      'update_settings',
      'view_users',
      'update_user',
      'process_refund'
    ];

    if (!validActions.includes(action)) {
      return { valid: false, error: 'Invalid admin action' };
    }

    // Add additional validation based on action
    return { valid: true };
  }

  // Rate limit validators
  static validateRateLimitHeader(header) {
    if (!header) return false;
    const parts = header.split(',');
    return parts.every(part => {
      const [key, value] = part.split('=');
      return key && value && !isNaN(parseInt(value));
    });
  }

  // Environment validators
  static validateEnvironmentVariables() {
    const required = [
      'FLUTTERWAVE_SECRET_KEY',
      'FLUTTERWAVE_PUBLIC_KEY',
      'FLUTTERWAVE_WEBHOOK_SECRET',
      'ENCRYPTION_KEY',
      'JWT_SECRET',
      'DB_HOST',
      'DB_USER',
      'DB_PASSWORD',
      'DB_NAME',
      'REDIS_HOST'
    ];

    const missing = required.filter(key => !process.env[key]);
    
    if (missing.length > 0) {
      return {
        valid: false,
        missing: missing
      };
    }

    // Validate encryption key length
    if (process.env.ENCRYPTION_KEY && process.env.ENCRYPTION_KEY.length !== 32) {
      return {
        valid: false,
        error: 'ENCRYPTION_KEY must be exactly 32 bytes'
      };
    }

    return { valid: true };
  }

  // Static helper to create Joi schemas for common validations
  static createCoinSchema() {
    return Joi.object({
      coinSymbol: Joi.string().required().valid(
        'BTC', 'ETH', 'SOL', 'TRX', 'XRP', 'LTC', 'AVAX', 'BNB', 'USDT', 'USDC'
      ),
      network: Joi.string().valid('ERC20', 'TRC20', 'BEP20', 'SOL', 'Default').optional()
    });
  }

  static createAmountSchema(coinSymbol) {
    const minAmounts = {
      BTC: 0.00000001,
      ETH: 0.00000001,
      SOL: 0.00000001,
      TRX: 0.00000001,
      XRP: 0.00000001,
      LTC: 0.00000001,
      AVAX: 0.00000001,
      BNB: 0.00000001,
      USDT: 0.01,
      USDC: 0.01
    };

    const min = minAmounts[coinSymbol] || 0.00000001;
    
    return Joi.number()
      .positive()
      .min(min)
      .required()
      .messages({
        'number.min': `Amount must be at least ${min} ${coinSymbol}`
      });
  }

  static createOrderSchema() {
    return Joi.object({
      coinSymbol: Joi.string().required().valid(
        'BTC', 'ETH', 'SOL', 'TRX', 'XRP', 'LTC', 'AVAX', 'BNB', 'USDT', 'USDC'
      ),
      network: Joi.string().valid('ERC20', 'TRC20', 'BEP20', 'SOL', 'Default').optional(),
      cryptoAmount: Joi.number().positive().required(),
      recipientAddress: Joi.string().required(),
      customerEmail: Joi.string().email().optional(),
      customerName: Joi.string().max(100).optional(),
      fiatCurrency: Joi.string().default('NGN')
    });
  }

  static createWebhookSchema() {
    return Joi.object({
      event: Joi.string().required(),
      data: Joi.object().required()
    });
  }

  // Combined validator for common use cases
  static validateAll(data, schemas) {
    const errors = [];
    
    for (const [key, schema] of Object.entries(schemas)) {
      const { error } = schema.validate(data[key] || {});
      if (error) {
        errors.push({
          field: key,
          error: error.message
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}

module.exports = Validators;