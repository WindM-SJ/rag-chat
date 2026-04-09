'use strict';

/**
 * Split text into overlapping chunks, breaking at sentence boundaries.
 * @param {string} text - Raw document text
 * @param {number} chunkSize - Target chunk size in characters
 * @param {number} overlap - Overlap between consecutive chunks
 * @returns {string[]}
 */
function chunkText(text, chunkSize = 1000, overlap = 200) {
  // Normalise whitespace
  const normalised = text.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (normalised.length === 0) return [];

  const chunks = [];
  let start = 0;

  while (start < normalised.length) {
    let end = start + chunkSize;

    if (end < normalised.length) {
      // Prefer to break at a paragraph, then sentence, then word boundary
      const breakSequence = ['\n\n', '.\n', '. ', '! ', '? ', '\n', ' '];
      for (const bp of breakSequence) {
        const idx = normalised.lastIndexOf(bp, end);
        if (idx > start + Math.floor(chunkSize * 0.5)) {
          end = idx + bp.length;
          break;
        }
      }
    }

    const chunk = normalised.slice(start, end).trim();
    if (chunk.length > 30) chunks.push(chunk);

    start = end - overlap;
    if (start >= normalised.length) break;
  }

  return chunks;
}

module.exports = { chunkText };
