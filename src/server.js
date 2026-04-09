'use strict';

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');

if (!process.env.ANTHROPIC_API_KEY) {
  console.warn('[warn] ANTHROPIC_API_KEY is not set. Chat will not work.');
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.resolve(__dirname, '../public')));

app.use('/api/documents', require('./routes/documents'));
app.use('/api/chat', require('./routes/chat'));

// Health check
app.get('/api/health', (_req, res) =>
  res.json({ status: 'ok', model: 'claude-sonnet-4-6' })
);

app.listen(PORT, () => {
  console.log(`RAG Chat Bot → http://localhost:${PORT}`);
});
