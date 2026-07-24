const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Transaction = sequelize.define('Transaction', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  orderId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'Orders',
      key: 'id'
    }
  },
  txHash: {
    type: DataTypes.STRING(255),
    allowNull: false,
    unique: true
  },
  fromAddress: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  toAddress: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  amount: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: false
  },
  coinSymbol: {
    type: DataTypes.STRING(10),
    allowNull: false
  },
  network: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM(
      'pending',
      'confirmed',
      'failed',
      'timeout'
    ),
    defaultValue: 'pending'
  },
  confirmations: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  gasUsed: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: true
  },
  gasPrice: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: true
  },
  fee: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: true
  },
  blockNumber: {
    type: DataTypes.BIGINT,
    allowNull: true
  },
  blockHash: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  metadata: {
    type: DataTypes.JSONB,
    defaultValue: {}
  },
  confirmedAt: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  timestamps: true,
  indexes: [
    { fields: ['orderId'] },
    { fields: ['txHash'] },
    { fields: ['status'] },
    { fields: ['coinSymbol'] },
    { fields: ['createdAt'] }
  ]
});

module.exports = Transaction;