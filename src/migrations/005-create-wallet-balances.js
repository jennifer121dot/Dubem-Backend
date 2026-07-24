'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('WalletBalances', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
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
      address: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      balance: {
        type: Sequelize.DECIMAL(20, 8),
        defaultValue: 0,
        allowNull: false
      },
      available_balance: {
        type: Sequelize.DECIMAL(20, 8),
        defaultValue: 0,
        allowNull: false
      },
      locked_balance: {
        type: Sequelize.DECIMAL(20, 8),
        defaultValue: 0,
        allowNull: false
      },
      min_balance: {
        type: Sequelize.DECIMAL(20, 8),
        defaultValue: 0.01,
        allowNull: false
      },
      last_checked_at: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        allowNull: false
      },
      metadata: {
        type: Sequelize.JSONB,
        defaultValue: {},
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
    await queryInterface.addIndex('WalletBalances', ['coin_symbol']);
    await queryInterface.addIndex('WalletBalances', ['address']);
    await queryInterface.addIndex('WalletBalances', ['coin_symbol', 'network']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('WalletBalances');
  }
};