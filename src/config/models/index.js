const { sequelize } = require('../config/database');
const User = require('./User');
const Order = require('./Order');
const Payment = require('./Payment');
const Transaction = require('./Transaction');
const WalletBalance = require('./WalletBalance');
const ExchangeRate = require('./ExchangeRate');
const WebhookLog = require('./WebhookLog');

// Define associations
User.hasMany(Order, { foreignKey: 'userId' });
Order.belongsTo(User, { foreignKey: 'userId' });

Order.hasOne(Payment, { foreignKey: 'orderId' });
Payment.belongsTo(Order, { foreignKey: 'orderId' });

Order.hasOne(Transaction, { foreignKey: 'orderId' });
Transaction.belongsTo(Order, { foreignKey: 'orderId' });

// Export all models
module.exports = {
  sequelize,
  User,
  Order,
  Payment,
  Transaction,
  WalletBalance,
  ExchangeRate,
  WebhookLog
};