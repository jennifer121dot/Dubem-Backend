const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const WalletBalance = sequelize.define('WalletBalance', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  coinSymbol: {
    type: DataTypes.STRING(10),
    allowNull: false
  },
  network: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  address: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  balance: {
    type: DataTypes.DECIMAL(20, 8),
    defaultValue: 0
  },
  availableBalance: {
    type: DataTypes.DECIMAL(20, 8),
    defaultValue: 0
  },
  lockedBalance: {
    type: DataTypes.DECIMAL(20, 8),
    defaultValue: 0
  },
  minBalance: {
    type: DataTypes.DECIMAL(20, 8),
    defaultValue: 0.01
  },
  lastCheckedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  metadata: {
    type: DataTypes.JSONB,
    defaultValue: {}
  }
}, {
  timestamps: true,
  indexes: [
    { fields: ['coinSymbol'] },
    { fields: ['address'] },
    { fields: ['coinSymbol', 'network'] }
  ]
});

module.exports = WalletBalance;