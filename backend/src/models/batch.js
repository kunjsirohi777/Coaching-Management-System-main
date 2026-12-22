const { createSQLiteModel } = require('../config/sqlite');

module.exports = createSQLiteModel('batches', {
  capacity: 30,
  status: 'active',
  instituteId: 'default',
});
