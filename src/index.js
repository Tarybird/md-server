require('dotenv').config();
const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(express.static(path.join(__dirname, '../public')));

const filesRouter = require('./routes/files');

// Public pages (no auth)
app.get('/public/:slug', (req, res, next) => {
  req.url = `/public/${req.params.slug}`;
  filesRouter(req, res, next);
});

app.use('/api/files', filesRouter);

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`MD-сервер запущен: http://localhost:${PORT}`);
});
