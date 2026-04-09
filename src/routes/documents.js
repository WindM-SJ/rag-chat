'use strict';

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { parseFile } = require('../rag/fileParser');
const { chunkText } = require('../rag/chunker');
const store = require('../rag/store');

const router = express.Router();

const uploadsDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'text/plain', 'text/markdown', 'text/csv'];
    const allowedExt = ['.pdf', '.txt', '.md', '.csv'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(file.mimetype) || allowedExt.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF and plain-text files are supported.'));
    }
  },
});

// POST /api/documents/upload
router.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file received.' });
  }

  const tempPath = req.file.path;
  try {
    const text = await parseFile(tempPath, req.file.mimetype);
    if (!text || text.trim().length === 0) {
      return res.status(422).json({ error: 'Could not extract text from file.' });
    }

    const chunks = chunkText(text);
    const count = store.add(chunks, req.file.originalname);

    res.json({
      name: req.file.originalname,
      chunks: count,
      message: `Indexed ${count} chunk(s) from "${req.file.originalname}".`,
    });
  } catch (err) {
    console.error('[upload]', err);
    res.status(500).json({ error: err.message });
  } finally {
    // Remove the temporary upload file
    fs.unlink(tempPath, () => {});
  }
});

// GET /api/documents
router.get('/', (_req, res) => {
  res.json(store.list());
});

// DELETE /api/documents/:name
router.delete('/:name', (req, res) => {
  const name = decodeURIComponent(req.params.name);
  store.delete(name);
  res.json({ message: `"${name}" removed from the knowledge base.` });
});

module.exports = router;
