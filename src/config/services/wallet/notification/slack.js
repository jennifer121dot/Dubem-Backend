const { IncomingWebhook } = require('@slack/webhook');
const logger = require('../../config/logger');

class SlackNotifier {
  constructor() {
    this.webhook = new IncomingWebhook(process.env.SLACK_WEBHOOK_URL);
    this.channel = process.env.SLACK_CHANNEL || '#dubpay-alerts';
  }

  async sendMessage(text, attachments = []) {
    try {
      await this.webhook.send({
        channel: this.channel,
        text,
        attachments
      });
    } catch (error) {
      logger.error('Slack send error:', error);
      throw error;
    }
  }

  async sendOrderSuccess(order) {
    const text = `✅ Order Completed: ${order.txRef}`;
    const attachments = [{
      color: '#36a64f',
      fields: [
        { title: 'Reference', value: order.txRef, short: true },
        { title: 'Amount', value: `${order.cryptoAmount} ${order.coinSymbol}`, short: true },
        { title: 'Transaction', value: `<${order.explorerUrl}|${order.txHash}>`, short: false },
        { title: 'Recipient', value: order.recipientAddress, short: false }
      ],
      footer: 'DubPay',
      ts: Math.floor(Date.now() / 1000)
    }];
    await this.sendMessage(text, attachments);
  }

  async sendOrderFailure(orderId, error) {
    const text = `❌ Order Failed: ${orderId}`;
    const attachments = [{
      color: '#ff0000',
      fields: [
        { title: 'Order', value: orderId, short: true },
        { title: 'Error', value: error.message, short: false }
      ],
      footer: 'DubPay',
      ts: Math.floor(Date.now() / 1000)
    }];
    await this.sendMessage(text, attachments);
  }

  async sendAdminAlert(title, message, severity = 'warning') {
    const color = severity === 'critical' ? '#ff0000' : '#ffa500';
    const attachments = [{
      color,
      title,
      text: message,
      footer: 'DubPay Alert',
      ts: Math.floor(Date.now() / 1000)
    }];
    await this.sendMessage(`⚠️ ${title}`, attachments);
  }
}

module.exports = SlackNotifier;