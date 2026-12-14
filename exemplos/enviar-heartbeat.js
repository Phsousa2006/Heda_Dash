#!/usr/bin/env node
"use strict";
/*
 * Exemplo de envio do sinal de vida (heartbeat) a partir do sistema instalado no cliente.
 * É isto que será colocado no servidor do Estoque depois. Só dados técnicos são enviados.
 *
 *   GESTAO_URL=https://heda-dash.vercel.app GESTAO_CHAVE=hb_xxx node enviar-heartbeat.js
 */
const fs = require("node:fs");
const os = require("node:os");

const URL_GESTAO = (process.env.GESTAO_URL || "http://localhost:8090").replace(/\/$/, "");
const CHAVE = process.env.GESTAO_CHAVE;
const INTERVALO_MIN = 15;
if (!CHAVE) { console.error("Defina GESTAO_CHAVE com a chave gerada na aba Monitoramento do cliente."); process.exit(1); }

function disco(pasta = process.cwd()) {
  try {
    const s = fs.statfsSync(pasta);
    return { disco_livre_gb: +(s.bavail * s.bsize / 1e9).toFixed(1), disco_total_gb: +(s.blocks * s.bsize / 1e9).toFixed(1) };
  } catch { return {}; }
}

async function enviar() {
  const corpo = {
    versao: process.env.VERSAO_SISTEMA || "4.6.0",
    ultimo_backup: process.env.ULTIMO_BACKUP || null, // ex.: data/hora ISO do último backup concluído
    backup_ok: true,
    sistema: `${os.type()} ${os.release()}`,
    ...disco(),
  };
  try {
    const r = await fetch(URL_GESTAO + "/api/heartbeat", {
      method: "POST",
      headers: { Authorization: "Bearer " + CHAVE, "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(15000),
    });
    console.log(new Date().toLocaleString("pt-BR"), "sinal enviado:", r.status);
  } catch (e) {
    // sem internet: o sistema local continua funcionando normalmente; tenta de novo no próximo ciclo
    console.log(new Date().toLocaleString("pt-BR"), "sem conexão com o painel:", e.message);
  }
}

enviar();
setInterval(enviar, INTERVALO_MIN * 60 * 1000);
