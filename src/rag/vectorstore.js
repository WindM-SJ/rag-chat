'use strict';

const natural = require('natural');
const fs = require('fs');

/**
 * TF-IDF backed vector store with JSON persistence.
 *
 * Documents are stored as plain objects; the TF-IDF index is rebuilt
 * from stored text on every load so we never have a stale index.
 */
class VectorStore {
  constructor(persistPath) {
    this.persistPath = persistPath;
    /** @type {Array<{id: string, content: string, metadata: object}>} */
    this.documents = [];
    this.tfidf = new natural.TfIdf();
    this._load();
  }

  /**
   * Add chunked text from one document.
   * @param {string[]} chunks
   * @param {string} sourceName - Original filename
   * @returns {number} Number of chunks stored
   */
  add(chunks, sourceName) {
    // Remove any previously stored chunks for this source (re-upload)
    this._removeSource(sourceName);

    for (let i = 0; i < chunks.length; i++) {
      const doc = {
        id: `${sourceName}::${i}`,
        content: chunks[i],
        metadata: { source: sourceName, chunk: i },
      };
      this.documents.push(doc);
      this.tfidf.addDocument(doc.content);
    }

    this._save();
    return chunks.length;
  }

  /**
   * Remove all chunks belonging to a source document.
   * @param {string} sourceName
   */
  _removeSource(sourceName) {
    const before = this.documents.length;
    this.documents = this.documents.filter(
      (d) => d.metadata.source !== sourceName
    );
    if (this.documents.length !== before) {
      // Rebuild TF-IDF index without the removed source
      this.tfidf = new natural.TfIdf();
      for (const doc of this.documents) {
        this.tfidf.addDocument(doc.content);
      }
    }
  }

  /**
   * Retrieve the top-k most relevant chunks for a query.
   * @param {string} query
   * @param {number} topK
   * @returns {Array<{id, content, metadata, score}>}
   */
  search(query, topK = 5) {
    if (this.documents.length === 0) return [];

    const scores = [];
    this.tfidf.tfidfs(query, (i, measure) => {
      scores.push({ index: i, score: measure });
    });

    return scores
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .filter((s) => s.score > 0)
      .map((s) => ({ ...this.documents[s.index], score: s.score }));
  }

  /**
   * Return a summary list of ingested documents.
   * @returns {Array<{name: string, chunks: number}>}
   */
  list() {
    const map = new Map();
    for (const doc of this.documents) {
      const src = doc.metadata.source;
      map.set(src, (map.get(src) || 0) + 1);
    }
    return Array.from(map.entries()).map(([name, chunks]) => ({ name, chunks }));
  }

  /** Delete a document by source name. */
  delete(sourceName) {
    this._removeSource(sourceName);
    this._save();
  }

  _save() {
    fs.writeFileSync(this.persistPath, JSON.stringify(this.documents, null, 2), 'utf-8');
  }

  _load() {
    if (!fs.existsSync(this.persistPath)) return;
    try {
      this.documents = JSON.parse(fs.readFileSync(this.persistPath, 'utf-8'));
      this.tfidf = new natural.TfIdf();
      for (const doc of this.documents) {
        this.tfidf.addDocument(doc.content);
      }
    } catch {
      this.documents = [];
      this.tfidf = new natural.TfIdf();
    }
  }
}

module.exports = VectorStore;
