'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Extract plain text from a file.
 * Supports PDF and plain-text formats.
 * @param {string} filePath - Absolute path to the uploaded file
 * @param {string} mimeType - MIME type reported by multer
 * @returns {Promise<string>}
 */
async function parseFile(filePath, mimeType) {
  const ext = path.extname(filePath).toLowerCase();
  const isPdf = mimeType === 'application/pdf' || ext === '.pdf';

  if (isPdf) {
    // pdf-parse reads the buffer and returns text
    const pdfParse = require('pdf-parse');
    const buffer = fs.readFileSync(filePath);
    const data = await pdfParse(buffer);
    return data.text;
  }

  // Fall back to plain text (txt, md, csv, …)
  return fs.readFileSync(filePath, 'utf-8');
}

module.exports = { parseFile };
