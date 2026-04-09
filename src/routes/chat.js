'use strict';

const express = require('express');
const { streamResponse } = require('../llm/claude');
const store = require('../rag/store');

const router = express.Router();

// POST /api/chat
router.post('/', async (req, res) => {
  const { message, history } = req.body;

  if (!message || typeof message !== 'string' || message.trim().length === 0) {
    return res.status(400).json({ error: 'message is required.' });
  }

  // Retrieve the most relevant document chunks
  const hits = store.search(message.trim(), 5);

  let context = '';
  let sources = [];
  if (hits.length > 0) {
    context = hits
      .map((h, i) => `[${i + 1}] Source: ${h.metadata.source}\n${h.content}`)
      .join('\n\n---\n\n');
    sources = [...new Set(hits.map((h) => h.metadata.source))];
  }

  // Server-Sent Events (SSE)
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);

  try {
    const gen = streamResponse(message.trim(), context, history || []);
    for await (const token of gen) {
      send({ type: 'token', text: token });
    }

    if (sources.length > 0) {
      send({ type: 'sources', sources });
    }

    send({ type: 'done' });
  } catch (err) {
    console.error('[chat]', err);
    send({ type: 'error', error: err.message });
  } finally {
    res.end();
  }
});

module.exports = router;
