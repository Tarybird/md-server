const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '../../db.json');

function load() {
  if (!fs.existsSync(dbPath)) return { files: [] };
  try { return JSON.parse(fs.readFileSync(dbPath, 'utf8')); } catch { return { files: [] }; }
}

function save(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
}

const db = {
  getAll(search) {
    const { files } = load();
    const rows = search
      ? files.filter(f => f.title.toLowerCase().includes(search.toLowerCase()))
      : files;
    return rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  },
  getById(id) {
    return load().files.find(f => f.id === id) || null;
  },
  getBySlug(slug) {
    return load().files.find(f => f.slug === slug) || null;
  },
  insert(file) {
    const data = load();
    data.files.push(file);
    save(data);
  },
  update(id, fields) {
    const data = load();
    const idx = data.files.findIndex(f => f.id === id);
    if (idx === -1) return null;
    data.files[idx] = { ...data.files[idx], ...fields, updated_at: new Date().toISOString().replace('T', ' ').substring(0, 19) };
    save(data);
    return data.files[idx];
  },
  delete(id) {
    const data = load();
    data.files = data.files.filter(f => f.id !== id);
    save(data);
  },
  slugExists(slug) {
    return load().files.some(f => f.slug === slug);
  }
};

module.exports = db;
