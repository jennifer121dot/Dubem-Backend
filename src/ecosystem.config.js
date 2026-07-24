module.exports = {
  apps: [{
    name: 'dubpay-api',
    script: 'src/app.js',
    instances: 2,
    exec_mode: 'cluster',
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: 'logs/api-error.log',
    out_file: 'logs/api-out.log',
    log_file: 'logs/api-combined.log',
    time: true
  }, {
    name: 'dubpay-worker',
    script: 'src/workers/index.js',
    instances: 1,
    exec_mode: 'fork',
    max_memory_restart: '512M',
    env: {
      NODE_ENV: 'production'
    },
    error_file: 'logs/worker-error.log',
    out_file: 'logs/worker-out.log',
    log_file: 'logs/worker-combined.log',
    time: true
  }]
};