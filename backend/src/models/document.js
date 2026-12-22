const { createSQLiteModel } = require('../config/sqlite');

module.exports = createSQLiteModel('documents', {
  category: 'other', // 'marksheet' | 'id_proof' | 'certificate' | 'other'
  instituteId: 'default',
});
