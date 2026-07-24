const axios = require('axios');
const bitcoin = require('bitcoinjs-lib');
const { ECPairFactory } = require('ecpair');
const ecc = require('tiny-secp256k1');
const BaseWallet = require('./base');

const ECPair = ECPairFactory(ecc);

class BTCWallet extends BaseWallet {
  constructor(config) {
    super(config);
    this.network = config.network === 'testnet' 
      ? bitcoin.networks.testnet 
      : bitcoin.networks.bitcoin;
    this.mempoolApi = config.mempoolApi || 'https://mempool.space/api';
    this.blockchainApi = config.blockchainApi || 'https://blockchain.info';
    
    this.keyPair = ECPair.fromWIF(this.privateKey, this.network);
  }

  async getBalance() {
    try {
      const response = await axios.get(
        `${this.mempoolApi}/address/${this.address}`
      );
      const balance = response.data.chain_stats.funded_txo_sum / 100000000;
      return balance;
    } catch (error) {
      const response = await axios.get(
        `${this.blockchainApi}/q/addressbalance/${this.address}`
      );
      return response.data / 100000000;
    }
  }

  async getUtxos() {
    try {
      const response = await axios.get(
        `${this.mempoolApi}/address/${this.address}/utxo`
      );
      return response.data || [];
    } catch (error) {
      const response = await axios.get(
        `${this.blockchainApi}/unspent?active=${this.address}`
      );
      return response.data.unspent_outputs.map(utxo => ({
        txid: utxo.tx_hash,
        vout: utxo.tx_output_n,
        value: utxo.value,
        scriptpubkey: utxo.script
      }));
    }
  }

  async getEstimatedFee() {
    try {
      const response = await axios.get(
        `${this.mempoolApi}/v1/fees/recommended`
      );
      return {
        fastest: response.data.fastestFee,
        halfHour: response.data.halfHourFee,
        hour: response.data.hourFee,
        minimum: response.data.minimumFee
      };
    } catch {
      return {
        fastest: 20,
        halfHour: 15,
        hour: 10,
        minimum: 5
      };
    }
  }

  async send(toAddress, amountBTC, options = {}) {
    try {
      this.log(`Sending ${amountBTC} BTC to ${toAddress}`);
      this.validateAddress(toAddress);

      const balance = await this.getBalance();
      if (balance < amountBTC) {
        throw new Error(`Insufficient balance: ${balance} BTC available, ${amountBTC} BTC needed`);
      }

      const utxos = await this.getUtxos();
      if (utxos.length === 0) {
        throw new Error('No UTXOs found. Please fund your wallet.');
      }

      const satoshisNeeded = Math.round(amountBTC * 100000000);
      const totalAvailable = utxos.reduce((sum, utxo) => sum + utxo.value, 0);
      
      const feeEstimate = await this.getEstimatedFee();
      const feeRate = options.feeRate || feeEstimate.halfHour;
      
      const estimatedFee = Math.min(25000, Math.round(utxos.length * 2500 + 5000));
      const totalNeeded = satoshisNeeded + estimatedFee;

      if (totalAvailable < totalNeeded) {
        throw new Error(
          `Insufficient funds: ${totalAvailable} sats available, ${totalNeeded} sats needed`
        );
      }

      // Select UTXOs
      const selectedUTXOs = [];
      let totalSats = 0;
      
      for (const utxo of utxos) {
        if (totalSats < totalNeeded) {
          selectedUTXOs.push(utxo);
          totalSats += utxo.value;
        }
      }

      // Build PSBT
      const psbt = new bitcoin.Psbt({ network: this.network });
      
      for (const utxo of selectedUTXOs) {
        let rawTx;
        try {
          const response = await axios.get(
            `${this.mempoolApi}/tx/${utxo.txid}/hex`
          );
          rawTx = response.data;
        } catch {
          const response = await axios.get(
            `${this.blockchainApi}/rawtx/${utxo.txid}`
          );
          rawTx = response.data;
        }
        
        psbt.addInput({
          hash: utxo.txid,
          index: utxo.vout,
          nonWitnessUtxo: Buffer.from(rawTx, 'hex'),
          witnessUtxo: {
            script: Buffer.from(utxo.scriptpubkey || utxo.script, 'hex'),
            value: utxo.value
          }
        });
      }

      psbt.addOutput({
        address: toAddress,
        value: satoshisNeeded
      });

      const fee = Math.min(estimatedFee, totalSats - satoshisNeeded - 1000);
      const change = totalSats - satoshisNeeded - fee;

      if (change > 1000) {
        psbt.addOutput({
          address: this.address,
          value: change
        });
      }

      for (let i = 0; i < selectedUTXOs.length; i++) {
        psbt.signInput(i, this.keyPair);
      }

      psbt.finalizeAllInputs();
      const tx = psbt.extractTransaction();
      const txHex = tx.toHex();

      // Broadcast
      let broadcastResponse;
      try {
        broadcastResponse = await axios.post(
          `${this.mempoolApi}/tx`,
          txHex,
          { headers: { 'Content-Type': 'text/plain' } }
        );
      } catch {
        broadcastResponse = await axios.post(
          `${this.blockchainApi}/pushtx`,
          `tx=${txHex}`
        );
      }

      const txId = broadcastResponse.data;
      this.log(`Transaction broadcasted: ${txId}`);

      return {
        txId,
        txHex,
        fromAddress: this.address,
        toAddress,
        amount: amountBTC,
        fee,
        explorerUrl: `https://mempool.space/tx/${txId}`
      };

    } catch (error) {
      this.logError(error, { toAddress, amount: amountBTC });
      throw error;
    }
  }

  async getTransaction(txHash) {
    try {
      const response = await axios.get(
        `${this.mempoolApi}/tx/${txHash}`
      );
      return response.data;
    } catch {
      throw new Error(`Transaction not found: ${txHash}`);
    }
  }

  async getTransactionStatus(txHash) {
    try {
      const tx = await this.getTransaction(txHash);
      const confirmations = tx.status.confirmations || 0;
      
      return {
        confirmed: confirmations >= this.minConfirmations,
        confirmations,
        blockHeight: tx.status.block_height,
        blockTime: tx.status.block_time
      };
    } catch {
      return { confirmed: false, confirmations: 0 };
    }
  }

  validateAddress(address) {
    try {
      bitcoin.address.toOutputScript(address, this.network);
      return true;
    } catch {
      throw new Error(`Invalid Bitcoin address: ${address}`);
    }
  }

  async getDepositAddress(options = {}) {
    return {
      address: this.address,
      network: this.network.name,
      memo: options.memo || null
    };
  }
}

module.exports = BTCWallet;