const axios = require('axios');
const NodeCache = require('node-cache');
const logger = require('../../config/logger');
const { ExchangeRate } = require('../../models');
const { getRedisClient } = require('../../config/redis');
const { RetryHandler } = require('../../utils/retry');
const { EXCHANGE, CACHE, BLOCKCHAIN } = require('../../utils/constants');

class ExchangeService {
  constructor() {
    this.cache = new NodeCache({
      stdTTL: CACHE.TTL.PRICES,
      checkperiod: CACHE.CHECK_PERIOD
    });
    
    this.retryHandler = new RetryHandler({
      maxRetries: EXCHANGE.RETRY_ATTEMPTS,
      baseDelay: EXCHANGE.RETRY_DELAY,
      maxDelay: 10000,
      backoffMultiplier: 2,
      shouldRetry: (error) => {
        return error.message?.includes('timeout') ||
               error.message?.includes('rate limit') ||
               error.message?.includes('network') ||
               error.code === 'ECONNRESET';
      }
    });

    this.providers = {
      coingecko: this.fetchFromCoinGecko.bind(this),
      binance: this.fetchFromBinance.bind(this),
      coinmarketcap: this.fetchFromCoinMarketCap.bind(this),
      kraken: this.fetchFromKraken.bind(this)
    };

    this.activeProvider = process.env.PRICE_PROVIDER || 'coingecko';
    this.fallbackProviders = ['binance', 'coinmarketcap', 'kraken'];
    
    // Price cache
    this.priceCache = {};
    this.lastUpdate = {};
    this.updateInterval = null;
  }

  async initialize() {
    try {
      logger.info('Initializing exchange service...');
      
      // Warm up cache with current prices
      await this.updateAllPrices();
      
      // Start periodic price updates
      this.startPriceUpdates();
      
      logger.info('Exchange service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize exchange service:', error);
      throw error;
    }
  }

  startPriceUpdates() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }

    const interval = (EXCHANGE.PRICE_REFRESH_INTERVAL || 15) * 1000;
    this.updateInterval = setInterval(async () => {
      try {
        await this.updateAllPrices();
      } catch (error) {
        logger.error('Error updating prices:', error);
      }
    }, interval);

    logger.info(`Price updates started (interval: ${interval}ms)`);
  }

  async updateAllPrices() {
    const coins = EXCHANGE.DEFAULT_CRYPTO_CURRENCIES;
    const updates = [];

    for (const coin of coins) {
      try {
        const price = await this.getPrice(coin, 'USD', true); // Force refresh
        if (price) {
          updates.push({ coin, price });
        }
      } catch (error) {
        logger.error(`Failed to update price for ${coin}:`, error);
      }
    }

    if (updates.length > 0) {
      logger.info(`Updated ${updates.length} prices`);
    }

    return updates;
  }

  async getPrice(coinSymbol, fiatCurrency = 'USD', forceRefresh = false) {
    try {
      const cacheKey = `${coinSymbol}_${fiatCurrency}`;
      
      // Check cache first
      if (!forceRefresh) {
        const cachedPrice = this.cache.get(cacheKey);
        if (cachedPrice) {
          logger.debug(`Cache hit for ${coinSymbol} price`);
          return cachedPrice;
        }
      }

      // Check Redis cache
      const redisClient = getRedisClient();
      const redisKey = `price:${cacheKey}`;
      const redisPrice = await redisClient.get(redisKey);
      
      if (!forceRefresh && redisPrice) {
        const parsed = JSON.parse(redisPrice);
        this.cache.set(cacheKey, parsed.price);
        return parsed.price;
      }

      // Fetch from primary provider with fallback
      const price = await this.fetchPriceWithFallback(coinSymbol, fiatCurrency);
      
      if (price) {
        // Cache in memory
        this.cache.set(cacheKey, price);
        
        // Cache in Redis
        await redisClient.setEx(
          redisKey,
          CACHE.TTL.PRICES,
          JSON.stringify({ price, timestamp: Date.now() })
        );

        // Store in database
        try {
          await ExchangeRate.create({
            coinSymbol,
            fiatCurrency,
            price,
            timestamp: new Date()
          });
        } catch (dbError) {
          logger.error('Failed to store price in database:', dbError);
        }

        return price;
      }

      // If no price available, try to get from database
      const lastRate = await ExchangeRate.findOne({
        where: { coinSymbol, fiatCurrency },
        order: [['timestamp', 'DESC']]
      });

      if (lastRate) {
        logger.warn(`Using stale price for ${coinSymbol} from database`);
        return parseFloat(lastRate.price);
      }

      throw new Error(`Failed to fetch price for ${coinSymbol}`);

    } catch (error) {
      logger.error(`Error fetching price for ${coinSymbol}:`, error);
      throw error;
    }
  }

  async fetchPriceWithFallback(coinSymbol, fiatCurrency = 'USD') {
    const providers = [this.activeProvider, ...this.fallbackProviders];
    const errors = [];

    for (const provider of providers) {
      try {
        logger.debug(`Fetching ${coinSymbol} price from ${provider}`);
        const price = await this.retryHandler.execute(
          async () => {
            const providerFn = this.providers[provider];
            if (!providerFn) {
              throw new Error(`Provider ${provider} not supported`);
            }
            return await providerFn(coinSymbol, fiatCurrency);
          },
          { context: `price_fetch_${provider}`, coinSymbol }
        );

        if (price && price > 0) {
          logger.debug(`Price fetched from ${provider}: ${price}`);
          return price;
        }
      } catch (error) {
        errors.push(`[${provider}] ${error.message}`);
        logger.warn(`Price fetch failed for ${coinSymbol} from ${provider}:`, error.message);
      }
    }

    // All providers failed
    logger.error(`All providers failed for ${coinSymbol}:`, errors.join(', '));
    return null;
  }

  // Provider implementations

  async fetchFromCoinGecko(coinSymbol, fiatCurrency = 'USD') {
    try {
      // Map coin symbols to CoinGecko IDs
      const coinMap = {
        BTC: 'bitcoin',
        ETH: 'ethereum',
        USDT: 'tether',
        USDC: 'usd-coin',
        BNB: 'binancecoin',
        SOL: 'solana',
        XRP: 'ripple',
        ADA: 'cardano',
        DOT: 'polkadot',
        DOGE: 'dogecoin',
        AVAX: 'avalanche-2',
        MATIC: 'polygon',
        LTC: 'litecoin',
        TRX: 'tron',
        LINK: 'chainlink',
        UNI: 'uniswap',
        ATOM: 'cosmos',
        ETC: 'ethereum-classic',
        XLM: 'stellar',
        BCH: 'bitcoin-cash',
        AAVE: 'aave',
        ALGO: 'algorand',
        VET: 'vechain',
        THETA: 'theta-token',
        FIL: 'filecoin',
        ICP: 'internet-computer',
        EOS: 'eos',
        XMR: 'monero',
        DASH: 'dash',
        NEO: 'neo'
      };

      const coinId = coinMap[coinSymbol];
      if (!coinId) {
        throw new Error(`CoinGecko does not support ${coinSymbol}`);
      }

      const url = `https://api.coingecko.com/api/v3/simple/price`;
      const params = {
        ids: coinId,
        vs_currencies: fiatCurrency.toLowerCase(),
        include_24hr_change: true,
        include_24hr_vol: true
      };

      const response = await axios.get(url, {
        params,
        timeout: EXCHANGE.API_TIMEOUT,
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'DubPay/2.0'
        }
      });

      if (response.data && response.data[coinId]) {
        const price = response.data[coinId][fiatCurrency.toLowerCase()];
        if (price) {
          return price;
        }
      }

      throw new Error('Invalid response from CoinGecko');
    } catch (error) {
      logger.error('CoinGecko API error:', error.message);
      throw error;
    }
  }

  async fetchFromBinance(coinSymbol, fiatCurrency = 'USD') {
    try {
      // Map coin symbols to Binance pairs
      const pairMap = {
        BTC: 'BTCUSDT',
        ETH: 'ETHUSDT',
        USDT: 'USDTUSDT',
        USDC: 'USDCUSDT',
        BNB: 'BNBUSDT',
        SOL: 'SOLUSDT',
        XRP: 'XRPUSDT',
        ADA: 'ADAUSDT',
        DOT: 'DOTUSDT',
        DOGE: 'DOGEUSDT',
        AVAX: 'AVAXUSDT',
        MATIC: 'MATICUSDT',
        LTC: 'LTCUSDT',
        TRX: 'TRXUSDT',
        LINK: 'LINKUSDT'
      };

      let symbol = pairMap[coinSymbol];
      if (!symbol) {
        // Try to find a pair
        symbol = `${coinSymbol}USDT`;
      }

      const response = await axios.get('https://api.binance.com/api/v3/ticker/price', {
        params: { symbol },
        timeout: EXCHANGE.API_TIMEOUT
      });

      if (response.data && response.data.price) {
        const price = parseFloat(response.data.price);
        if (fiatCurrency !== 'USD') {
          // Convert to requested fiat
          const usdRate = await this.getUSDRate(fiatCurrency);
          return price * usdRate;
        }
        return price;
      }

      throw new Error('Invalid response from Binance');
    } catch (error) {
      logger.error('Binance API error:', error.message);
      throw error;
    }
  }

  async fetchFromCoinMarketCap(coinSymbol, fiatCurrency = 'USD') {
    try {
      const apiKey = process.env.COINMARKETCAP_API_KEY;
      if (!apiKey) {
        throw new Error('CoinMarketCap API key not configured');
      }

      const response = await axios.get('https://pro-api.coinmarketcap.com/v1/cryptocurrency/quotes/latest', {
        params: {
          symbol: coinSymbol,
          convert: fiatCurrency
        },
        headers: {
          'X-CMC_PRO_API_KEY': apiKey,
          'Accept': 'application/json'
        },
        timeout: EXCHANGE.API_TIMEOUT
      });

      if (response.data && response.data.data && response.data.data[coinSymbol]) {
        const quote = response.data.data[coinSymbol].quote[fiatCurrency];
        if (quote && quote.price) {
          return quote.price;
        }
      }

      throw new Error('Invalid response from CoinMarketCap');
    } catch (error) {
      logger.error('CoinMarketCap API error:', error.message);
      throw error;
    }
  }

  async fetchFromKraken(coinSymbol, fiatCurrency = 'USD') {
    try {
      // Map coin symbols to Kraken pairs
      const pairMap = {
        BTC: 'XBTUSD',
        ETH: 'ETHUSD',
        USDT: 'USDTUSD',
        USDC: 'USDCUSD',
        XRP: 'XRPUSD',
        LTC: 'LTCUSD',
        AVAX: 'AVAXUSD',
        MATIC: 'MATICUSD',
        ADA: 'ADAUSD',
        DOT: 'DOTUSD',
        SOL: 'SOLUSD',
        DOGE: 'XDGUSD'
      };

      let pair = pairMap[coinSymbol];
      if (!pair) {
        pair = `${coinSymbol}USD`;
      }

      const response = await axios.get('https://api.kraken.com/0/public/Ticker', {
        params: { pair },
        timeout: EXCHANGE.API_TIMEOUT
      });

      if (response.data && response.data.result) {
        const result = response.data.result[pair];
        if (result && result.c && result.c[0]) {
          const price = parseFloat(result.c[0]);
          if (fiatCurrency !== 'USD') {
            const usdRate = await this.getUSDRate(fiatCurrency);
            return price * usdRate;
          }
          return price;
        }
      }

      throw new Error('Invalid response from Kraken');
    } catch (error) {
      logger.error('Kraken API error:', error.message);
      throw error;
    }
  }

  async getUSDRate(fiatCurrency) {
    try {
      // Get USD exchange rate
      const response = await axios.get(
        `https://api.exchangerate-api.com/v4/latest/USD`,
        { timeout: EXCHANGE.API_TIMEOUT }
      );

      if (response.data && response.data.rates) {
        return 1 / response.data.rates[fiatCurrency];
      }

      // Fallback to free currency API
      const fallbackResponse = await axios.get(
        `https://api.frankfurter.app/latest?from=USD&to=${fiatCurrency}`,
        { timeout: EXCHANGE.API_TIMEOUT }
      );

      if (fallbackResponse.data && fallbackResponse.data.rates) {
        return 1 / fallbackResponse.data.rates[fiatCurrency];
      }

      throw new Error('Failed to get USD rate');
    } catch (error) {
      logger.error('Failed to get USD rate:', error);
      return 1; // Default to 1:1
    }
  }

  async getMultiplePrices(coinSymbols, fiatCurrency = 'USD') {
    const prices = {};
    
    for (const coin of coinSymbols) {
      try {
        prices[coin] = await this.getPrice(coin, fiatCurrency);
      } catch (error) {
        prices[coin] = null;
        logger.error(`Failed to get price for ${coin}:`, error);
      }
    }

    return prices;
  }

  async getHistoricalPrice(coinSymbol, days = 1, fiatCurrency = 'USD') {
    try {
      const coinMap = {
        BTC: 'bitcoin',
        ETH: 'ethereum',
        USDT: 'tether',
        USDC: 'usd-coin',
        BNB: 'binancecoin',
        SOL: 'solana',
        XRP: 'ripple'
      };

      const coinId = coinMap[coinSymbol];
      if (!coinId) {
        throw new Error(`Historical price not supported for ${coinSymbol}`);
      }

      const response = await axios.get(
        `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart`,
        {
          params: {
            vs_currency: fiatCurrency.toLowerCase(),
            days: days
          },
          timeout: EXCHANGE.API_TIMEOUT
        }
      );

      if (response.data && response.data.prices) {
        return response.data.prices.map(([timestamp, price]) => ({
          timestamp: new Date(timestamp),
          price
        }));
      }

      throw new Error('Invalid response from CoinGecko');
    } catch (error) {
      logger.error(`Failed to get historical price for ${coinSymbol}:`, error);
      throw error;
    }
  }

  async getMarketData(coinSymbol, fiatCurrency = 'USD') {
    try {
      const coinMap = {
        BTC: 'bitcoin',
        ETH: 'ethereum',
        USDT: 'tether',
        USDC: 'usd-coin',
        BNB: 'binancecoin',
        SOL: 'solana',
        XRP: 'ripple',
        AVAX: 'avalanche-2',
        LTC: 'litecoin',
        TRX: 'tron',
        LINK: 'chainlink'
      };

      const coinId = coinMap[coinSymbol];
      if (!coinId) {
        throw new Error(`Market data not supported for ${coinSymbol}`);
      }

      const response = await axios.get(
        `https://api.coingecko.com/api/v3/coins/${coinId}`,
        {
          params: {
            localization: false,
            tickers: false,
            market_data: true,
            community_data: false,
            developer_data: false
          },
          timeout: EXCHANGE.API_TIMEOUT
        }
      );

      if (response.data && response.data.market_data) {
        const data = response.data.market_data;
        return {
          price: data.current_price[fiatCurrency.toLowerCase()],
          marketCap: data.market_cap[fiatCurrency.toLowerCase()],
          volume24h: data.total_volume[fiatCurrency.toLowerCase()],
          high24h: data.high_24h[fiatCurrency.toLowerCase()],
          low24h: data.low_24h[fiatCurrency.toLowerCase()],
          priceChange24h: data.price_change_24h,
          priceChangePercentage24h: data.price_change_percentage_24h,
          circulatingSupply: data.circulating_supply,
          totalSupply: data.total_supply,
          maxSupply: data.max_supply
        };
      }

      throw new Error('Invalid response from CoinGecko');
    } catch (error) {
      logger.error(`Failed to get market data for ${coinSymbol}:`, error);
      throw error;
    }
  }

  async getSupportedCurrencies() {
    const currencies = [];
    
    for (const coin of EXCHANGE.DEFAULT_CRYPTO_CURRENCIES) {
      try {
        const price = await this.getPrice(coin, 'USD', true);
        if (price) {
          currencies.push({
            symbol: coin,
            name: BLOCKCHAIN[coin]?.name || coin,
            price: price
          });
        }
      } catch (error) {
        logger.error(`Failed to get price for ${coin}:`, error);
      }
    }

    return currencies;
  }

  // Price calculation utilities
  calculateCryptoAmount(fiatAmount, price) {
    if (!price || price <= 0) {
      throw new Error('Invalid price for calculation');
    }
    return fiatAmount / price;
  }

  calculateFiatAmount(cryptoAmount, price) {
    if (!price || price <= 0) {
      throw new Error('Invalid price for calculation');
    }
    return cryptoAmount * price;
  }

  async getPriceWithLock(coinSymbol, fiatAmount, fiatCurrency = 'USD') {
    try {
      // Get current price
      const price = await this.getPrice(coinSymbol, fiatCurrency);
      if (!price) {
        throw new Error(`Unable to get price for ${coinSymbol}`);
      }

      // Calculate crypto amount
      const cryptoAmount = this.calculateCryptoAmount(fiatAmount, price);
      
      // Apply buffer for price volatility (1.2x)
      const buffer = parseFloat(process.env.MIN_LIQUIDITY_BUFFER) || 1.2;
      const requiredAmount = cryptoAmount * buffer;

      return {
        price,
        cryptoAmount,
        requiredAmount,
        fiatAmount,
        fiatCurrency,
        coinSymbol,
        lockedAt: new Date(),
        expiresAt: new Date(Date.now() + (parseInt(process.env.RATE_LOCK_DURATION) || 600) * 1000)
      };
    } catch (error) {
      logger.error(`Error calculating price lock for ${coinSymbol}:`, error);
      throw error;
    }
  }

  // Cache management
  clearCache() {
    this.cache.flushAll();
    this.priceCache = {};
    this.lastUpdate = {};
    logger.info('Exchange cache cleared');
  }

  getCacheStats() {
    return {
      keys: this.cache.keys(),
      size: this.cache.getStats().keys,
      hits: this.cache.getStats().hits,
      misses: this.cache.getStats().misses,
      ksize: this.cache.getStats().ksize,
      vsize: this.cache.getStats().vsize
    };
  }

  async stop() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
    logger.info('Exchange service stopped');
  }

  // Health check
  async healthCheck() {
    try {
      const testCoin = 'BTC';
      const price = await this.getPrice(testCoin, 'USD', true);
      
      return {
        healthy: true,
        price: price,
        timestamp: new Date().toISOString(),
        provider: this.activeProvider,
        cacheSize: this.cache.getStats().keys
      };
    } catch (error) {
      return {
        healthy: false,
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }
}

// Singleton instance
const exchangeService = new ExchangeService();

module.exports = exchangeService;