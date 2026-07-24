const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Order = sequelize.define('Order', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  txRef: {
    type: DataTypes.STRING(50),
    unique: true,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'Users',
      key: 'id'
    }
  },
  coinSymbol: {
    type: DataTypes.STRING(10),
    allowNull: false
  },
  network: {
    type: DataTypes.STRING(20),
    allowNull: true,
    defaultValue: 'ERC20'
  },
  cryptoAmount: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: false,
    validate: {
      min: 0.00000001
    }
  },
  fiatAmount: {
    type: DataTypes.DECIMAL(20, 2),
    allowNull: false
  },
  fiatCurrency: {
    type: DataTypes.STRING(3),
    defaultValue: 'NGN'
  },
  lockedPrice: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: false
  },
  rateLockExpiresAt: {
    type: DataTypes.DATE,
    allowNull: false
  },
  recipientAddress: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  customerEmail: {
    type: DataTypes.STRING(255),
    allowNull: true,
    validate: {
      isEmail: true
    }
  },
  customerName: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM(
      'pending',
      'payment_received',
      'processing',
      'completed',
      'failed',
      'expired',
      'cancelled'
    ),
    defaultValue: 'pending'
  },
  paymentId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'Payments',
      key: 'id'
    }
  },
  transactionId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'Transactions',
      key: 'id'
    }
  },
  txHash: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  explorerUrl: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  retryCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  lastError: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  metadata: {
    type: DataTypes.JSONB,
    defaultValue: {}
  },
  completedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  timestamps: true,
  indexes: [
    { fields: ['txRef'] },
    { fields: ['userId'] },
    { fields: ['status'] },
    { fields: ['rateLockExpiresAt'] },
    { fields: ['createdAt'] },
    { fields: ['coinSymbol', 'status'] }
  ],
  hooks: {
    beforeCreate: (order) => {
      if (!order.expiresAt) {
        const expiresIn = parseInt(process.env.RATE_LOCK_DURATION) || 600;
        order.expiresAt = new Date(Date.now() + expiresIn * 1000);
      }
    }
  }
});

module.exports = Order;