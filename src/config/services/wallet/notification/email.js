const nodemailer = require('nodemailer');
const logger = require('../../config/logger');

class EmailNotifier {
  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
    this.from = process.env.EMAIL_FROM || 'noreply@dubpay.com';
  }

  async sendOrderSuccess(order) {
    try {
      const html = `
        <h2>✅ Crypto Sent Successfully</h2>
        <p>Your order <strong>${order.txRef}</strong> has been completed.</p>
        <p>Amount: ${order.cryptoAmount} ${order.coinSymbol}</p>
        <p>Transaction: <a href="${order.explorerUrl}">${order.txHash}</a></p>
        <p>Recipient: ${order.recipientAddress}</p>
        <p>Thank you for using DubPay!</p>
      `;

      await this.transporter.sendMail({
        from: this.from,
        to: order.customerEmail,
        subject: `✅ Crypto Sent - ${order.txRef}`,
        html
      });
    } catch (error) {
      logger.error('Email send error:', error);
      throw error;
    }
  }

  async sendOrderFailure(orderId, error) {
    try {
      const html = `
        <h2>❌ Order Failed</h2>
        <p>Order <strong>${orderId}</strong> failed to process.</p>
        <p>Error: ${error.message}</p>
        <p>Please contact support if this issue persists.</p>
      `;

      await this.transporter.sendMail({
        from: this.from,
        to: process.env.ALERT_EMAIL,
        subject: `❌ Order Failed - ${orderId}`,
        html
      });
    } catch (error) {
      logger.error('Email send error:', error);
      throw error;
    }
  }
}

module.exports = EmailNotifier;