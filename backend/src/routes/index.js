const studentRouter = require('./student');
const courseRouter = require('./course');
const chapterRouter = require('./chapter');
const batchRouter = require('./batch');
const vaultRouter = require('./vault');

exports.setupRouters = (app) => {
    app.use('/student', studentRouter);
    app.use('/course', courseRouter);
    app.use('/chapter', chapterRouter);
    app.use('/batch', batchRouter);
    app.use('/vault', vaultRouter);
};
