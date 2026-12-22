const { createSQLiteModel } = require('../config/sqlite');

module.exports = createSQLiteModel('students', {
  role: 'student',
  recStatus: 'active',
  notificationSettings: {
    email: true,
    push: true,
  },
});
