import express from 'express';
import session from 'express-session';
import bcrypt from 'bcryptjs';
import path from 'path';
import { fileURLToPath } from 'url';
import db from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 3000;

// Middlewares
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));
app.use(session({
    secret: 'flowmaster-secret-key-123',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 } // 24h
}));

// Auth Middleware
const checkAuth = (req, res, next) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Não autorizado' });
    next();
};

// --- ROTAS DE AUTENTICAÇÃO ---

app.post('/api/register', (req, res) => {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'Dados incompletos' });

    try {
        const hashedPassword = bcrypt.hashSync(password, 10);
        const stmt = db.prepare('INSERT INTO users (name, email, password) VALUES (?, ?, ?)');
        const result = stmt.run(name, email, hashedPassword);
        req.session.userId = result.lastInsertRowid;
        res.status(201).json({ id: result.lastInsertRowid, name, email });
    } catch (err) {
        res.status(400).json({ error: 'E-mail já cadastrado' });
    }
});

app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

    if (user && bcrypt.compareSync(password, user.password)) {
        req.session.userId = user.id;
        res.json({ id: user.id, name: user.name, email: user.email });
    } else {
        res.status(401).json({ error: 'Credenciais inválidas' });
    }
});

app.get('/api/me', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Sessão expirada' });
    const user = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(req.session.userId);
    res.json(user);
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ ok: true });
});

// --- ROTAS DO GERENCIADOR (NODES) ---

app.get('/api/nodes', checkAuth, (req, res) => {
    const nodes = db.prepare('SELECT * FROM nodes WHERE user_id = ? ORDER BY id DESC').all(req.session.userId);
    res.json(nodes);
});

app.post('/api/nodes', checkAuth, (req, res) => {
    const { title, content, status, date } = req.body;
    const stmt = db.prepare('INSERT INTO nodes (user_id, title, content, status, date) VALUES (?, ?, ?, ?, ?)');
    const result = stmt.run(req.session.userId, title, content, status || 'pendente', date);
    res.json({ id: result.lastInsertRowid, ...req.body });
});

app.put('/api/nodes/:id', checkAuth, (req, res) => {
    const { title, content, status, date } = req.body;
    const stmt = db.prepare('UPDATE nodes SET title = ?, content = ?, status = ?, date = ? WHERE id = ? AND user_id = ?');
    stmt.run(title, content, status, date, req.params.id, req.session.userId);
    res.json({ ok: true });
});

app.delete('/api/nodes/:id', checkAuth, (req, res) => {
    const stmt = db.prepare('DELETE FROM nodes WHERE id = ? AND user_id = ?');
    stmt.run(req.params.id, req.session.userId);
    res.json({ ok: true });
});

app.listen(PORT, () => console.log(`🚀 Servidor rodando em http://localhost:${PORT}`));