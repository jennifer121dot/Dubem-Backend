const { version } = require('../../package.json');

// Blockchain constants
const BLOCKCHAIN = {
  BTC: {
    symbol: 'BTC',
    name: 'Bitcoin',
    decimals: 8,
    minConfirmations: 1,
    explorerUrl: 'https://mempool.space/tx/',
    network: 'mainnet',
    type: 'utxo'
  },
  ETH: {
    symbol: 'ETH',
    name: 'Ethereum',
    decimals: 18,
    minConfirmations: 12,
    explorerUrl: 'https://etherscan.io/tx/',
    network: 'mainnet',
    type: 'evm',
    chainId: 1
  },
  SOL: {
    symbol: 'SOL',
    name: 'Solana',
    decimals: 9,
    minConfirmations: 1,
    explorerUrl: 'https://solscan.io/tx/',
    network: 'mainnet',
    type: 'solana'
  },
  TRX: {
    symbol: 'TRX',
    name: 'TRON',
    decimals: 6,
    minConfirmations: 1,
    explorerUrl: 'https://tronscan.org/#/transaction/',
    network: 'mainnet',
    type: 'tron'
  },
  XRP: {
    symbol: 'XRP',
    name: 'Ripple',
    decimals: 6,
    minConfirmations: 1,
    explorerUrl: 'https://xrpscan.com/tx/',
    network: 'mainnet',
    type: 'ripple'
  },
  LTC: {
    symbol: 'LTC',
    name: 'Litecoin',
    decimals: 8,
    minConfirmations: 1,
    explorerUrl: 'https://blockchair.com/litecoin/transaction/',
    network: 'mainnet',
    type: 'utxo'
  },
  AVAX: {
    symbol: 'AVAX',
    name: 'Avalanche',
    decimals: 18,
    minConfirmations: 5,
    explorerUrl: 'https://snowtrace.io/tx/',
    network: 'mainnet',
    type: 'evm',
    chainId: 43114
  },
  BNB: {
    symbol: 'BNB',
    name: 'BNB Smart Chain',
    decimals: 18,
    minConfirmations: 5,
    explorerUrl: 'https://bscscan.com/tx/',
    network: 'mainnet',
    type: 'evm',
    chainId: 56
  },
  USDT: {
    symbol: 'USDT',
    name: 'Tether USD',
    decimals: 6,
    minConfirmations: 1,
    explorerUrl: 'https://etherscan.io/tx/',
    network: 'mainnet',
    type: 'token',
    tokenAddresses: {
      ERC20: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
      TRC20: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
      BEP20: '0x55d398326f99059fF775485246999027B3197955',
      SPL: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
    }
  },
  USDC: {
    symbol: 'USDC',
    name: 'USD Coin',
    decimals: 6,
    minConfirmations: 1,
    explorerUrl: 'https://etherscan.io/tx/',
    network: 'mainnet',
    type: 'token',
    tokenAddresses: {
      ERC20: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      BEP20: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
      SPL: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      AVAX: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E'
    }
  }
};

// Payment constants
const PAYMENT = {
  FIAT_CURRENCIES: ['NGN', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'CNY'],
  FIAT_CURRENCY_SYMBOLS: {
    NGN: '₦',
    USD: '$',
    EUR: '€',
    GBP: '£',
    CAD: 'C$',
    AUD: 'A$',
    JPY: '¥',
    CNY: '¥'
  },
  PAYMENT_METHODS: ['card', 'banktransfer', 'ussd', 'account', 'qr'],
  PAYMENT_STATUS: {
    PENDING: 'pending',
    COMPLETED: 'completed',
    FAILED: 'failed',
    REFUNDED: 'refunded',
    CANCELLED: 'cancelled'
  },
  WEBHOOK_EVENTS: [
    'charge.completed',
    'charge.failed',
    'charge.cancelled',
    'charge.refunded',
    'transfer.completed',
    'transfer.failed',
    'account.balance'
  ],
  FLUTTERWAVE: {
    API_VERSION: 'v3',
    API_URL: 'https://api.flutterwave.com/v3',
    TIMEOUT: 30000,
    RETRY_ATTEMPTS: 3,
    RETRY_DELAY: 1000
  }
};

// Order constants
const ORDER = {
  STATUS: {
    PENDING: 'pending',
    PAYMENT_RECEIVED: 'payment_received',
    PROCESSING: 'processing',
    COMPLETED: 'completed',
    FAILED: 'failed',
    EXPIRED: 'expired',
    CANCELLED: 'cancelled'
  },
  TYPES: ['buy', 'sell', 'swap'],
  RATE_LOCK_DURATION: 600, // 10 minutes
  MAX_RETRY_ATTEMPTS: 3,
  RETRY_DELAYS: [5000, 15000, 30000],
  DEFAULT_FIAT_CURRENCY: 'NGN',
  MIN_CRYPTO_AMOUNTS: {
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
  },
  MAX_CRYPTO_AMOUNTS: {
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
  }
};

// Queue constants
const QUEUE = {
  NAMES: {
    SEND_CRYPTO: 'send-crypto',
    PROCESS_PAYMENT: 'process-payment',
    UPDATE_PRICES: 'update-prices',
    MONITOR_WALLET: 'monitor-wallet',
    SEND_NOTIFICATION: 'send-notification'
  },
  PRIORITIES: {
    HIGH: 1,
    NORMAL: 5,
    LOW: 10
  },
  RETRY: {
    ATTEMPTS: 3,
    BACKOFF_TYPE: 'exponential',
    DELAY: 5000
  },
  CONCURRENCY: 5,
  LIMITER: {
    MAX: 10,
    DURATION: 1000
  }
};

// Notification constants
const NOTIFICATION = {
  TYPES: {
    EMAIL: 'email',
    TELEGRAM: 'telegram',
    SLACK: 'slack',
    SMS: 'sms'
  },
  PRIORITY: {
    CRITICAL: 'critical',
    HIGH: 'high',
    NORMAL: 'normal',
    LOW: 'low'
  },
  EVENTS: {
    ORDER_SUCCESS: 'order_success',
    ORDER_FAILURE: 'order_failure',
    LOW_BALANCE: 'low_balance',
    WEBHOOK_FAILURE: 'webhook_failure',
    SYSTEM_ERROR: 'system_error',
    ADMIN_ALERT: 'admin_alert'
  },
  EMAIL_TEMPLATES: {
    ORDER_SUCCESS: 'order-success',
    ORDER_FAILURE: 'order-failure',
    LOW_BALANCE: 'low-balance',
    ADMIN_ALERT: 'admin-alert'
  }
};

// Security constants
const SECURITY = {
  RATE_LIMIT: {
    WINDOW_MS: 15 * 60 * 1000, // 15 minutes
    MAX_REQUESTS: 100,
    STRICT_WINDOW_MS: 60 * 60 * 1000, // 1 hour
    STRICT_MAX_REQUESTS: 20,
    WEBHOOK_WINDOW_MS: 60 * 1000, // 1 minute
    WEBHOOK_MAX_REQUESTS: 50
  },
  JWT: {
    EXPIRY: '7d',
    ALGORITHM: 'HS256'
  },
  ENCRYPTION: {
    ALGORITHM: 'aes-256-gcm',
    KEY_LENGTH: 32,
    SALT_LENGTH: 16,
    ITERATIONS: 100000,
    DIGEST: 'sha512'
  },
  PASSWORD: {
    MIN_LENGTH: 8,
    REQUIRE_UPPERCASE: true,
    REQUIRE_LOWERCASE: true,
    REQUIRE_NUMBER: true,
    REQUIRE_SPECIAL: true
  },
  CORS: {
    ALLOWED_ORIGINS: process.env.CORS_ORIGINS?.split(',') || [],
    ALLOWED_METHODS: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    ALLOWED_HEADERS: ['Content-Type', 'Authorization', 'X-Requested-With'],
    MAX_AGE: 86400
  }
};

// Monitoring constants
const MONITORING = {
  CHECK_INTERVALS: {
    WALLET_BALANCE: 60 * 1000, // 1 minute
    PRICE_UPDATE: 15 * 1000, // 15 seconds
    SYSTEM_HEALTH: 30 * 1000, // 30 seconds
    CLEANUP_JOBS: 60 * 60 * 1000, // 1 hour
    EXPIRED_ORDERS: 5 * 60 * 1000 // 5 minutes
  },
  ALERTS: {
    LOW_BALANCE_THRESHOLD: parseFloat(process.env.MIN_BALANCE_ALERT) || 0.1,
    HIGH_GAS_PRICE: 100, // Gwei
    HIGH_LATENCY: 5000, // 5 seconds
    HIGH_ERROR_RATE: 0.05 // 5%
  },
  METRICS: {
    COLLECTION_INTERVAL: 30 * 1000, // 30 seconds
    RETENTION_DAYS: 30
  }
};

// Exchange constants
const EXCHANGE = {
  PROVIDERS: {
    COINGECKO: 'coingecko',
    COINMARKETCAP: 'coinmarketcap',
    BINANCE: 'binance',
    KRAKEN: 'kraken'
  },
  PRICE_REFRESH_INTERVAL: parseInt(process.env.PRICE_REFRESH_INTERVAL) || 15, // seconds
  DEFAULT_FIAT_CURRENCY: 'USD',
  DEFAULT_CRYPTO_CURRENCIES: ['BTC', 'ETH', 'SOL', 'TRX', 'XRP', 'LTC', 'AVAX', 'BNB', 'USDT', 'USDC'],
  API_TIMEOUT: 10000, // 10 seconds
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY: 1000
};

// API constants
const API = {
  VERSION: version || '2.0.0',
  NAME: 'DubPay API',
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 50,
  MAX_LIMIT: 100,
  RESPONSE_STATUS: {
    SUCCESS: 'success',
    ERROR: 'error',
    FAILURE: 'failure'
  },
  HTTP_STATUS: {
    OK: 200,
    CREATED: 201,
    ACCEPTED: 202,
    NO_CONTENT: 204,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    UNPROCESSABLE_ENTITY: 422,
    TOO_MANY_REQUESTS: 429,
    INTERNAL_SERVER_ERROR: 500,
    SERVICE_UNAVAILABLE: 503
  }
};

// Logging constants
const LOGGING = {
  LEVELS: {
    ERROR: 'error',
    WARN: 'warn',
    INFO: 'info',
    DEBUG: 'debug',
    TRACE: 'trace'
  },
  MAX_FILE_SIZE: 5242880, // 5MB
  MAX_FILES: 10,
  FORMAT: {
    TIMESTAMP: 'YYYY-MM-DD HH:mm:ss.SSS',
    DEFAULT: 'default',
    JSON: 'json'
  }
};

// Database constants
const DATABASE = {
  DEFAULT_POOL_MIN: 2,
  DEFAULT_POOL_MAX: 10,
  DEFAULT_ACQUIRE_TIMEOUT: 30000,
  DEFAULT_IDLE_TIMEOUT: 10000,
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY: 1000
};

// Cache constants
const CACHE = {
  TTL: {
    PRICES: 15, // seconds
    BALANCES: 60, // seconds
    RATES: 300, // seconds
    USER_SESSION: 3600, // seconds
    API_RESPONSES: 300 // seconds
  },
  MAX_KEYS: 10000,
  CHECK_PERIOD: 600 // seconds
};

// User constants
const USER = {
  ROLES: {
    USER: 'user',
    ADMIN: 'admin',
    SUPPORT: 'support'
  },
  STATUS: {
    ACTIVE: 'active',
    INACTIVE: 'inactive',
    SUSPENDED: 'suspended'
  },
  DEFAULT_ROLE: 'user',
  API_KEY_PREFIX: 'dp_',
  API_KEY_LENGTH: 32
};

// Export all constants
module.exports = {
  BLOCKCHAIN,
  PAYMENT,
  ORDER,
  QUEUE,
  NOTIFICATION,
  SECURITY,
  MONITORING,
  EXCHANGE,
  API,
  LOGGING,
  DATABASE,
  CACHE,
  USER,
  
  // Common constants
  SUPPORTED_COINS: Object.keys(BLOCKCHAIN),
  SUPPORTED_TOKENS: ['USDT', 'USDC'],
  SUPPORTED_NETWORKS: ['ERC20', 'TRC20', 'BEP20', 'SOL', 'Default'],
  
  // Environment constants
  ENVIRONMENT: process.env.NODE_ENV || 'development',
  IS_PRODUCTION: process.env.NODE_ENV === 'production',
  IS_DEVELOPMENT: process.env.NODE_ENV === 'development',
  IS_TEST: process.env.NODE_ENV === 'test',
  
  // Utility constants
  EMPTY_UUID: '00000000-0000-0000-0000-000000000000',
  MAX_SAFE_INTEGER: Number.MAX_SAFE_INTEGER,
  MIN_SAFE_INTEGER: Number.MIN_SAFE_INTEGER,
  
  // Regex patterns
  PATTERNS: {
    EMAIL: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
    UUID: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    PHONE: /^\+?[1-9]\d{1,14}$/,
    BTC_ADDRESS: /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/,
    ETH_ADDRESS: /^0x[a-fA-F0-9]{40}$/,
    SOL_ADDRESS: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
    TRX_ADDRESS: /^T[a-zA-Z0-9]{33}$/,
    XRP_ADDRESS: /^r[1-9A-HJ-NP-Za-km-z]{25,34}$/,
    LTC_ADDRESS: /^[LM][1-9A-HJ-NP-Za-km-z]{26,33}$/,
    TX_HASH: /^0x[a-fA-F0-9]{64}$/,
    API_KEY: /^dp_[a-f0-9]{32}$/
  },
  
  // Timestamp constants
  ONE_SECOND: 1000,
  ONE_MINUTE: 60 * 1000,
  ONE_HOUR: 60 * 60 * 1000,
  ONE_DAY: 24 * 60 * 60 * 1000,
  ONE_WEEK: 7 * 24 * 60 * 60 * 1000,
  ONE_MONTH: 30 * 24 * 60 * 60 * 1000
};