const { sequelize } = require('../src/config/database');
const logger = require('../src/config/logger');

async function runMigrations() {
  try {
    logger.info('🔄 Starting migrations...');
    
    // Import all models to ensure they're registered
    require('../src/models');
    
    // Sync database
    await sequelize.sync({ alter: true });
    
    logger.info('✅ Migrations completed successfully');
    process.exit(0);
  } catch (error) {
    logger.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

// Check if this is being run directly
if (require.main === module) {
  runMigrations();
}

module.exports = runMigrations;