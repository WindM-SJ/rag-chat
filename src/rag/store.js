'use strict';

/**
 * Singleton VectorStore instance shared across the entire application.
 */
const path = require('path');
const fs = require('fs');
const VectorStore = require('./vectorstore');

const dataDir = path.resolve(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const store = new VectorStore(path.join(dataDir, 'vectorstore.json'));

module.exports = store;
