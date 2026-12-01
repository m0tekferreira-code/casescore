const express = require('express');
const jwt = require('jsonwebtoken');
const { db } = require('../db');
const { analisarCaso } = require('../services/jev');
const { gerarAnalise } = require('../services/ai');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'casescore-secret-2024';

function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ erro: 'Não autenticado.' });
  try {
    req.user = jwt.verify(header.replace('Bearer ', ''), JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ erro: 'Token inválido.' });
  }
}

// Listar casos do escritório
router.get('/', auth, (req, res) => {
  const casos = db.prepare(`
    SELECT id, cliente, parte_contraria, area, probabilidade, complexidade,
           urgencia, recomendacao, status, criado_em
    FROM casos WHERE escritorio_id = ?
    ORDER BY criado_em DESC
  `).all(req.user.id);
  res.json(casos);
});

// Buscar caso específico
router.get('/:id', auth, (req, res) => {
  const caso = db.prepare('SELECT * FROM casos WHERE id = ? AND escritorio_id = ?')
    .get(req.params.id, req.user.id);
  if (!caso) return res.status(404).json({ erro: 'Caso não encontrado.' });
  res.json(caso);
});

// Criar e analisar novo caso
router.post('/analisar', auth, async (req, res) => {
  const { cliente, parte_contraria, descricao } = req.body;
  if (!descricao || descricao.trim().length < 30) {
    return res.status(400).json({ erro: 'Descreva o caso com pelo menos 30 caracteres.' });
  }

  // Salva como pendente
  const insert = db.prepare(`
    INSERT INTO casos (escritorio_id, cliente, parte_contraria, descricao, status)
    VALUES (?, ?, ?, ?, 'analisando')
  `).run(req.user.id, cliente || null, parte_contraria || null, descricao.trim());

  const casoId = insert.lastInsertRowid;

  try {
    // JEV — decisões estruturadas
    const jev = await analisarCaso(descricao.trim());

    // Detectar campos com baixa confiança no JEV (limiar: 0.5)
    const CONF_MIN = 0.5;
    const c = jev.confiancas ?? {};
    const camposBaixos = [
      c.area         < CONF_MIN && 'área do direito',
      c.complexidade < CONF_MIN && 'complexidade',
      c.urgencia     < CONF_MIN && 'urgência',
      c.recomendacao < CONF_MIN && 'recomendação',
    ].filter(Boolean);

    const avisoConfianca = camposBaixos.length > 0
      ? `> ⚠️ **Baixa confiança na classificação automática** — os campos "${camposBaixos.join('", "')}" ficaram abaixo do limiar de confiança (${CONF_MIN}). Revise esses pontos manualmente antes de tomar qualquer decisão.\n\n`
      : '';

    // Claude — análise escrita
    const analiseRaw = await gerarAnalise(descricao.trim(), jev);
    const analise = avisoConfianca + analiseRaw;

    // Atualiza o caso com os resultados
    db.prepare(`
      UPDATE casos SET
        area = ?, probabilidade = ?, complexidade = ?, urgencia = ?,
        recomendacao = ?, honorarios_viaveis = ?, analise_completa = ?, status = 'concluido'
      WHERE id = ?
    `).run(
      jev.area, jev.probabilidade, jev.complexidade, jev.urgencia,
      jev.recomendacao, jev.honorarios_viaveis ? 1 : 0, analise, casoId
    );

    const caso = db.prepare('SELECT * FROM casos WHERE id = ?').get(casoId);
    res.json(caso);

  } catch (err) {
    db.prepare("UPDATE casos SET status = 'erro' WHERE id = ?").run(casoId);
    console.error('Erro ao analisar caso:', err.message);
    res.status(500).json({ erro: 'Erro ao processar análise. Tente novamente.' });
  }
});

// Deletar caso
router.delete('/:id', auth, (req, res) => {
  const result = db.prepare('DELETE FROM casos WHERE id = ? AND escritorio_id = ?')
    .run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ erro: 'Caso não encontrado.' });
  res.json({ ok: true });
});

module.exports = router;
