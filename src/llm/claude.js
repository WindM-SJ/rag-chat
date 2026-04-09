'use strict';

const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `You are a helpful AI assistant that answers questions using the provided context documents.

Rules:
1. Prioritise information from the provided context.
2. If the context is insufficient, say so clearly, then answer from general knowledge.
3. Cite source filenames when you reference specific content, e.g. (source: filename.pdf).
4. Use markdown formatting (headings, bullets, code blocks) where it improves readability.
5. Be concise and accurate.`;

/**
 * Async generator that yields text tokens as they stream from the Claude API.
 *
 * @param {string} query - User message
 * @param {string} context - Retrieved document chunks formatted as a string
 * @param {Array<{role: string, content: string}>} history - Prior conversation turns
 * @yields {string} Text delta tokens
 */
async function* streamResponse(query, context, history = []) {
  const contextBlock =
    context.trim().length > 0
      ? `<context>\n${context}\n</context>`
      : '<context>\nNo documents have been uploaded yet.\n</context>';

  const systemWithContext = `${SYSTEM_PROMPT}\n\n${contextBlock}`;

  // Keep only the last 10 turns to avoid hitting the context limit
  const recentHistory = history.slice(-10);

  const stream = client.messages.stream({
    model: 'claude-sonnet-4-6',
    max_tokens: 2048,
    system: systemWithContext,
    messages: [
      ...recentHistory,
      { role: 'user', content: query },
    ],
  });

  for await (const event of stream) {
    if (
      event.type === 'content_block_delta' &&
      event.delta.type === 'text_delta'
    ) {
      yield event.delta.text;
    }
  }
}

module.exports = { streamResponse };
