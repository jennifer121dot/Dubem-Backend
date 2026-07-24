const { ethers } = require('ethers');
const BaseWallet = require('./base');

class AVAXWallet extends BaseWallet {
  constructor(config) {
    super(config);
    this.rpcUrl = config.rpcUrl || 'https://api.avax.network/ext/bc/C/rpc';
    this.chainId = config.chainId || 43114; // Avalanche C-Chain
    this.provider = new ethers.JsonRpcProvider(this.rpcUrl);
    this.wallet = new ethers.Wallet(this.privateKey, this.provider);
    this.address = this.wallet.address;
    
    // Token addresses on Avalanche
    this.tokenAddresses = {
      USDC: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E',
      USDT: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7',
      DAI: '0xd586E7F844cEa2F87f50152665BCbc2C279D8d70',
      LINK: '0x5947BB275c521040051D82396192181b413227A3',
      WBTC: '0x50b7545627a5162F82A992c33b87aDc75187B218',
      WETH: '0x49D5c2BdFfac6CE2BFdB6640F4F80f226bc10bAB'
    };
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

  async getTokenBalance(tokenSymbol) {
    try {
      const tokenAddress = this.tokenAddresses[tokenSymbol];
      if (!tokenAddress) {
        throw new Error(`Token ${tokenSymbol} not supported on Avalanche`);
      }

      const abi = ['function balanceOf(address) view returns (uint256)'];
      const contract = new ethers.Contract(tokenAddress, abi, this.provider);
      const balance = await contract.balanceOf(this.address);
      
      // Different tokens have different decimals
      const decimals = this.getTokenDecimals(tokenSymbol);
      return parseFloat(ethers.formatUnits(balance, decimals));
    } catch (error) {
      this.logError(error);
      throw error;
    }
  }

  getTokenDecimals(tokenSymbol) {
    const decimals = {
      USDC: 6,
      USDT: 6,
      DAI: 18,
      LINK: 18,
      WBTC: 8,
      WETH: 18
    };
    return decimals[tokenSymbol] || 18;
  }

  async getEstimatedFee() {
    try {
      const feeData = await this.provider.getFeeData();
      
      // Avalanche has dynamic fees
      const gasPrice = feeData.gasPrice || ethers.parseUnits('25', 'gwei');
      const maxFeePerGas = feeData.maxFeePerGas || gasPrice;
      const maxPriorityFeePerGas = feeData.maxPriorityFeePerGas || ethers.parseUnits('2', 'gwei');
      
      return {
        gasPrice: gasPrice,
        maxFeePerGas: maxFeePerGas,
        maxPriorityFeePerGas: maxPriorityFeePerGas,
        gasPriceGwei: parseFloat(ethers.formatUnits(gasPrice, 'gwei')),
        maxFeeGwei: parseFloat(ethers.formatUnits(maxFeePerGas, 'gwei'))
      };
    } catch (error) {
      this.logError(error);
      return {
        gasPrice: ethers.parseUnits('25', 'gwei'),
        maxFeePerGas: ethers.parseUnits('25', 'gwei'),
        maxPriorityFeePerGas: ethers.parseUnits('2', 'gwei'),
        gasPriceGwei: 25,
        maxFeeGwei: 25
      };
    }
  }

  async send(toAddress, amountAVAX, options = {}) {
    try {
      this.log(`Sending ${amountAVAX} AVAX to ${toAddress}`);
      this.validateAddress(toAddress);

      // Check balance
      const balance = await this.getBalance();
      if (balance < amountAVAX) {
        throw new Error(
          `Insufficient balance: ${balance} AVAX available, ${amountAVAX} AVAX needed`
        );
      }

      // Get fee data
      const feeData = await this.getEstimatedFee();
      
      // Prepare transaction
      const tx = {
        to: toAddress,
        value: ethers.parseEther(amountAVAX.toString()),
        gasLimit: options.gasLimit || 21000,
        chainId: this.chainId
      };

      // Set gas price
      if (options.gasPrice) {
        tx.gasPrice = ethers.parseUnits(options.gasPrice.toString(), 'gwei');
      } else if (options.maxFeePerGas && options.maxPriorityFeePerGas) {
        tx.maxFeePerGas = ethers.parseUnits(options.maxFeePerGas.toString(), 'gwei');
        tx.maxPriorityFeePerGas = ethers.parseUnits(options.maxPriorityFeePerGas.toString(), 'gwei');
      } else if (feeData.maxFeePerGas) {
        tx.maxFeePerGas = feeData.maxFeePerGas;
        tx.maxPriorityFeePerGas = feeData.maxPriorityFeePerGas;
      } else {
        tx.gasPrice = feeData.gasPrice;
      }

      // Send transaction
      const response = await this.wallet.sendTransaction(tx);
      this.log(`Transaction sent: ${response.hash}`);

      // Wait for confirmation if requested
      if (options.waitForConfirmation !== false) {
        const receipt = await response.wait(1);
        this.log(`Transaction confirmed in block ${receipt.blockNumber}`);
        
        const gasUsed = receipt.gasUsed;
        const effectiveGasPrice = receipt.gasPrice || receipt.effectiveGasPrice;
        const fee = gasUsed * effectiveGasPrice;

        return {
          txId: response.hash,
          fromAddress: this.address,
          toAddress,
          amount: amountAVAX,
          fee: parseFloat(ethers.formatEther(fee)),
          gasUsed: gasUsed.toString(),
          gasPrice: effectiveGasPrice ? parseFloat(ethers.formatUnits(effectiveGasPrice, 'gwei')) : null,
          blockNumber: receipt.blockNumber,
          blockHash: receipt.blockHash,
          status: receipt.status === 1 ? 'success' : 'failed',
          explorerUrl: `https://snowtrace.io/tx/${response.hash}`
        };
      }

      return {
        txId: response.hash,
        fromAddress: this.address,
        toAddress,
        amount: amountAVAX,
        explorerUrl: `https://snowtrace.io/tx/${response.hash}`
      };

    } catch (error) {
      this.logError(error, { toAddress, amount: amountAVAX });
      throw new Error(`AVAX send failed: ${error.message}`);
    }
  }

  async sendToken(tokenSymbol, toAddress, amount, options = {}) {
    try {
      const tokenAddress = this.tokenAddresses[tokenSymbol];
      if (!tokenAddress) {
        throw new Error(`Token ${tokenSymbol} not supported on Avalanche`);
      }

      this.log(`Sending ${amount} ${tokenSymbol} to ${toAddress}`);
      this.validateAddress(toAddress);

      // Check token balance
      const balance = await this.getTokenBalance(tokenSymbol);
      if (balance < amount) {
        throw new Error(
          `Insufficient balance: ${balance} ${tokenSymbol} available, ${amount} ${tokenSymbol} needed`
        );
      }

      const decimals = this.getTokenDecimals(tokenSymbol);
      const amountUnits = ethers.parseUnits(amount.toString(), decimals);

      // Get fee data
      const feeData = await this.getEstimatedFee();

      // Prepare token transfer
      const abi = ['function transfer(address to, uint256 amount) returns (bool)'];
      const contract = new ethers.Contract(tokenAddress, abi, this.wallet);

      const tx = {
        gasLimit: options.gasLimit || 100000,
        chainId: this.chainId
      };

      // Set gas price
      if (options.gasPrice) {
        tx.gasPrice = ethers.parseUnits(options.gasPrice.toString(), 'gwei');
      } else if (options.maxFeePerGas && options.maxPriorityFeePerGas) {
        tx.maxFeePerGas = ethers.parseUnits(options.maxFeePerGas.toString(), 'gwei');
        tx.maxPriorityFeePerGas = ethers.parseUnits(options.maxPriorityFeePerGas.toString(), 'gwei');
      } else if (feeData.maxFeePerGas) {
        tx.maxFeePerGas = feeData.maxFeePerGas;
        tx.maxPriorityFeePerGas = feeData.maxPriorityFeePerGas;
      } else {
        tx.gasPrice = feeData.gasPrice;
      }

      // Send token transaction
      const response = await contract.transfer(toAddress, amountUnits, tx);
      this.log(`Token transaction sent: ${response.hash}`);

      // Wait for confirmation if requested
      if (options.waitForConfirmation !== false) {
        const receipt = await response.wait(1);
        this.log(`Token transaction confirmed in block ${receipt.blockNumber}`);
        
        const gasUsed = receipt.gasUsed;
        const effectiveGasPrice = receipt.gasPrice || receipt.effectiveGasPrice;
        const fee = gasUsed * effectiveGasPrice;

        return {
          txId: response.hash,
          fromAddress: this.address,
          toAddress,
          amount,
          tokenSymbol,
          tokenAddress,
          fee: parseFloat(ethers.formatEther(fee)),
          gasUsed: gasUsed.toString(),
          gasPrice: effectiveGasPrice ? parseFloat(ethers.formatUnits(effectiveGasPrice, 'gwei')) : null,
          blockNumber: receipt.blockNumber,
          blockHash: receipt.blockHash,
          status: receipt.status === 1 ? 'success' : 'failed',
          explorerUrl: `https://snowtrace.io/tx/${response.hash}`
        };
      }

      return {
        txId: response.hash,
        fromAddress: this.address,
        toAddress,
        amount,
        tokenSymbol,
        tokenAddress,
        explorerUrl: `https://snowtrace.io/tx/${response.hash}`
      };

    } catch (error) {
      this.logError(error, { tokenSymbol, toAddress, amount });
      throw new Error(`AVAX token send failed: ${error.message}`);
    }
  }

  async getTransaction(txHash) {
    try {
      const tx = await this.provider.getTransaction(txHash);
      if (!tx) {
        throw new Error('Transaction not found');
      }
      
      const receipt = await this.provider.getTransactionReceipt(txHash);
      
      return {
        ...tx,
        receipt,
        explorerUrl: `https://snowtrace.io/tx/${txHash}`
      };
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
        status: receipt.status === 1 ? 'success' : 'failed',
        gasUsed: receipt.gasUsed.toString(),
        effectiveGasPrice: receipt.effectiveGasPrice ? 
          parseFloat(ethers.formatUnits(receipt.effectiveGasPrice, 'gwei')) : null
      };
    } catch (error) {
      return { confirmed: false, confirmations: 0 };
    }
  }

  validateAddress(address) {
    try {
      // Check if address is valid
      const isValid = ethers.isAddress(address);
      if (!isValid) {
        throw new Error(`Invalid EVM address: ${address}`);
      }
      return true;
    } catch (error) {
      throw new Error(`Invalid AVAX address: ${address}`);
    }
  }

  async getDepositAddress(options = {}) {
    return {
      address: this.address,
      network: 'avalanche',
      chainId: this.chainId,
      memo: options.memo || null
    };
  }

  async healthCheck() {
    try {
      const balance = await this.getBalance();
      const blockNumber = await this.provider.getBlockNumber();
      
      return {
        healthy: true,
        coin: 'AVAX',
        address: this.address,
        balance,
        chainId: this.chainId,
        blockNumber,
        network: 'mainnet'
      };
    } catch (error) {
      return {
        healthy: false,
        coin: 'AVAX',
        error: error.message
      };
    }
  }

  // Get current network status
  async getNetworkStatus() {
    try {
      const [blockNumber, gasPrice, feeData] = await Promise.all([
        this.provider.getBlockNumber(),
        this.provider.getGasPrice(),
        this.provider.getFeeData()
      ]);

      return {
        chainId: this.chainId,
        blockNumber,
        gasPrice: parseFloat(ethers.formatUnits(gasPrice, 'gwei')),
        maxFeePerGas: feeData.maxFeePerGas ? 
          parseFloat(ethers.formatUnits(feeData.maxFeePerGas, 'gwei')) : null,
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas ?
          parseFloat(ethers.formatUnits(feeData.maxPriorityFeePerGas, 'gwei')) : null,
        baseFee: feeData.maxFeePerGas && feeData.maxPriorityFeePerGas ?
          parseFloat(ethers.formatUnits(feeData.maxFeePerGas - feeData.maxPriorityFeePerGas, 'gwei')) : null
      };
    } catch (error) {
      this.logError(error);
      return null;
    }
  }

  // Get transaction history
  async getTransactionHistory(address = null, limit = 20) {
    try {
      const targetAddress = address || this.address;
      
      // Note: Snowtrace API would be needed for full history
      // This is a placeholder using provider
      const currentBlock = await this.provider.getBlockNumber();
      const startBlock = Math.max(0, currentBlock - 10000); // Last 10k blocks
      
      // This is limited - for production use Snowtrace API or The Graph
      const logs = await this.provider.getLogs({
        address: targetAddress,
        fromBlock: startBlock,
        toBlock: currentBlock
      });

      const transactions = [];
      for (const log of logs.slice(-limit)) {
        const tx = await this.provider.getTransaction(log.transactionHash);
        if (tx) {
          transactions.push({
            txHash: log.transactionHash,
            from: tx.from,
            to: tx.to,
            value: parseFloat(ethers.formatEther(tx.value || 0)),
            blockNumber: log.blockNumber,
            timestamp: (await this.provider.getBlock(log.blockNumber)).timestamp,
            explorerUrl: `https://snowtrace.io/tx/${log.transactionHash}`
          });
        }
      }

      return transactions;
    } catch (error) {
      this.logError(error);
      return [];
    }
  }

  // Get supported tokens
  getSupportedTokens() {
    return Object.keys(this.tokenAddresses);
  }

  // Estimate gas for transaction
  async estimateGas(toAddress, amountAVAX, options = {}) {
    try {
      const tx = {
        to: toAddress,
        value: ethers.parseEther(amountAVAX.toString())
      };

      const gasEstimate = await this.provider.estimateGas(tx);
      const feeData = await this.getEstimatedFee();
      
      const gasPrice = options.gasPrice ? 
        ethers.parseUnits(options.gasPrice.toString(), 'gwei') : 
        feeData.gasPrice;

      const estimatedCost = gasEstimate * gasPrice;

      return {
        gasEstimate: gasEstimate.toString(),
        gasPrice: parseFloat(ethers.formatUnits(gasPrice, 'gwei')),
        estimatedCostAVAX: parseFloat(ethers.formatEther(estimatedCost)),
        estimatedCostUSD: null // Would need price feed
      };
    } catch (error) {
      this.logError(error);
      throw new Error(`Gas estimation failed: ${error.message}`);
    }
  }
}

module.exports = AVAXWallet;