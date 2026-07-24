const BTCWallet = require('./btc');
const ETHWallet = require('./eth');
const SOLWallet = require('./sol');
const TRONWallet = require('./tron');
const XRPWallet = require('./xrp');
const LTCWallet = require('./ltc');
const AVAXWallet = require('./avax');
const ERC20Wallet = require('./erc20');
const logger = require('../../config/logger');

class WalletService {
  constructor() {
    this.wallets = new Map();
    this.initializeWallets();
  }

  initializeWallets() {
    try {
      // Initialize supported wallets
      const walletConfigs = {
        BTC: { coinSymbol: 'BTC', network: 'mainnet', ...this.getWalletConfig('BTC') },
        ETH: { coinSymbol: 'ETH', network: 'mainnet', ...this.getWalletConfig('ETH') },
        SOL: { coinSymbol: 'SOL', network: 'mainnet', ...this.getWalletConfig('SOL') },
        TRX: { coinSymbol: 'TRX', network: 'mainnet', ...this.getWalletConfig('TRX') },
        XRP: { coinSymbol: 'XRP', network: 'mainnet', ...this.getWalletConfig('XRP') },
        LTC: { coinSymbol: 'LTC', network: 'mainnet', ...this.getWalletConfig('LTC') },
        AVAX: { coinSymbol: 'AVAX', network: 'mainnet', ...this.getWalletConfig('AVAX') },
        USDT_ERC20: { coinSymbol: 'USDT', network: 'ERC20', ...this.getWalletConfig('USDT_ERC20') },
        USDC_ERC20: { coinSymbol: 'USDC', network: 'ERC20', ...this.getWalletConfig('USDC_ERC20') },
        USDT_TRC20: { coinSymbol: 'USDT', network: 'TRC20', ...this.getWalletConfig('USDT_TRC20') },
        USDC_SOL: { coinSymbol: 'USDC', network: 'SOL', ...this.getWalletConfig('USDC_SOL') }
      };

      // Initialize BTC
      if (walletConfigs.BTC) {
        this.wallets.set('BTC', new BTCWallet(walletConfigs.BTC));
      }

      // Initialize ETH
      if (walletConfigs.ETH) {
        this.wallets.set('ETH', new ETHWallet(walletConfigs.ETH));
      }

      // Initialize SOL
      if (walletConfigs.SOL) {
        this.wallets.set('SOL', new SOLWallet(walletConfigs.SOL));
      }

      // Initialize TRX
      if (walletConfigs.TRX) {
        this.wallets.set('TRX', new TRONWallet(walletConfigs.TRX));
      }

      // Initialize XRP
      if (walletConfigs.XRP) {
        this.wallets.set('XRP', new XRPWallet(walletConfigs.XRP));
      }

      // Initialize LTC
      if (walletConfigs.LTC) {
        this.wallets.set('LTC', new LTCWallet(walletConfigs.LTC));
      }

      // Initialize AVAX
      if (walletConfigs.AVAX) {
        this.wallets.set('AVAX', new AVAXWallet(walletConfigs.AVAX));
      }

      // Initialize ERC20 tokens
      if (walletConfigs.USDT_ERC20) {
        this.wallets.set('USDT_ERC20', new ERC20Wallet(walletConfigs.USDT_ERC20));
      }
      if (walletConfigs.USDC_ERC20) {
        this.wallets.set('USDC_ERC20', new ERC20Wallet(walletConfigs.USDC_ERC20));
      }

      // Initialize TRC20 tokens
      if (walletConfigs.USDT_TRC20) {
        // USDT on TRON
      }

      // Initialize SPL tokens
      if (walletConfigs.USDC_SOL) {
        // USDC on Solana
      }

      logger.info(`✅ Initialized ${this.wallets.size} wallets`);
    } catch (error) {
      logger.error('Failed to initialize wallets:', error);
      throw error;
    }
  }

  getWalletConfig(coin) {
    const configs = {
      BTC: {
        address: process.env.BTC_ADDRESS,
        encryptedPrivateKey: process.env.BTC_ENCRYPTED_PRIVATE_KEY,
        mempoolApi: process.env.BTC_MEMPOOL_API || 'https://mempool.space/api'
      },
      ETH: {
        address: process.env.ETH_ADDRESS,
        encryptedPrivateKey: process.env.ETH_ENCRYPTED_PRIVATE_KEY,
        rpcUrl: process.env.ETH_RPC_URL || 'https://mainnet.infura.io/v3/INFURA_KEY'
      },
      SOL: {
        address: process.env.SOL_ADDRESS,
        encryptedPrivateKey: process.env.SOL_ENCRYPTED_PRIVATE_KEY,
        rpcUrl: process.env.SOL_RPC_URL || 'https://api.mainnet-beta.solana.com'
      },
      TRX: {
        address: process.env.TRX_ADDRESS,
        encryptedPrivateKey: process.env.TRX_ENCRYPTED_PRIVATE_KEY,
        rpcUrl: process.env.TRX_RPC_URL || 'https://api.trongrid.io'
      },
      XRP: {
        address: process.env.XRP_ADDRESS,
        encryptedPrivateKey: process.env.XRP_ENCRYPTED_PRIVATE_KEY,
        server: process.env.XRP_SERVER || 'wss://s1.ripple.com'
      },
      LTC: {
        address: process.env.LTC_ADDRESS,
        encryptedPrivateKey: process.env.LTC_ENCRYPTED_PRIVATE_KEY,
        network: 'mainnet'
      },
      AVAX: {
        address: process.env.AVAX_ADDRESS,
        encryptedPrivateKey: process.env.AVAX_ENCRYPTED_PRIVATE_KEY,
        rpcUrl: process.env.AVAX_RPC_URL || 'https://api.avax.network/ext/bc/C/rpc'
      },
      USDT_ERC20: {
        address: process.env.ETH_ADDRESS,
        encryptedPrivateKey: process.env.ETH_ENCRYPTED_PRIVATE_KEY,
        tokenAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
        decimals: 6,
        rpcUrl: process.env.ETH_RPC_URL || 'https://mainnet.infura.io/v3/INFURA_KEY'
      },
      USDC_ERC20: {
        address: process.env.ETH_ADDRESS,
        encryptedPrivateKey: process.env.ETH_ENCRYPTED_PRIVATE_KEY,
        tokenAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        decimals: 6,
        rpcUrl: process.env.ETH_RPC_URL || 'https://mainnet.infura.io/v3/INFURA_KEY'
      }
    };

    return configs[coin] || {};
  }

  async send(coinSymbol, toAddress, amount, options = {}) {
    const wallet = this.getWallet(coinSymbol, options.network);
    if (!wallet) {
      throw new Error(`Unsupported currency: ${coinSymbol}`);
    }

    try {
      // Pre-flight checks
      await this.checkBalance(coinSymbol, amount, options.network);
      
      // Send transaction
      const result = await wallet.send(toAddress, amount, options);
      
      // Log transaction
      await this.logTransaction(coinSymbol, result);
      
      return result;
    } catch (error) {
      logger.error(`Wallet send failed for ${coinSymbol}:`, error);
      throw new Error(`Wallet send failed: ${error.message}`);
    }
  }

  async getBalance(coinSymbol, network = null) {
    const wallet = this.getWallet(coinSymbol, network);
    if (!wallet) {
      throw new Error(`Unsupported currency: ${coinSymbol}`);
    }
    return await wallet.getBalance();
  }

  async getDepositAddress(coinSymbol, options = {}) {
    const wallet = this.getWallet(coinSymbol, options.network);
    if (!wallet) {
      throw new Error(`Unsupported currency: ${coinSymbol}`);
    }
    return await wallet.getDepositAddress(options);
  }

  async getTransaction(coinSymbol, txHash) {
    const wallet = this.getWallet(coinSymbol);
    if (!wallet) {
      throw new Error(`Unsupported currency: ${coinSymbol}`);
    }
    return await wallet.getTransaction(txHash);
  }

  async getTransactionStatus(coinSymbol, txHash) {
    const wallet = this.getWallet(coinSymbol);
    if (!wallet) {
      throw new Error(`Unsupported currency: ${coinSymbol}`);
    }
    return await wallet.getTransactionStatus(txHash);
  }

  getWallet(coinSymbol, network = null) {
    // Handle ERC20 tokens
    if (coinSymbol === 'USDT' && network === 'ERC20') {
      return this.wallets.get('USDT_ERC20');
    }
    if (coinSymbol === 'USDC' && network === 'ERC20') {
      return this.wallets.get('USDC_ERC20');
    }
    if (coinSymbol === 'USDT' && network === 'TRC20') {
      return this.wallets.get('USDT_TRC20');
    }
    
    // Direct wallet lookup
    return this.wallets.get(coinSymbol);
  }

  async checkBalance(coinSymbol, amount, network = null) {
    const balance = await this.getBalance(coinSymbol, network);
    if (balance < amount) {
      throw new Error(
        `Insufficient balance: ${balance} ${coinSymbol} available, ${amount} ${coinSymbol} needed`
      );
    }
    return true;
  }

  async logTransaction(coinSymbol, result) {
    logger.info(`Transaction sent for ${coinSymbol}`, {
      coin: coinSymbol,
      txId: result.txId,
      amount: result.amount,
      from: result.fromAddress,
      to: result.toAddress
    });
  }

  async getSupportedCoins() {
    const coins = [];
    for (const [key, wallet] of this.wallets) {
      coins.push({
        symbol: wallet.coinSymbol || key,
        network: wallet.network || null,
        name: wallet.name || key
      });
    }
    return coins;
  }

  async validateAddress(coinSymbol, address, network = null) {
    const wallet = this.getWallet(coinSymbol, network);
    if (!wallet) {
      throw new Error(`Unsupported currency: ${coinSymbol}`);
    }
    return wallet.validateAddress(address);
  }
}

module.exports = new WalletService();