'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('Transactions', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      order_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'Orders',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      tx_hash: {
        type: Sequelize.STRING(255),
        allowNull: false,
        unique: true
      },
      from_address: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      to_address: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      amount: {
        type: Sequelize.DECIMAL(20, 8),
        allowNull: false
      },
      coin_symbol: {
        type: Sequelize.STRING(10),
        allowNull: false
      },
      network: {
        type: Sequelize.STRING(20),
        allowNull: true
      },
      status: {
        type: Sequelize.ENUM('pending', 'confirmed', 'failed', 'timeout'),
        defaultValue: 'pending',
        allowNull: false
      },
      confirmations: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
        allowNull: false
      },
      gas_used: {
        type: Sequelize.DECIMAL(20, 8),
        allowNull: true
      },
      gas_price: {
        type: Sequelize.DECIMAL(20, 8),
        allowNull: true
      },
      fee: {
        type: Sequelize.DECIMAL(20, 8),
        allowNull: true
      },
      block_number: {
        type: Sequelize.BIGINT,
        allowNull: true
      },
      block_hash: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      metadata: {
        type: Sequelize.JSONB,
        defaultValue: {},
        allowNull: true
      },
      confirmed_at: {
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
    await queryInterface.addIndex('Transactions', ['order_id']);
    await queryInterface.addIndex('Transactions', ['tx_hash']);
    await queryInterface.addIndex('Transactions', ['status']);
    await queryInterface.addIndex('Transactions', ['coin_symbol']);
    await queryInterface.addIndex('Transactions', ['created_at']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('Transactions');
  }
};