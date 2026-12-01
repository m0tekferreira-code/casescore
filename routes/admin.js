const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { db } = require('../db');

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'casescore-admin-2024';
const ADMIN_JWT_SECRET = process.env.ADMIN_JWT_SECRET || 'admin-secret-fallback-2024';

// Admin login — retorna JWT de 8h
router.post('/login', (req, res) => {
  const { senha } = req.body;
  if (!senha || senha !== ADMIN_PASSWORD) {
    return res.status(401).json({ erro: 'Senha incorreta.' });
  }
  const token = jwt.sign({ admin: true }, ADMIN_JWT_SECRET, { expiresIn: '8h' });
  res.json({ token });
});

function auth(req, res, next) {
  const header = req.headers['authorization'];
  if (!header || !header.startsWith('Bearer ')) return res.status(401).json({ erro: 'Não autorizado' });
  try {
    jwt.verify(header.slice(7), ADMIN_JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ erro: 'Sessão expirada. Faça login novamente.' });
  }
}

// Stats gerais + lista de escritórios
router.get('/stats', auth, (req, res) => {
  const escritorios = db.prepare(`
    SELECT e.id, e.nome, e.email, e.ativo, e.criado_em,
      COUNT(c.id) as total_casos,
      SUM(CASE WHEN c.recomendacao = 'aceitar' THEN 1 ELSE 0 END) as aceitos,
      SUM(CASE WHEN c.recomendacao = 'recusar' THEN 1 ELSE 0 END) as recusados,
      MAX(c.criado_em) as ultimo_caso
    FROM escritorios e
    LEFT JOIN casos c ON c.escritorio_id = e.id
    GROUP BY e.id
    ORDER BY e.ativo ASC, e.criado_em DESC
  `).all();

  const totais = db.prepare(`
    SELECT
      COUNT(DISTINCT e.id) as total_escritorios,
      SUM(CASE WHEN e.ativo = 0 THEN 1 ELSE 0 END) as pendentes,
      (SELECT COUNT(*) FROM casos) as total_casos,
      (SELECT COUNT(*) FROM casos WHERE recomendacao = 'aceitar') as total_aceitos,
      (SELECT COUNT(*) FROM casos WHERE recomendacao = 'recusar') as total_recusados
    FROM escritorios e
  `).get();

  res.json({ totais, escritorios });
});

// Todos os casos de todos os escritórios
router.get('/cases', auth, (req, res) => {
  const casos = db.prepare(`
    SELECT c.id, c.cliente, c.parte_contraria, c.area, c.probabilidade,
      c.complexidade, c.urgencia, c.recomendacao, c.honorarios_viaveis,
      c.status, c.criado_em,
      e.id as escritorio_id, e.nome as escritorio_nome, e.email as escritorio_email
    FROM casos c
    JOIN escritorios e ON e.id = c.escritorio_id
    ORDER BY c.criado_em DESC
  `).all();
  res.json(casos);
});

// Atividade recente
router.get('/activity', auth, (req, res) => {
  const novos = db.prepare(
    'SELECT id, nome, email, criado_em FROM escritorios ORDER BY criado_em DESC LIMIT 10'
  ).all();
  const recentes = db.prepare(`
    SELECT c.id, c.cliente, c.area, c.recomendacao, c.probabilidade, c.criado_em,
      e.nome as escritorio_nome
    FROM casos c JOIN escritorios e ON e.id = c.escritorio_id
    ORDER BY c.criado_em DESC LIMIT 15
  `).all();
  res.json({ novos, recentes });
});

// Casos de um escritório específico
router.get('/escritorio/:id/cases', auth, (req, res) => {
  const casos = db.prepare(`
    SELECT id, cliente, parte_contraria, area, probabilidade, complexidade,
      urgencia, recomendacao, status, criado_em
    FROM casos WHERE escritorio_id = ?
    ORDER BY criado_em DESC
  `).all(req.params.id);
  res.json(casos);
});

// Ativar escritório
router.patch('/escritorio/:id/ativar', auth, (req, res) => {
  const result = db.prepare('UPDATE escritorios SET ativo = 1 WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ erro: 'Não encontrado' });
  res.json({ ok: true });
});

// Desativar escritório
router.patch('/escritorio/:id/desativar', auth, (req, res) => {
  const result = db.prepare('UPDATE escritorios SET ativo = 0 WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ erro: 'Não encontrado' });
  res.json({ ok: true });
});

// Deletar escritório (e todos os casos)
router.delete('/escritorio/:id', auth, (req, res) => {
  const id = req.params.id;
  db.prepare('DELETE FROM casos WHERE escritorio_id = ?').run(id);
  const result = db.prepare('DELETE FROM escritorios WHERE id = ?').run(id);
  if (result.changes === 0) return res.status(404).json({ erro: 'Escritório não encontrado' });
  res.json({ ok: true });
});

module.exports = router;
