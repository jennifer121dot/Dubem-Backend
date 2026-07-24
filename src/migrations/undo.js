const { sequelize } = require('../src/config/database');
const logger = require('../src/config/logger');

async function undoMigrations() {
  try {
    logger.warn('⚠️ Starting migration rollback...');
    
    // Drop all tables
    await sequelize.drop();
    
    logger.warn('⚠️ All tables dropped successfully');
    process.exit(0);
  } catch (error) {
    logger.error('❌ Migration rollback failed:', error);
    process.exit(1);
  }
}

// Check if this is being run directly
if (require.main === module) {
  undoMigrations();
}

module.exports = undoMigrations;