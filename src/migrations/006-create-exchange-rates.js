'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('ExchangeRates', {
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
      fiat_currency: {
        type: Sequelize.STRING(3),
        defaultValue: 'USD',
        allowNull: false
      },
      price: {
        type: Sequelize.DECIMAL(20, 8),
        allowNull: false
      },
      high_24h: {
        type: Sequelize.DECIMAL(20, 8),
        allowNull: true
      },
      low_24h: {
        type: Sequelize.DECIMAL(20, 8),
        allowNull: true
      },
      volume_24h: {
        type: Sequelize.DECIMAL(20, 8),
        allowNull: true
      },
      change_24h: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true
      },
      source: {
        type: Sequelize.STRING(50),
        defaultValue: 'coingecko',
        allowNull: false
      },
      timestamp: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        allowNull: false
      },
      is_active: {
        type: Sequelize.BOOLEAN,
        defaultValue: true,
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
    await queryInterface.addIndex('ExchangeRates', ['coin_symbol', 'fiat_currency']);
    await queryInterface.addIndex('ExchangeRates', ['timestamp']);
    await queryInterface.addIndex('ExchangeRates', ['source']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('ExchangeRates');
  }
};