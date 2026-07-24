const axios = require('axios');
const logger = require('../../config/logger');

class TelegramNotifier {
  constructor() {
    this.botToken = process.env.TELEGRAM_BOT_TOKEN;
    this.chatId = process.env.TELEGRAM_CHAT_ID;
    this.baseUrl = `https://api.telegram.org/bot${this.botToken}`;
  }

  async sendMessage(text, parseMode = 'HTML') {
    try {
      await axios.post(`${this.baseUrl}/sendMessage`, {
        chat_id: this.chatId,
        text,
        parse_mode: parseMode
      });
    } catch (error) {
      logger.error('Telegram send error:', error);
      throw error;
    }
  }

  async sendOrderSuccess(order) {
    const message = `
✅ <b>Order Completed</b>
📌 Reference: ${order.txRef}
💰 Amount: ${order.cryptoAmount} ${order.coinSymbol}
🔗 TX: <a href="${order.explorerUrl}">${order.txHash}</a>
👤 Recipient: ${order.recipientAddress}
    `;
    await this.sendMessage(message);
  }

  async sendOrderFailure(orderId, error) {
    const message = `
❌ <b>Order Failed</b>
📌 Order: ${orderId}
⚠️ Error: ${error.message}
⏰ Time: ${new Date().toISOString()}
    `;
    await this.sendMessage(message);
  }

  async sendAdminAlert(title, message, severity = 'warning') {
    const emoji = severity === 'critical' ? '🚨' : '⚠️';
    const text = `
${emoji} <b>${title}</b>
${message}
⏰ ${new Date().toISOString()}
    `;
    await this.sendMessage(text);
  }
}

module.exports = TelegramNotifier;