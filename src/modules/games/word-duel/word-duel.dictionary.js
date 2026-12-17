const fs = require('fs');
const path = require('path');

class TrieNode {
  constructor() {
    this.children = Object.create(null);
    this.isEnd = false;
  }
}

class DictionaryTrie {
  constructor() {
    this.root = new TrieNode();
    this.size = 0;
  }

  insert(word) {
    let curr = this.root;
    for (const ch of String(word).toUpperCase()) {
      if (!curr.children[ch]) curr.children[ch] = new TrieNode();
      curr = curr.children[ch];
    }
    if (!curr.isEnd) {
      curr.isEnd = true;
      this.size += 1;
    }
  }

  has(word) {
    let curr = this.root;
    for (const ch of String(word).toUpperCase()) {
      if (!curr.children[ch]) return false;
      curr = curr.children[ch];
    }
    return curr.isEnd;
  }

  hasPrefix(prefix) {
    let curr = this.root;
    for (const ch of String(prefix).toUpperCase()) {
      if (!curr.children[ch]) return false;
      curr = curr.children[ch];
    }
    return true;
  }
}

const wordsPath = path.join(__dirname, 'words.txt');
const rawWords = fs.readFileSync(wordsPath, 'utf8').split(/\r?\n/).filter(Boolean);

const dictionaryTrie = new DictionaryTrie();
for (const w of rawWords) {
  dictionaryTrie.insert(w);
}

module.exports = { DictionaryTrie, dictionaryTrie, wordCount: dictionaryTrie.size };
