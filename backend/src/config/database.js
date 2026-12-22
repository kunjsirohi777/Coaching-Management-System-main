require('dotenv').config({ path: `.env.${process.env.NODE_ENV || 'development'}` });
const { initSQLite } = require('./sqlite');

const connectDB = async () => {
  try {
    initSQLite();
  } catch (error) {
    console.error('❌ SQLite database error:', error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
