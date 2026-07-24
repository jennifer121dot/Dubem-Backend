'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('Orders', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      tx_ref: {
        type: Sequelize.STRING(50),
        unique: true,
        allowNull: false
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: 'Users',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      coin_symbol: {
        type: Sequelize.STRING(10),
        allowNull: false
      },
      network: {
        type: Sequelize.STRING(20),
        allowNull: true,
        defaultValue: 'ERC20'
      },
      crypto_amount: {
        type: Sequelize.DECIMAL(20, 8),
        allowNull: false,
        validate: {
          min: 0.00000001
        }
      },
      fiat_amount: {
        type: Sequelize.DECIMAL(20, 2),
        allowNull: false
      },
      fiat_currency: {
        type: Sequelize.STRING(3),
        defaultValue: 'NGN',
        allowNull: false
      },
      locked_price: {
        type: Sequelize.DECIMAL(20, 8),
        allowNull: false
      },
      rate_lock_expires_at: {
        type: Sequelize.DATE,
        allowNull: false
      },
      recipient_address: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      customer_email: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      customer_name: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      status: {
        type: Sequelize.ENUM(
          'pending',
          'payment_received',
          'processing',
          'completed',
          'failed',
          'expired',
          'cancelled'
        ),
        defaultValue: 'pending',
        allowNull: false
      },
      payment_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: 'Payments',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      transaction_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: 'Transactions',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      tx_hash: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      explorer_url: {
        type: Sequelize.STRING(500),
        allowNull: true
      },
      retry_count: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
        allowNull: false
      },
      last_error: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      metadata: {
        type: Sequelize.JSONB,
        defaultValue: {},
        allowNull: true
      },
      completed_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      expires_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    // Add indexes
    await queryInterface.addIndex('Orders', ['tx_ref']);
    await queryInterface.addIndex('Orders', ['user_id']);
    await queryInterface.addIndex('Orders', ['status']);
    await queryInterface.addIndex('Orders', ['rate_lock_expires_at']);
    await queryInterface.addIndex('Orders', ['created_at']);
    await queryInterface.addIndex('Orders', ['coin_symbol', 'status']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('Orders');
  }
};