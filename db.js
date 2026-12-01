const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'casescore.db'));

function initDB() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS escritorios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      senha TEXT NOT NULL,
      ativo INTEGER DEFAULT 0,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS casos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      escritorio_id INTEGER NOT NULL,
      cliente TEXT,
      parte_contraria TEXT,
      descricao TEXT NOT NULL,
      area TEXT,
      probabilidade REAL,
      complexidade TEXT,
      urgencia TEXT,
      recomendacao TEXT,
      honorarios_viaveis INTEGER,
      analise_completa TEXT,
      status TEXT DEFAULT 'pendente',
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (escritorio_id) REFERENCES escritorios(id)
    );
  `);

  // Migração: adiciona coluna ativo com DEFAULT 1 — usuários existentes ficam ativos automaticamente
  try { db.exec("ALTER TABLE escritorios ADD COLUMN ativo INTEGER NOT NULL DEFAULT 1"); } catch {}
}

module.exports = { db, initDB };
