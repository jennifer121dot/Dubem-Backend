const EmailNotifier = require('./email');
const TelegramNotifier = require('./telegram');
const SlackNotifier = require('./slack');
const logger = require('../../config/logger');

class NotificationService {
  constructor() {
    this.email = new EmailNotifier();
    this.telegram = new TelegramNotifier();
    this.slack = new SlackNotifier();
  }

  async sendOrderSuccess(order) {
    try {
      await Promise.allSettled([
        this.email.sendOrderSuccess(order),
        this.telegram.sendOrderSuccess(order),
        this.slack.sendOrderSuccess(order)
      ]);
    } catch (error) {
      logger.error('Order success notification error:', error);
    }
  }

  async sendOrderFailure(orderId, error) {
    try {
      await Promise.allSettled([
        this.email.sendOrderFailure(orderId, error),
        this.telegram.sendOrderFailure(orderId, error),
        this.slack.sendOrderFailure(orderId, error)
      ]);
    } catch (error) {
      logger.error('Order failure notification error:', error);
    }
  }

  async sendAdminAlert(title, message, severity = 'warning') {
    try {
      await Promise.allSettled([
        this.telegram.sendAdminAlert(title, message, severity),
        this.slack.sendAdminAlert(title, message, severity)
      ]);
    } catch (error) {
      logger.error('Admin alert notification error:', error);
    }
  }

  async sendLowBalanceAlert(coin, balance, threshold) {
    try {
      const message = `⚠️ Low balance alert: ${coin} balance is ${balance}, threshold is ${threshold}`;
      await this.sendAdminAlert('Low Wallet Balance', message, 'critical');
    } catch (error) {
      logger.error('Low balance alert error:', error);
    }
  }
}

module.exports = new NotificationService();