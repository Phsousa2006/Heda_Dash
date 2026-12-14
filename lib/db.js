"use strict";
/*
 * Banco de dados com dois modos, mesmo SQL:
 *  - Postgres (Neon, na Vercel): quando existe DATABASE_URL ou POSTGRES_URL.
 *  - SQLite local (node:sqlite): no seu computador, sem configurar nada.
 * As consultas usam "?" como marcador; no Postgres viram $1, $2...
 * DATABASE_URL=pglite: usa um Postgres em memória (PGlite), também usado no modo de teste da Vercel.
 */
const path = require("node:path");
const fs = require("node:fs");

const URL_BANCO = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";

const TABELAS = (pg) => {
  const id = pg ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY";
  const real = pg ? "DOUBLE PRECISION" : "REAL";
  return [
    `CREATE TABLE IF NOT EXISTS usuarios (
      id ${id}, usuario TEXT UNIQUE NOT NULL, nome TEXT NOT NULL,
      salt TEXT NOT NULL, hash TEXT NOT NULL, criado_em TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS sessoes (
      token_hash TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      expira TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS falhas_login (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, ate TEXT)`,
    `CREATE TABLE IF NOT EXISTS clientes (
      id ${id}, nome TEXT NOT NULL, documento TEXT, responsavel TEXT, telefone TEXT, email TEXT,
      endereco TEXT, cidade TEXT, uf TEXT, observacoes TEXT, ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL,
      chave_hash TEXT UNIQUE, chave_prefixo TEXT, chave_criada_em TEXT,
      hb_ultimo TEXT, hb_versao TEXT, hb_ultimo_backup TEXT, hb_backup_ok INTEGER,
      hb_disco_livre_gb ${real}, hb_disco_total_gb ${real}, hb_sistema TEXT)`,
    `CREATE TABLE IF NOT EXISTS vendas (
      id ${id}, cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
      data_venda TEXT NOT NULL, descricao TEXT NOT NULL, valor ${real} NOT NULL DEFAULT 0,
      suporte_dias INTEGER NOT NULL DEFAULT 90, observacoes TEXT, criado_em TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS assinaturas (
      id ${id}, cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
      plano TEXT NOT NULL, valor_mensal ${real} NOT NULL DEFAULT 0, inicio TEXT NOT NULL, fim TEXT,
      dia_vencimento INTEGER, status TEXT NOT NULL DEFAULT 'ativa', observacoes TEXT, criado_em TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS contratos (
      id ${id}, cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
      titulo TEXT NOT NULL, data_assinatura TEXT, validade TEXT, arquivo TEXT NOT NULL,
      nome_original TEXT NOT NULL, tipo TEXT NOT NULL, tamanho INTEGER NOT NULL,
      observacoes TEXT, criado_em TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS atendimentos (
      id ${id}, cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
      data TEXT NOT NULL, canal TEXT, descricao TEXT NOT NULL, usuario TEXT, criado_em TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS heartbeats (
      id ${id}, cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
      recebido_em TEXT NOT NULL, versao TEXT, ultimo_backup TEXT, backup_ok INTEGER,
      disco_livre_gb ${real}, disco_total_gb ${real}, sistema TEXT)`,
    `CREATE TABLE IF NOT EXISTS configuracoes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS ix_vendas_cliente ON vendas(cliente_id)`,
    `CREATE INDEX IF NOT EXISTS ix_assin_cliente ON assinaturas(cliente_id)`,
    `CREATE INDEX IF NOT EXISTS ix_contr_cliente ON contratos(cliente_id)`,
    `CREATE INDEX IF NOT EXISTS ix_atend_cliente ON atendimentos(cliente_id)`,
    `CREATE INDEX IF NOT EXISTS ix_hb_cliente ON heartbeats(cliente_id, recebido_em)`,
  ];
};

const paraPg = (sql) => { let i = 0; return sql.replace(/\?/g, () => "$" + ++i); };

function criarPglite() {
  const { PGlite } = require("@electric-sql/pglite");
  const pg = new PGlite(); // em memória
  return {
    tipo: "postgres",
    async consulta(sql, params = []) {
      const r = await pg.query(paraPg(sql), params);
      return { linhas: r.rows, alteradas: r.affectedRows ?? 0 };
    },
  };
}

function criarPostgres() {
  if (URL_BANCO === "pglite:") return criarPglite();
  const { neon } = require("@neondatabase/serverless");
  const sqlNeon = neon(URL_BANCO, { fullResults: true });
  return {
    tipo: "postgres",
    async consulta(sql, params = []) {
      const r = await sqlNeon.query(paraPg(sql), params);
      return { linhas: r.rows, alteradas: r.rowCount ?? 0 };
    },
  };
}

function criarSqlite(pasta) {
  const { DatabaseSync } = require("node:sqlite");
  fs.mkdirSync(pasta, { recursive: true });
  const db = new DatabaseSync(path.join(pasta, "gestao.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  return {
    tipo: "sqlite",
    async consulta(sql, params = []) {
      const st = db.prepare(sql);
      if (/^\s*(SELECT|WITH)|RETURNING/i.test(sql)) return { linhas: st.all(...params), alteradas: 0 };
      const r = st.run(...params);
      return { linhas: [], alteradas: Number(r.changes) };
    },
  };
}

const COLUNAS_NOVAS = [
  ["vendas", "forma_pagamento", "TEXT"],
  ["vendas", "parcelas", "INTEGER"],
];

let banco = null, pronto = null;
// emMemoria: Postgres em memória (PGlite), usado no modo de teste da Vercel, onde não há SQLite garantido
function abrir(pastaDados, { emMemoria = false } = {}) {
  if (!banco) {
    banco = URL_BANCO ? criarPostgres() : emMemoria ? criarPglite() : criarSqlite(pastaDados);
    pronto = (async () => {
      for (const t of TABELAS(banco.tipo === "postgres")) await banco.consulta(t);
      // colunas novas em bancos já existentes
      for (const [tabela, coluna, tipo] of COLUNAS_NOVAS) {
        if (banco.tipo === "postgres") await banco.consulta(`ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS ${coluna} ${tipo}`);
        else try { await banco.consulta(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${tipo}`); } catch (e) { if (!/duplicate column/i.test(e.message)) throw e; }
      }
    })();
    pronto.catch(() => { banco = null; }); // tenta de novo na próxima requisição
  }
  return banco;
}

module.exports = {
  abrir,
  usandoPostgres: () => !!URL_BANCO,
  async todos(sql, params) { await pronto; return (await banco.consulta(sql, params)).linhas; },
  async um(sql, params) { await pronto; return (await banco.consulta(sql, params)).linhas[0]; },
  async exec(sql, params) { await pronto; return (await banco.consulta(sql, params)).alteradas; },
  async inserir(sql, params) { await pronto; return Number((await banco.consulta(sql + " RETURNING id", params)).linhas[0].id); },
};
