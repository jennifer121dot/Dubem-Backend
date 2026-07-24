const { Connection, PublicKey, LAMPORTS_PER_SOL, Keypair, SystemProgram, Transaction } = require('@solana/web3.js');
const BaseWallet = require('./base');

class SOLWallet extends BaseWallet {
  constructor(config) {
    super(config);
    this.rpcUrl = config.rpcUrl || 'https://api.mainnet-beta.solana.com';
    this.connection = new Connection(this.rpcUrl);
    this.keypair = Keypair.fromSecretKey(Buffer.from(this.privateKey, 'hex'));
    this.address = this.keypair.publicKey.toString();
  }

  async getBalance() {
    try {
      const balance = await this.connection.getBalance(this.keypair.publicKey);
      return balance / LAMPORTS_PER_SOL;
    } catch (error) {
      this.logError(error);
      throw error;
    }
  }

  async getEstimatedFee() {
    try {
      const fee = await this.connection.getMinimumBalanceForRentExemption(0);
      return fee / LAMPORTS_PER_SOL;
    } catch {
      return 0.000005; // Default fee
    }
  }

  async send(toAddress, amountSOL, options = {}) {
    try {
      this.log(`Sending ${amountSOL} SOL to ${toAddress}`);
      this.validateAddress(toAddress);

      const balance = await this.getBalance();
      if (balance < amountSOL) {
        throw new Error(`Insufficient balance: ${balance} SOL available, ${amountSOL} SOL needed`);
      }

      const toPublicKey = new PublicKey(toAddress);
      const lamports = Math.round(amountSOL * LAMPORTS_PER_SOL);

      const transaction = new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: this.keypair.publicKey,
          toPubkey: toPublicKey,
          lamports: lamports
        })
      );

      const { blockhash } = await this.connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = this.keypair.publicKey;

      const signature = await this.connection.sendTransaction(transaction, [this.keypair], {
        preflightCommitment: options.preflightCommitment || 'confirmed'
      });

      if (options.waitForConfirmation !== false) {
        await this.connection.confirmTransaction(signature);
      }

      return {
        txId: signature,
        fromAddress: this.address,
        toAddress,
        amount: amountSOL,
        explorerUrl: `https://solscan.io/tx/${signature}`
      };

    } catch (error) {
      this.logError(error, { toAddress, amount: amountSOL });
      throw error;
    }
  }

  async getTransaction(txHash) {
    try {
      const tx = await this.connection.getTransaction(txHash);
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
      const status = await this.connection.getSignatureStatus(txHash);
      if (!status || !status.value) {
        return { confirmed: false, confirmations: 0 };
      }

      const confirmations = status.value.confirmations || 0;
      return {
        confirmed: status.value.confirmationStatus === 'confirmed' || 
                  status.value.confirmationStatus === 'finalized',
        confirmations,
        status: status.value.confirmationStatus || 'unknown'
      };
    } catch {
      return { confirmed: false, confirmations: 0 };
    }
  }

  validateAddress(address) {
    try {
      new PublicKey(address);
      return true;
    } catch {
      throw new Error(`Invalid Solana address: ${address}`);
    }
  }

  async getDepositAddress(options = {}) {
    return {
      address: this.address,
      network: 'solana',
      memo: options.memo || null
    };
  }
}

module.exports = SOLWallet;