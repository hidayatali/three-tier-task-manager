const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();
app.use(helmet());
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10
});

const COOKIE_NAME = 'tm_session';
const cookieOptions = {
  httpOnly: true,
  secure: process.env.COOKIE_SECURE === 'true',
  sameSite: 'lax',
  path: '/',
  maxAge: 24 * 60 * 60 * 1000
};

function makeToken(user) {
  return jwt.sign({ sub: String(user.id), email: user.email }, process.env.JWT_SECRET, { expiresIn: '1d' });
}

function authRequired(req, res, next) {
  const token = req.cookies[COOKIE_NAME];
  if (!token) return res.status(401).json({ error: 'Please log in.' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = Number(payload.sub);
    next();
  } catch {
    res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: undefined });
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

app.post('/api/auth/register', authLimiter, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (name.length < 2 || name.length > 100) return res.status(400).json({ error: 'Name must be 2–100 characters.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (password.length < 12) return res.status(400).json({ error: 'Password must be at least 12 characters.' });

    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length) return res.status(409).json({ error: 'An account with this email already exists.' });

    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await pool.execute(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, passwordHash]
    );
    const user = { id: result.insertId, name, email };
    res.cookie(COOKIE_NAME, makeToken(user), cookieOptions);
    res.status(201).json({ user });
  } catch (err) { next(err); }
});

app.post('/api/auth/login', authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const [rows] = await pool.execute('SELECT id, name, email, password_hash FROM users WHERE email = ?', [email]);
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    const user = { id: rows[0].id, name: rows[0].name, email: rows[0].email };
    res.cookie(COOKIE_NAME, makeToken(user), cookieOptions);
    res.json({ user });
  } catch (err) { next(err); }
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: process.env.COOKIE_SECURE === 'true', sameSite: 'lax', path: '/' });
  res.status(200).json({ message: 'Logged out.' });
});

app.get('/api/auth/me', authRequired, async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT id, name, email, created_at FROM users WHERE id = ?', [req.userId]);
    if (!rows.length) return res.status(401).json({ error: 'Account not found.' });
    res.json({ user: rows[0] });
  } catch (err) { next(err); }
});

app.get('/api/tasks', authRequired, async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, title, description, status, due_date, created_at, updated_at FROM tasks WHERE user_id = ? ORDER BY created_at DESC',
      [req.userId]
    );
    res.json({ tasks: rows });
  } catch (err) { next(err); }
});

app.post('/api/tasks', authRequired, async (req, res, next) => {
  try {
    const title = String(req.body.title || '').trim();
    const description = req.body.description == null ? null : String(req.body.description).trim();
    const status = req.body.status || 'todo';
    const dueDate = req.body.due_date || null;
    if (!title || title.length > 180) return res.status(400).json({ error: 'Title is required (maximum 180 characters).' });
    if (!['todo', 'in_progress', 'done'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
    const [result] = await pool.execute(
      'INSERT INTO tasks (user_id, title, description, status, due_date) VALUES (?, ?, ?, ?, ?)',
      [req.userId, title, description, status, dueDate]
    );
    const [rows] = await pool.execute(
      'SELECT id, title, description, status, due_date, created_at, updated_at FROM tasks WHERE id = ? AND user_id = ?',
      [result.insertId, req.userId]
    );
    res.status(201).json({ task: rows[0] });
  } catch (err) { next(err); }
});

app.put('/api/tasks/:id', authRequired, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const title = String(req.body.title || '').trim();
    const description = req.body.description == null ? null : String(req.body.description).trim();
    const status = req.body.status || 'todo';
    const dueDate = req.body.due_date || null;
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid task ID.' });
    if (!title || title.length > 180) return res.status(400).json({ error: 'Title is required (maximum 180 characters).' });
    if (!['todo', 'in_progress', 'done'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
    const [result] = await pool.execute(
      'UPDATE tasks SET title = ?, description = ?, status = ?, due_date = ? WHERE id = ? AND user_id = ?',
      [title, description, status, dueDate, id, req.userId]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Task not found.' });
    const [rows] = await pool.execute(
      'SELECT id, title, description, status, due_date, created_at, updated_at FROM tasks WHERE id = ? AND user_id = ?',
      [id, req.userId]
    );
    res.json({ task: rows[0] });
  } catch (err) { next(err); }
});

app.delete('/api/tasks/:id', authRequired, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid task ID.' });
    const [result] = await pool.execute('DELETE FROM tasks WHERE id = ? AND user_id = ?', [id, req.userId]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Task not found.' });
    res.json({ message: 'Task deleted.' });
  } catch (err) { next(err); }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

const port = Number(process.env.PORT || 3500);
app.listen(port, '0.0.0.0', () => console.log(`API listening on ${port}`));
process.on('SIGTERM', async () => { await pool.end(); process.exit(0); });
