const { createSQLiteModel } = require('../config/sqlite');

module.exports = createSQLiteModel('enrollments', {
  status: 'active', // 'active' | 'transferred' | 'dropped'
  instituteId: 'default',
  history: [],
});
