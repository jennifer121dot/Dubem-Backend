const axios = require('axios');
const bitcoin = require('bitcoinjs-lib');
const { ECPairFactory } = require('ecpair');
const ecc = require('tiny-secp256k1');
const BaseWallet = require('./base');

const ECPair = ECPairFactory(ecc);

class LTCWallet extends BaseWallet {
  constructor(config) {
    super(config);
    
    // Litecoin network configuration
    this.network = {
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
    
    this.apiUrl = config.apiUrl || 'https://litecoin.nownodes.io/api/v2';
    this.mempoolApi = config.mempoolApi || 'https://mempool.space/litecoin/api';
    this.blockchairApi = config.blockchairApi || 'https://api.blockchair.com/litecoin';
    
    // Create key pair from WIF
    this.keyPair = ECPair.fromWIF(this.privateKey, this.network);
    this.address = config.address || this.getAddressFromKeyPair();
  }

  getAddressFromKeyPair() {
    const { address } = bitcoin.payments.p2pkh({
      pubkey: this.keyPair.publicKey,
      network: this.network
    });
    return address;
  }

  async getBalance() {
    try {
      // Try Blockchair first
      const response = await axios.get(
        `${this.blockchairApi}/dashboards/address/${this.address}`
      );
      
      const data = response.data.data[this.address];
      if (data && data.address && data.address.balance) {
        return data.address.balance / 100000000;
      }
      
      // Fallback to mempool
      const mempoolResponse = await axios.get(
        `${this.mempoolApi}/address/${this.address}`
      );
      const balance = mempoolResponse.data.chain_stats.funded_txo_sum / 100000000;
      return balance;
      
    } catch (error) {
      this.logError(error);
      // Try alternate API
      try {
        const response = await axios.get(
          `https://chain.api.btc.com/v3/address/${this.address}`
        );
        if (response.data.data && response.data.data.balance) {
          return response.data.data.balance / 100000000;
        }
      } catch (fallbackError) {
        this.logError(fallbackError);
      }
      throw error;
    }
  }

  async getUtxos() {
    try {
      // Try Blockchair first
      const response = await axios.get(
        `${this.blockchairApi}/dashboards/address/${this.address}?transaction_details=true`
      );
      
      const data = response.data.data[this.address];
      if (data && data.utxo) {
        return data.utxo.map(utxo => ({
          txid: utxo.transaction_hash,
          vout: utxo.index,
          value: utxo.value,
          scriptpubkey: utxo.script_hex
        }));
      }
      
      // Fallback to mempool
      const mempoolResponse = await axios.get(
        `${this.mempoolApi}/address/${this.address}/utxo`
      );
      return mempoolResponse.data || [];
      
    } catch (error) {
      this.logError(error);
      throw error;
    }
  }

  async getEstimatedFee() {
    try {
      // Try mempool fee recommendations
      const response = await axios.get(
        `${this.mempoolApi}/v1/fees/recommended`
      );
      return {
        fastest: response.data.fastestFee,
        halfHour: response.data.halfHourFee,
        hour: response.data.hourFee,
        minimum: response.data.minimumFee
      };
    } catch (error) {
      this.logError(error);
      // Fallback to default fees
      return {
        fastest: 20,
        halfHour: 15,
        hour: 10,
        minimum: 5
      };
    }
  }

  async send(toAddress, amountLTC, options = {}) {
    try {
      this.log(`Sending ${amountLTC} LTC to ${toAddress}`);
      this.validateAddress(toAddress);

      // Check balance
      const balance = await this.getBalance();
      if (balance < amountLTC) {
        throw new Error(
          `Insufficient balance: ${balance} LTC available, ${amountLTC} LTC needed`
        );
      }

      // Get UTXOs
      const utxos = await this.getUtxos();
      if (utxos.length === 0) {
        throw new Error('No UTXOs found. Please fund your Litecoin wallet.');
      }

      // Calculate amounts
      const litoshisNeeded = Math.round(amountLTC * 100000000);
      const totalAvailable = utxos.reduce((sum, utxo) => sum + utxo.value, 0);

      // Get fee estimate
      const feeEstimate = await this.getEstimatedFee();
      const feeRate = options.feeRate || feeEstimate.halfHour;

      // Estimate fee based on UTXO count
      const estimatedFee = Math.min(25000, Math.round(utxos.length * 2500 + 5000));
      const totalNeeded = litoshisNeeded + estimatedFee;

      if (totalAvailable < totalNeeded) {
        throw new Error(
          `Insufficient funds: ${totalAvailable} litoshis available, ${totalNeeded} litoshis needed ` +
          `(${litoshisNeeded} amount + ${estimatedFee} fee)`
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

      this.log(`Selected ${selectedUTXOs.length} UTXOs, total: ${totalSats} litoshis`);

      // Build PSBT
      const psbt = new bitcoin.Psbt({ network: this.network });

      for (const utxo of selectedUTXOs) {
        try {
          // Try to get transaction hex from mempool
          const txResponse = await axios.get(
            `${this.mempoolApi}/tx/${utxo.txid}/hex`
          );
          const rawTx = txResponse.data;

          psbt.addInput({
            hash: utxo.txid,
            index: utxo.vout,
            nonWitnessUtxo: Buffer.from(rawTx, 'hex'),
            witnessUtxo: {
              script: Buffer.from(utxo.scriptpubkey || utxo.script, 'hex'),
              value: utxo.value
            }
          });
        } catch (error) {
          // Fallback to blockchair
          try {
            const txResponse = await axios.get(
              `${this.blockchairApi}/raw/transaction/${utxo.txid}`
            );
            const rawTx = txResponse.data.data[utxo.txid].raw_transaction;

            psbt.addInput({
              hash: utxo.txid,
              index: utxo.vout,
              nonWitnessUtxo: Buffer.from(rawTx, 'hex'),
              witnessUtxo: {
                script: Buffer.from(utxo.scriptpubkey || utxo.script, 'hex'),
                value: utxo.value
              }
            });
          } catch (fallbackError) {
            throw new Error(`Failed to fetch transaction hex for ${utxo.txid}`);
          }
        }
      }

      // Add output to recipient
      psbt.addOutput({
        address: toAddress,
        value: litoshisNeeded
      });

      // Calculate actual fee and change
      const fee = Math.min(estimatedFee, totalSats - litoshisNeeded - 1000);
      const change = totalSats - litoshisNeeded - fee;

      // Add change output if significant
      if (change > 1000) {
        psbt.addOutput({
          address: this.address,
          value: change
        });
        this.log(`Change: ${change} litoshis sent back to wallet`);
      } else {
        this.log(`No significant change (${change} litoshis)`);
      }

      this.log(`Actual fee: ${fee} litoshis`);

      // Sign inputs
      for (let i = 0; i < selectedUTXOs.length; i++) {
        psbt.signInput(i, this.keyPair);
      }

      psbt.finalizeAllInputs();
      const tx = psbt.extractTransaction();
      const txHex = tx.toHex();

      // Broadcast transaction
      let broadcastResponse;
      try {
        // Try mempool first
        broadcastResponse = await axios.post(
          `${this.mempoolApi}/tx`,
          txHex,
          { 
            headers: { 'Content-Type': 'text/plain' },
            timeout: 30000
          }
        );
      } catch (error) {
        this.log('Mempool broadcast failed, trying alternative...');
        
        try {
          // Try NOWNodes
          broadcastResponse = await axios.post(
            `${this.apiUrl}/send_tx`,
            { tx_hex: txHex },
            {
              headers: {
                'Content-Type': 'application/json',
                'api-key': process.env.NOWNODES_API_KEY || ''
              }
            }
          );
        } catch (fallbackError) {
          // Try Blockchair
          broadcastResponse = await axios.post(
            'https://api.blockchair.com/litecoin/push/transaction',
            { data: txHex },
            {
              headers: { 'Content-Type': 'application/json' }
            }
          );
        }
      }

      const txId = broadcastResponse.data.txid || broadcastResponse.data;

      this.log(`✅ LTC Transaction broadcasted: ${txId}`);

      return {
        txId,
        txHex,
        fromAddress: this.address,
        toAddress,
        amount: amountLTC,
        fee: fee / 100000000, // Convert to LTC
        explorerUrl: `https://blockchair.com/litecoin/transaction/${txId}`,
        mempoolUrl: `https://mempool.space/litecoin/tx/${txId}`
      };

    } catch (error) {
      this.logError(error, { toAddress, amount: amountLTC });
      
      if (error.response) {
        this.log('Broadcast error response:', {
          status: error.response.status,
          data: error.response.data
        });
      }
      
      throw new Error(`LTC send failed: ${error.message}`);
    }
  }

  async getTransaction(txHash) {
    try {
      // Try Blockchair first
      const response = await axios.get(
        `${this.blockchairApi}/dashboards/transaction/${txHash}`
      );
      
      const data = response.data.data[txHash];
      if (data) {
        return {
          txid: txHash,
          ...data.transaction,
          inputs: data.inputs,
          outputs: data.outputs
        };
      }
      
      // Fallback to mempool
      const mempoolResponse = await axios.get(
        `${this.mempoolApi}/tx/${txHash}`
      );
      return mempoolResponse.data;
      
    } catch (error) {
      throw new Error(`Transaction not found: ${txHash}`);
    }
  }

  async getTransactionStatus(txHash) {
    try {
      // Try mempool first
      const response = await axios.get(
        `${this.mempoolApi}/tx/${txHash}/status`
      );
      
      const data = response.data;
      const confirmations = data.confirmations || 0;
      
      return {
        confirmed: confirmations >= this.minConfirmations,
        confirmations,
        blockHeight: data.block_height,
        blockTime: data.block_time
      };
      
    } catch (error) {
      // Fallback to Blockchair
      try {
        const tx = await this.getTransaction(txHash);
        if (tx && tx.block_id) {
          return {
            confirmed: true,
            confirmations: 1,
            blockHeight: tx.block_id,
            blockTime: tx.time
          };
        }
      } catch (fallbackError) {
        this.logError(fallbackError);
      }
      
      return { confirmed: false, confirmations: 0 };
    }
  }

  validateAddress(address) {
    try {
      // Check if address is valid Litecoin address
      const isValid = /^[LM][1-9A-HJ-NP-Za-km-z]{26,33}$/.test(address) || 
                     /^ltc1[0-9a-z]{39,59}$/.test(address);
      
      if (!isValid) {
        throw new Error(`Invalid Litecoin address format: ${address}`);
      }
      
      // Try to convert to script to verify
      bitcoin.address.toOutputScript(address, this.network);
      return true;
      
    } catch (error) {
      throw new Error(`Invalid Litecoin address: ${address}`);
    }
  }

  async getDepositAddress(options = {}) {
    return {
      address: this.address,
      network: 'litecoin',
      memo: options.memo || null,
      format: options.format || 'legacy' // legacy, p2sh, bech32
    };
  }

  async healthCheck() {
    try {
      const balance = await this.getBalance();
      const utxos = await this.getUtxos();
      
      return {
        healthy: true,
        coin: 'LTC',
        address: this.address,
        balance,
        utxoCount: utxos.length,
        network: 'mainnet'
      };
    } catch (error) {
      return {
        healthy: false,
        coin: 'LTC',
        error: error.message
      };
    }
  }

  // Helper method for fee estimation with priority
  async getFeeWithPriority(priority = 'normal') {
    const fees = await this.getEstimatedFee();
    
    const priorityMap = {
      'fastest': fees.fastest,
      'fast': fees.halfHour,
      'normal': fees.hour,
      'slow': fees.minimum
    };
    
    return priorityMap[priority] || fees.hour;
  }

  // Get transaction history
  async getTransactionHistory(limit = 20) {
    try {
      const response = await axios.get(
        `${this.blockchairApi}/dashboards/address/${this.address}?limit=${limit}`
      );
      
      const data = response.data.data[this.address];
      if (data && data.transactions) {
        return data.transactions.map(tx => ({
          txid: tx.transaction_hash,
          amount: tx.value / 100000000,
          fee: tx.fee / 100000000,
          time: tx.time,
          block: tx.block_id,
          confirmations: tx.confirmations || 0
        }));
      }
      
      return [];
    } catch (error) {
      this.logError(error);
      return [];
    }
  }
}

module.exports = LTCWallet;