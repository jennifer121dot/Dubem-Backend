const { ethers } = require('ethers');
const BaseWallet = require('./base');

class ERC20Wallet extends BaseWallet {
  constructor(config) {
    super(config);
    this.tokenAddress = config.tokenAddress;
    this.decimals = config.decimals || 18;
    this.tokenSymbol = config.tokenSymbol || config.coinSymbol;
    this.rpcUrl = config.rpcUrl || 'https://mainnet.infura.io/v3/your_infura_key';
    this.provider = new ethers.JsonRpcProvider(this.rpcUrl);
    this.wallet = new ethers.Wallet(this.privateKey, this.provider);
    this.contract = new ethers.Contract(
      this.tokenAddress,
      ['function balanceOf(address) view returns (uint256)', 'function transfer(address, uint256) returns (bool)'],
      this.wallet
    );
    this.tokenDecimals = config.tokenDecimals || 18;
  }

  async getBalance() {
    try {
      const balance = await this.contract.balanceOf(this.address);
      return parseFloat(ethers.formatUnits(balance, this.decimals));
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
    } catch {
      return {
        gasPrice: ethers.parseUnits('20', 'gwei'),
        maxFeePerGas: null,
        maxPriorityFeePerGas: null
      };
    }
  }

  async send(toAddress, amount, options = {}) {
    try {
      this.log(`Sending ${amount} ${this.tokenSymbol} to ${toAddress}`);
      this.validateAddress(toAddress);

      const balance = await this.getBalance();
      if (balance < amount) {
        throw new Error(`Insufficient balance: ${balance} ${this.tokenSymbol} available, ${amount} ${this.tokenSymbol} needed`);
      }

      const feeData = await this.getEstimatedFee();
      const amountUnits = ethers.parseUnits(amount.toString(), this.decimals);

      const tx = {
        to: this.tokenAddress,
        data: this.contract.interface.encodeFunctionData('transfer', [toAddress, amountUnits]),
        gasLimit: 100000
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
        amount,
        tokenSymbol: this.tokenSymbol,
        fee: fee ? parseFloat(ethers.formatEther(fee)) : null,
        gasUsed: receipt ? receipt.gasUsed.toString() : null,
        gasPrice: receipt ? receipt.gasPrice.toString() : null,
        explorerUrl: `https://etherscan.io/tx/${response.hash}`
      };

    } catch (error) {
      this.logError(error, { toAddress, amount });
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
    } catch {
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
      memo: options.memo || null,
      tokenAddress: this.tokenAddress,
      tokenSymbol: this.tokenSymbol
    };
  }
}

module.exports = ERC20Wallet;