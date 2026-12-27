const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const db = new DatabaseSync(path.join(__dirname, 'mingle.db'));
db.exec(`
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, hash TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS likes(post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(post_id, user_id));
CREATE TABLE IF NOT EXISTS followers(follower_id INTEGER REFERENCES users(id) ON DELETE CASCADE, following_id INTEGER REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(follower_id, following_id));
`);
const one = (sql, ...p) => db.prepare(sql).get(...p);
const all = (sql, ...p) => db.prepare(sql).all(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);

const app = express();
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const fail = (res, code, error) => res.status(code).json({ error });
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const hashPassword = (pw, salt = crypto.randomBytes(16).toString('hex')) =>
  `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
const startSession = (res, id) => {
  const token = crypto.randomBytes(32).toString('hex');
  run('INSERT INTO sessions VALUES(?,?)', token, id);
  res.json({ token });
};

app.post('/api/register', (req, res) => {
  const username = clean(req.body.username, 20).toLowerCase();
  const password = String(req.body.password || '');
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return fail(res, 400, 'Username: 3-20 letters, numbers or _');
  if (password.length < 6) return fail(res, 400, 'Password needs at least 6 characters');
  if (one('SELECT 1 FROM users WHERE username=?', username)) return fail(res, 409, 'That username is taken');
  const r = run('INSERT INTO users(username,hash) VALUES(?,?)', username, hashPassword(password));
  startSession(res, r.lastInsertRowid);
});

app.post('/api/login', (req, res) => {
  const user = one('SELECT * FROM users WHERE username=?', clean(req.body.username, 20).toLowerCase());
  const ok = user && crypto.timingSafeEqual(
    Buffer.from(user.hash),
    Buffer.from(hashPassword(String(req.body.password || ''), user.hash.split(':')[0])));
  if (!ok) return fail(res, 401, 'Wrong username or password');
  startSession(res, user.id);
});

// Everything below needs a logged-in user
app.use('/api', (req, res, next) => {
  req.token = (req.headers.authorization || '').replace('Bearer ', '');
  const s = one('SELECT user_id FROM sessions WHERE token=?', req.token);
  if (!s) return fail(res, 401, 'Please log in');
  req.uid = s.user_id;
  next();
});

app.post('/api/logout', (req, res) => { run('DELETE FROM sessions WHERE token=?', req.token); res.json({}); });

const profile = (id, me) => one(`SELECT id, username, bio,
  (SELECT COUNT(*) FROM posts WHERE user_id=u.id) posts,
  (SELECT COUNT(*) FROM followers WHERE following_id=u.id) followers,
  (SELECT COUNT(*) FROM followers WHERE follower_id=u.id) following,
  EXISTS(SELECT 1 FROM followers WHERE follower_id=? AND following_id=u.id) isFollowing
  FROM users u WHERE id=?`, me, id);

app.get('/api/me', (req, res) => res.json(profile(req.uid, req.uid)));
app.put('/api/me', (req, res) => {
  run('UPDATE users SET bio=? WHERE id=?', clean(req.body.bio, 160), req.uid);
  res.json({});
});
app.get('/api/users', (req, res) => res.json(
  all('SELECT id FROM users WHERE id<>? ORDER BY id DESC LIMIT 30', req.uid).map(u => profile(u.id, req.uid))));
app.get('/api/users/:id', (req, res) => {
  const p = profile(req.params.id, req.uid);
  p ? res.json(p) : fail(res, 404, 'User not found');
});
app.post('/api/users/:id/follow', (req, res) => {
  const id = Number(req.params.id);
  if (id === req.uid || !one('SELECT 1 FROM users WHERE id=?', id)) return fail(res, 400, 'Cannot follow that user');
  if (!run('DELETE FROM followers WHERE follower_id=? AND following_id=?', req.uid, id).changes)
    run('INSERT INTO followers VALUES(?,?)', req.uid, id);
  res.json({});
});

app.get('/api/posts', (req, res) => {
  const where = [], params = [req.uid];
  if (req.query.user) { where.push('p.user_id=?'); params.push(Number(req.query.user)); }
  if (req.query.feed === 'following') {
    where.push('p.user_id IN (SELECT following_id FROM followers WHERE follower_id=?)');
    params.push(req.uid);
  }
  const posts = all(`SELECT p.*, u.username,
    (SELECT COUNT(*) FROM likes WHERE post_id=p.id) likes,
    EXISTS(SELECT 1 FROM likes WHERE post_id=p.id AND user_id=?) liked
    FROM posts p JOIN users u ON u.id=p.user_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.id DESC LIMIT 50`, ...params);
  for (const p of posts)
    p.comments = all('SELECT c.*, u.username FROM comments c JOIN users u ON u.id=c.user_id WHERE post_id=? ORDER BY c.id', p.id);
  res.json(posts);
});
app.post('/api/posts', (req, res) => {
  const body = clean(req.body.body, 500);
  if (!body) return fail(res, 400, 'Write something first');
  run('INSERT INTO posts(user_id,body) VALUES(?,?)', req.uid, body);
  res.json({});
});
app.delete('/api/posts/:id', (req, res) => {
  const r = run('DELETE FROM posts WHERE id=? AND user_id=?', Number(req.params.id), req.uid);
  r.changes ? res.json({}) : fail(res, 403, 'You can only delete your own posts');
});
const findPost = (req, res, next) =>
  one('SELECT 1 FROM posts WHERE id=?', Number(req.params.id)) ? next() : fail(res, 404, 'Post not found');
app.post('/api/posts/:id/like', findPost, (req, res) => {
  const id = Number(req.params.id);
  if (!run('DELETE FROM likes WHERE post_id=? AND user_id=?', id, req.uid).changes)
    run('INSERT INTO likes VALUES(?,?)', id, req.uid);
  res.json({});
});
app.post('/api/posts/:id/comments', findPost, (req, res) => {
  const body = clean(req.body.body, 300);
  if (!body) return fail(res, 400, 'Comment is empty');
  run('INSERT INTO comments(post_id,user_id,body) VALUES(?,?,?)', Number(req.params.id), req.uid, body);
  res.json({});
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Mingle running at http://localhost:${PORT}`));