const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'casescore-secret-2024';

router.post('/register', async (req, res) => {
  const { nome, email, senha } = req.body;
  if (!nome || !email || !senha) return res.status(400).json({ erro: 'Preencha todos os campos.' });
  if (senha.length < 6) return res.status(400).json({ erro: 'Senha deve ter no mínimo 6 caracteres.' });

  const existe = db.prepare('SELECT id FROM escritorios WHERE email = ?').get(email);
  if (existe) return res.status(409).json({ erro: 'E-mail já cadastrado.' });

  const hash = await bcrypt.hash(senha, 10);
  const result = db.prepare('INSERT INTO escritorios (nome, email, senha, ativo) VALUES (?, ?, ?, 0)').run(nome, email, hash);

  // Não retorna token — conta precisa de ativação pelo admin
  res.json({ pendente: true, mensagem: 'Conta criada! Aguarde a ativação pelo administrador para acessar o sistema.' });
});

router.post('/login', async (req, res) => {
  const { email, senha } = req.body;
  if (!email || !senha) return res.status(400).json({ erro: 'Preencha e-mail e senha.' });

  const escritorio = db.prepare('SELECT * FROM escritorios WHERE email = ?').get(email);
  if (!escritorio) return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });

  const ok = await bcrypt.compare(senha, escritorio.senha);
  if (!ok) return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });

  if (!escritorio.ativo) return res.status(403).json({ erro: 'Conta aguardando ativação pelo administrador.' });

  const token = jwt.sign({ id: escritorio.id, nome: escritorio.nome, email: escritorio.email }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, escritorio: { id: escritorio.id, nome: escritorio.nome, email: escritorio.email } });
});

module.exports = router;
