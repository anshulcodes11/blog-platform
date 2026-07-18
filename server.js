 const http = require('http');
const fs = require('fs');
const path = require('path');
const db = require('./database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = 'blog_secret_key';
const PORT = 3000;

function sendJSON(res, statusCode, data) {
  res.writeHead(statusCode, { 
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, authorization'
  });
  res.end(JSON.stringify(data));
}

function serveStatic(res, filePath) {
  const extMap = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
  const ext = path.extname(filePath);
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': extMap[ext] || 'text/plain' });
    res.end(data);
  });
}

function getBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => resolve(JSON.parse(body || '{}')));
  });
}

function verifyToken(req) {
  try {
    const token = req.headers['authorization'];
    return jwt.verify(token, SECRET);
  } catch { return null; }
}

const server = http.createServer(async (req, res) => {
  const { method, url } = req;

  // OPTIONS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, authorization'
    });
    res.end();
    return;
  }

  // Serve static files
  if (url === '/' || url.endsWith('.html') || url.endsWith('.css') || url.endsWith('.js')) {
    const filePath = path.join(__dirname, 'public', url === '/' ? 'index.html' : url);
    serveStatic(res, filePath);
    return;
  }

  // REGISTER
  if (url === '/api/register' && method === 'POST') {
    const { username, password } = await getBody(req);
    const hash = bcrypt.hashSync(password, 10);
    db.run('INSERT INTO users (username, password) VALUES (?, ?)', [username, hash], function(err) {
      if (err) return sendJSON(res, 400, { error: 'Username already exists' });
      sendJSON(res, 200, { message: 'Registered successfully' });
    });
    return;
  }

  // LOGIN
  if (url === '/api/login' && method === 'POST') {
    const { username, password } = await getBody(req);
    db.get('SELECT * FROM users WHERE username = ?', [username], (err, user) => {
      if (!user || !bcrypt.compareSync(password, user.password))
        return sendJSON(res, 400, { error: 'Invalid credentials' });
      const token = jwt.sign({ id: user.id, username: user.username }, SECRET);
      sendJSON(res, 200, { token, username: user.username });
    });
    return;
  }

  // GET ALL POSTS
  if (url === '/api/posts' && method === 'GET') {
    db.all('SELECT * FROM posts ORDER BY created_at DESC', [], (err, rows) => {
      sendJSON(res, 200, rows);
    });
    return;
  }

  // CREATE POST
  if (url === '/api/posts' && method === 'POST') {
    const user = verifyToken(req);
    if (!user) return sendJSON(res, 401, { error: 'Unauthorized' });
    const { title, content } = await getBody(req);
    db.run('INSERT INTO posts (title, content, user_id, username) VALUES (?, ?, ?, ?)',
      [title, content, user.id, user.username], function(err) {
        sendJSON(res, 200, { message: 'Post created', id: this.lastID });
      });
    return;
  }

  // DELETE POST
  const deletePost = url.match(/^\/api\/posts\/(\d+)$/);
  if (deletePost && method === 'DELETE') {
    const user = verifyToken(req);
    if (!user) return sendJSON(res, 401, { error: 'Unauthorized' });
    db.run('DELETE FROM posts WHERE id = ? AND user_id = ?', [deletePost[1], user.id], function(err) {
      if (this.changes === 0) return sendJSON(res, 403, { error: 'Not allowed' });
      db.run('DELETE FROM comments WHERE post_id = ?', [deletePost[1]]);
      sendJSON(res, 200, { message: 'Post deleted' });
    });
    return;
  }

  // GET COMMENTS
  const getComments = url.match(/^\/api\/posts\/(\d+)\/comments$/);
  if (getComments && method === 'GET') {
    db.all('SELECT * FROM comments WHERE post_id = ? ORDER BY created_at ASC', [getComments[1]], (err, rows) => {
      sendJSON(res, 200, rows);
    });
    return;
  }

  // ADD COMMENT
  const addComment = url.match(/^\/api\/posts\/(\d+)\/comments$/);
  if (addComment && method === 'POST') {
    const user = verifyToken(req);
    if (!user) return sendJSON(res, 401, { error: 'Unauthorized' });
    const { content } = await getBody(req);
    db.run('INSERT INTO comments (content, post_id, user_id, username) VALUES (?, ?, ?, ?)',
      [content, addComment[1], user.id, user.username], function(err) {
        sendJSON(res, 200, { message: 'Comment added' });
      });
    return;
  }

  sendJSON(res, 404, { error: 'Route not found' });
});

server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));