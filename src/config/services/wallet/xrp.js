const { RippleAPI } = require('ripple-lib');
const BaseWallet = require('./base');

class XRPWallet extends BaseWallet {
  constructor(config) {
    super(config);
    this.server = config.server || 'wss://s1.ripple.com';
    this.api = new RippleAPI({ server: this.server });
    this.address = config.address;
  }

  async connect() {
    if (!this.api.isConnected()) {
      await this.api.connect();
    }
  }

  async disconnect() {
    if (this.api.isConnected()) {
      await this.api.disconnect();
    }
  }

  async getBalance() {
    try {
      await this.connect();
      const accountInfo = await this.api.getAccountInfo(this.address);
      return accountInfo.xrpBalance / 1000000;
    } catch (error) {
      this.logError(error);
      throw error;
    } finally {
      await this.disconnect();
    }
  }

  async getEstimatedFee() {
    return {
      fee: 0.000012,
      drops: '12'
    };
  }

  async send(toAddress, amountXRP, options = {}) {
    try {
      this.log(`Sending ${amountXRP} XRP to ${toAddress}`);
      this.validateAddress(toAddress);

      await this.connect();

      const balance = await this.getBalance();
      if (balance < amountXRP) {
        throw new Error(`Insufficient balance: ${balance} XRP available, ${amountXRP} XRP needed`);
      }

      const wallet = this.api.deriveWallet(this.privateKey);
      const amountDrops = Math.round(amountXRP * 1000000);

      const prepared = await this.api.prepareTransaction({
        TransactionType: 'Payment',
        Account: wallet.classicAddress,
        Destination: toAddress,
        Amount: amountDrops.toString()
      });

      const signed = this.api.sign(prepared.txJSON, wallet.privateKey);
      const result = await this.api.submit(signed.signedTransaction);

      return {
        txId: result.result.tx_json.hash,
        fromAddress: this.address,
        toAddress,
        amount: amountXRP,
        explorerUrl: `https://xrpscan.com/tx/${result.result.tx_json.hash}`
      };

    } catch (error) {
      this.logError(error, { toAddress, amount: amountXRP });
      throw error;
    } finally {
      await this.disconnect();
    }
  }

  async getTransaction(txHash) {
    try {
      await this.connect();
      const tx = await this.api.getTransaction(txHash);
      return tx;
    } catch {
      throw new Error(`Transaction not found: ${txHash}`);
    } finally {
      await this.disconnect();
    }
  }

  async getTransactionStatus(txHash) {
    try {
      const tx = await this.getTransaction(txHash);
      return {
        confirmed: tx.outcome.result === 'tesSUCCESS',
        confirmations: tx.ledger_index ? 1 : 0,
        status: tx.outcome.result
      };
    } catch {
      return { confirmed: false, confirmations: 0 };
    }
  }

  validateAddress(address) {
    try {
      const isValid = /^r[1-9A-HJ-NP-Za-km-z]{25,34}$/.test(address);
      if (!isValid) throw new Error('Invalid XRP address');
      return true;
    } catch {
      throw new Error(`Invalid XRP address: ${address}`);
    }
  }

  async getDepositAddress(options = {}) {
    return {
      address: this.address,
      network: 'ripple',
      memo: options.memo || null
    };
  }
}

module.exports = XRPWallet;