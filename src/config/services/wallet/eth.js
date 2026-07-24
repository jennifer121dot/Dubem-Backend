const { ethers } = require('ethers');
const BaseWallet = require('./base');

class ETHWallet extends BaseWallet {
  constructor(config) {
    super(config);
    this.rpcUrl = config.rpcUrl || 'https://mainnet.infura.io/v3/your_infura_key';
    this.provider = new ethers.JsonRpcProvider(this.rpcUrl);
    this.wallet = new ethers.Wallet(this.privateKey, this.provider);
  }

  async getBalance() {
    try {
      const balance = await this.provider.getBalance(this.address);
      return parseFloat(ethers.formatEther(balance));
    } catch (error) {
      this.logError(error);
      throw error;
    }
  }

  async getEstimatedFee() {
    try {
      const feeData = await this.provider.getFeeData();
      return {
        gasPrice: feeData.gasPrice || feeData.gasPrice,
        maxFeePerGas: feeData.maxFeePerGas || null,
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || null
      };
    } catch (error) {
      this.logError(error);
      return {
        gasPrice: ethers.parseUnits('20', 'gwei'),
        maxFeePerGas: null,
        maxPriorityFeePerGas: null
      };
    }
  }

  async send(toAddress, amountETH, options = {}) {
    try {
      this.log(`Sending ${amountETH} ETH to ${toAddress}`);
      this.validateAddress(toAddress);

      const balance = await this.getBalance();
      if (balance < amountETH) {
        throw new Error(`Insufficient balance: ${balance} ETH available, ${amountETH} ETH needed`);
      }

      const feeData = await this.getEstimatedFee();
      const tx = {
        to: toAddress,
        value: ethers.parseEther(amountETH.toString()),
        gasLimit: 21000
      };

      if (options.gasPrice) {
        tx.gasPrice = ethers.parseUnits(options.gasPrice.toString(), 'gwei');
      } else if (feeData.maxFeePerGas) {
        tx.maxFeePerGas = feeData.maxFeePerGas;
        tx.maxPriorityFeePerGas = feeData.maxPriorityFeePerGas || ethers.parseUnits('2', 'gwei');
      } else {
        tx.gasPrice = feeData.gasPrice;
      }

      const response = await this.wallet.sendTransaction(tx);
      await response.wait();

      const receipt = await this.provider.getTransactionReceipt(response.hash);
      const fee = receipt ? receipt.gasUsed * receipt.gasPrice : null;

      return {
        txId: response.hash,
        fromAddress: this.address,
        toAddress,
        amount: amountETH,
        fee: fee ? parseFloat(ethers.formatEther(fee)) : null,
        gasUsed: receipt ? receipt.gasUsed.toString() : null,
        gasPrice: receipt ? receipt.gasPrice.toString() : null,
        explorerUrl: `https://etherscan.io/tx/${response.hash}`
      };

    } catch (error) {
      this.logError(error, { toAddress, amount: amountETH });
      throw error;
    }
  }

  async getTransaction(txHash) {
    try {
      const tx = await this.provider.getTransaction(txHash);
      if (!tx) {
        throw new Error('Transaction not found');
      }
      return tx;
    } catch (error) {
      throw new Error(`Transaction not found: ${txHash}`);
    }
  }

  async getTransactionStatus(txHash) {
    try {
      const receipt = await this.provider.getTransactionReceipt(txHash);
      if (!receipt) {
        return { confirmed: false, confirmations: 0 };
      }

      const currentBlock = await this.provider.getBlockNumber();
      const confirmations = currentBlock - receipt.blockNumber;

      return {
        confirmed: confirmations >= this.minConfirmations,
        confirmations,
        blockNumber: receipt.blockNumber,
        blockHash: receipt.blockHash,
        status: receipt.status === 1 ? 'success' : 'failed'
      };
    } catch {
      return { confirmed: false, confirmations: 0 };
    }
  }

  validateAddress(address) {
    try {
      return ethers.isAddress(address);
    } catch {
      throw new Error(`Invalid Ethereum address: ${address}`);
    }
  }

  async getDepositAddress(options = {}) {
    return {
      address: this.address,
      network: 'ethereum',
      memo: options.memo || null
    };
  }
}

module.exports = ETHWallet;