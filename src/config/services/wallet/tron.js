const TronWeb = require('tronweb');
const BaseWallet = require('./base');

class TRONWallet extends BaseWallet {
  constructor(config) {
    super(config);
    this.rpcUrl = config.rpcUrl || 'https://api.trongrid.io';
    this.tronWeb = new TronWeb({
      fullHost: this.rpcUrl,
      privateKey: this.privateKey
    });
    this.address = this.tronWeb.address.fromPrivateKey(this.privateKey);
  }

  async getBalance() {
    try {
      const balance = await this.tronWeb.trx.getBalance(this.address);
      return balance / 1000000;
    } catch (error) {
      this.logError(error);
      throw error;
    }
  }

  async getEstimatedFee() {
    return {
      energy: 0,
      bandwidth: 0,
      trxFee: 0.1
    };
  }

  async send(toAddress, amountTRX, options = {}) {
    try {
      this.log(`Sending ${amountTRX} TRX to ${toAddress}`);
      this.validateAddress(toAddress);

      const balance = await this.getBalance();
      if (balance < amountTRX) {
        throw new Error(`Insufficient balance: ${balance} TRX available, ${amountTRX} TRX needed`);
      }

      const result = await this.tronWeb.transactionBuilder.sendTrx(
        toAddress,
        amountTRX * 1000000,
        this.address
      );

      const signedTx = await this.tronWeb.trx.sign(result);
      const broadcast = await this.tronWeb.trx.sendRawTransaction(signedTx);

      return {
        txId: broadcast.txid,
        fromAddress: this.address,
        toAddress,
        amount: amountTRX,
        explorerUrl: `https://tronscan.org/#/transaction/${broadcast.txid}`
      };

    } catch (error) {
      this.logError(error, { toAddress, amount: amountTRX });
      throw error;
    }
  }

  async getTransaction(txHash) {
    try {
      const tx = await this.tronWeb.trx.getTransactionInfo(txHash);
      if (!tx) {
        throw new Error('Transaction not found');
      }
      return tx;
    } catch {
      throw new Error(`Transaction not found: ${txHash}`);
    }
  }

  async getTransactionStatus(txHash) {
    try {
      const tx = await this.getTransaction(txHash);
      return {
        confirmed: tx.receipt.result === 'SUCCESS',
        confirmations: tx.blockNumber ? 1 : 0,
        status: tx.receipt.result || 'unknown'
      };
    } catch {
      return { confirmed: false, confirmations: 0 };
    }
  }

  validateAddress(address) {
    try {
      return this.tronWeb.isAddress(address);
    } catch {
      throw new Error(`Invalid TRON address: ${address}`);
    }
  }

  async getDepositAddress(options = {}) {
    return {
      address: this.address,
      network: 'tron',
      memo: options.memo || null
    };
  }
}

module.exports = TRONWallet;