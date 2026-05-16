const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { nanoid } = require('nanoid');
const { marked } = require('marked');
const db = require('../db');

const contentDir = path.resolve(process.env.CONTENT_DIR || './content');
if (!fs.existsSync(contentDir)) fs.mkdirSync(contentDir, { recursive: true });

function fixEncoding(str) {
  // multer reads filename bytes as latin1, actual encoding is UTF-8
  try { return Buffer.from(str, 'latin1').toString('utf8'); } catch { return str; }
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, contentDir),
  filename: (req, file, cb) => {
    // Always use safe ASCII filename on disk
    cb(null, `${nanoid(10)}.md`);
  }
});
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const name = fixEncoding(file.originalname);
    if (name.endsWith('.md')) cb(null, true);
    else cb(new Error('Only .md files allowed'));
  }
});

function makeSlug(name) {
  return name
    .toLowerCase()
    .replace(/[а-яё]/g, c => ({ а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'zh',з:'z',и:'i',й:'j',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ы:'y',э:'e',ю:'yu',я:'ya' }[c] || c))
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 80);
}

function now() {
  return new Date().toISOString().replace('T', ' ').substring(0, 19);
}

// GET /api/files
router.get('/', (req, res) => {
  const rows = db.getAll(req.query.search || '');
  res.json(rows);
});

// GET /api/files/:id
router.get('/:id', (req, res) => {
  const file = db.getById(req.params.id);
  if (!file) return res.status(404).json({ error: 'Not found' });
  const filePath = path.join(contentDir, file.filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File missing on disk' });
  const content = fs.readFileSync(filePath, 'utf8');
  res.json({ ...file, content });
});

// POST /api/files
router.post('/', upload.single('file'), (req, res) => {
  try {
    const id = nanoid(10);
    let title = req.body.title || '';
    let filename;
    let content = '';

    if (req.file) {
      filename = req.file.filename;
      if (!title) title = path.basename(fixEncoding(req.file.originalname), '.md');
    } else if (req.body.content !== undefined) {
      title = title ? fixEncoding(title) : 'Без названия';
      filename = `${id}.md`;
      content = req.body.content || '';
      fs.writeFileSync(path.join(contentDir, filename), content, 'utf8');
    } else {
      return res.status(400).json({ error: 'No file or content provided' });
    }

    if (req.file) content = fs.readFileSync(path.join(contentDir, filename), 'utf8');

    let slug = makeSlug(title) || id;
    if (db.slugExists(slug)) slug = `${slug}-${id}`;

    const ts = now();
    const record = { id, title, slug, filename, is_public: 1, created_at: ts, updated_at: ts };
    db.insert(record);

    res.status(201).json({ ...record, content });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/files/:id
router.put('/:id', express.json(), (req, res) => {
  const file = db.getById(req.params.id);
  if (!file) return res.status(404).json({ error: 'Not found' });

  const { content, title } = req.body;
  const filePath = path.join(contentDir, file.filename);

  if (content !== undefined) fs.writeFileSync(filePath, content, 'utf8');

  const updates = {};
  if (title !== undefined) updates.title = title;
  const updated = db.update(req.params.id, updates);

  const newContent = fs.readFileSync(filePath, 'utf8');
  res.json({ ...updated, content: newContent });
});

// DELETE /api/files/:id
router.delete('/:id', (req, res) => {
  const file = db.getById(req.params.id);
  if (!file) return res.status(404).json({ error: 'Not found' });
  const filePath = path.join(contentDir, file.filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  db.delete(req.params.id);
  res.json({ success: true });
});

// GET /public/:slug
router.get('/public/:slug', (req, res) => {
  const file = db.getBySlug(req.params.slug);
  if (!file || !file.is_public) return res.status(404).send(notFoundPage());
  const filePath = path.join(contentDir, file.filename);
  if (!fs.existsSync(filePath)) return res.status(404).send(notFoundPage());
  const mdContent = fs.readFileSync(filePath, 'utf8');
  const html = marked.parse(mdContent);
  const description = mdContent.replace(/[#*`>\-]/g, '').trim().substring(0, 160);
  res.send(publicPage(file.title, file.updated_at, html, description));
});

function notFoundPage() {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>404</title></head><body style="font-family:system-ui;padding:40px"><h1>404 — Страница не найдена</h1></body></html>`;
}

function publicPage(title, updatedAt, html, description) {
  const date = new Date(updatedAt).toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="article">
  <style>
    :root { --bg: #fff; --fg: #1a1a1a; --muted: #666; --border: #e0e0e0; --code-bg: #f4f4f4; }
    @media (prefers-color-scheme: dark) { :root { --bg: #1a1a1a; --fg: #e8e8e8; --muted: #999; --border: #333; --code-bg: #2a2a2a; } }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: var(--bg); color: var(--fg); font-family: Georgia, serif; font-size: 18px; line-height: 1.7; padding: 40px 20px; }
    .container { max-width: 720px; margin: 0 auto; }
    header { margin-bottom: 2em; border-bottom: 1px solid var(--border); padding-bottom: 1em; }
    header h1 { font-size: 2em; margin-bottom: 0.3em; font-family: system-ui; }
    header time { color: var(--muted); font-size: 0.9em; font-family: system-ui; }
    h1,h2,h3,h4 { margin: 1.5em 0 0.5em; line-height: 1.3; font-family: system-ui; }
    h1{font-size:1.8em}h2{font-size:1.4em}h3{font-size:1.2em}
    p { margin: 0.8em 0; }
    a { color: #4a7fc1; }
    ul,ol { margin: 0.8em 0 0.8em 1.5em; }
    li { margin: 0.3em 0; }
    blockquote { border-left: 4px solid var(--border); padding-left: 1em; color: var(--muted); margin: 1em 0; }
    pre { background: var(--code-bg); padding: 1em; border-radius: 6px; overflow-x: auto; margin: 1em 0; font-size: 0.9em; }
    code { font-family: Consolas, monospace; background: var(--code-bg); padding: 0.1em 0.3em; border-radius: 3px; font-size: 0.9em; }
    pre code { background: none; padding: 0; }
    table { border-collapse: collapse; width: 100%; margin: 1em 0; font-family: system-ui; font-size: 0.95em; }
    th,td { border: 1px solid var(--border); padding: 0.6em 1em; text-align: left; }
    th { background: var(--code-bg); font-weight: 600; }
    img { max-width: 100%; border-radius: 4px; }
    hr { border: none; border-top: 1px solid var(--border); margin: 2em 0; }
    @media(max-width:600px){body{font-size:16px;padding:16px}header h1{font-size:1.5em}}
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>${esc(title)}</h1>
      <time>Обновлено: ${date}</time>
    </header>
    <article>${html}</article>
  </div>
</body>
</html>`;
}

function esc(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

module.exports = router;
