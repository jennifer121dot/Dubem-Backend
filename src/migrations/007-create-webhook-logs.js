'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('WebhookLogs', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      event: {
        type: Sequelize.STRING(100),
        allowNull: false
      },
      data: {
        type: Sequelize.JSONB,
        defaultValue: {},
        allowNull: false
      },
      signature: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      ip: {
        type: Sequelize.STRING(45),
        allowNull: true
      },
      processed: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        allowNull: false
      },
      processed_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      status: {
        type: Sequelize.ENUM('received', 'processing', 'processed', 'failed'),
        defaultValue: 'received',
        allowNull: false
      },
      error: {
        type: Sequelize.TEXT,
        allowNull: true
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
    await queryInterface.addIndex('WebhookLogs', ['event']);
    await queryInterface.addIndex('WebhookLogs', ['processed']);
    await queryInterface.addIndex('WebhookLogs', ['created_at']);
    await queryInterface.addIndex('WebhookLogs', ['status']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('WebhookLogs');
  }
};