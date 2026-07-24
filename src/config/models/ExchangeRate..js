const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ExchangeRate = sequelize.define('ExchangeRate', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  coinSymbol: {
    type: DataTypes.STRING(10),
    allowNull: false
  },
  fiatCurrency: {
    type: DataTypes.STRING(3),
    defaultValue: 'USD'
  },
  price: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: false
  },
  high24h: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: true
  },
  low24h: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: true
  },
  volume24h: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: true
  },
  change24h: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  source: {
    type: DataTypes.STRING(50),
    defaultValue: 'coingecko'
  },
  timestamp: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  timestamps: true,
  indexes: [
    { fields: ['coinSymbol', 'fiatCurrency'] },
    { fields: ['timestamp'] }
  ]
});

module.exports = ExchangeRate;