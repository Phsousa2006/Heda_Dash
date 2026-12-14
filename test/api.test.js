"use strict";
// Testes de ponta a ponta: sobe o servidor numa pasta temporária e usa a API.
//   npm test            (SQLite)
//   npm run test:pg     (Postgres em memória, igual ao da Vercel)
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORTA = 18090 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORTA}`;
const DADOS = fs.mkdtempSync(path.join(os.tmpdir(), "gestao-teste-"));
let proc, cookie = "";

before(async () => {
  proc = spawn(process.execPath, [path.join(__dirname, "..", "iniciar-local.js"), "--porta", String(PORTA), "--dados", DADOS], {
    env: { ...process.env, ADMIN_SENHA: "senha-teste-123" }, stdio: "pipe",
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(BASE + "/api/saude")).ok) return; } catch { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("servidor não subiu");
});
after(() => { proc.kill(); fs.rmSync(DADOS, { recursive: true, force: true }); });

async function api(metodo, url, corpo, cab = {}) {
  const r = await fetch(BASE + url, {
    method: metodo,
    headers: { cookie, "X-Gestao": "1", ...(corpo && !(corpo instanceof Buffer) ? { "Content-Type": "application/json" } : {}), ...cab },
    body: corpo instanceof Buffer ? corpo : corpo ? JSON.stringify(corpo) : undefined,
  });
  const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
  let dados = null; try { dados = await r.json(); } catch { /* */ }
  return { status: r.status, dados };
}
const diasAtras = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

test("bloqueia sem login e recusa senha errada", async () => {
  assert.equal((await api("GET", "/api/clientes")).status, 401);
  assert.equal((await api("POST", "/api/login", { usuario: "admin", senha: "errada" })).status, 401);
});

test("fluxo completo: cliente, vendas, suporte, assinatura, contrato e painel", async () => {
  assert.equal((await api("POST", "/api/login", { usuario: "admin", senha: "senha-teste-123" })).status, 200);

  // sem o cabeçalho de proteção, alterações são recusadas
  const semCab = await fetch(BASE + "/api/clientes", { method: "POST", headers: { cookie, "Content-Type": "application/json" }, body: "{}" });
  assert.equal(semCab.status, 403);

  const a = (await api("POST", "/api/clientes", { nome: "Retífica Alfa", cidade: "Campinas", uf: "sp" })).dados.id;
  const b = (await api("POST", "/api/clientes", { nome: "Retífica Beta" })).dados.id;
  const c = (await api("POST", "/api/clientes", { nome: "Retífica Gama" })).dados.id;
  assert.equal((await api("POST", "/api/clientes", { nome: "" })).status, 400);

  await api("POST", `/api/clientes/${a}/vendas`, { data_venda: diasAtras(10), descricao: "Sistema de estoque", valor: "1500,50" });
  await api("POST", `/api/clientes/${b}/vendas`, { data_venda: diasAtras(85), descricao: "Sistema de estoque", valor: 1200 });
  await api("POST", `/api/clientes/${c}/vendas`, { data_venda: diasAtras(120), descricao: "Sistema de estoque", valor: 900 });
  assert.equal((await api("POST", `/api/clientes/${a}/vendas`, { data_venda: "2026-13-45", descricao: "x" })).status, 400);

  await api("POST", `/api/clientes/${a}/assinaturas`, { plano: "Mensalidade", valor_mensal: 150, inicio: diasAtras(10) });
  await api("POST", `/api/clientes/${b}/assinaturas`, { plano: "Mensalidade", valor_mensal: 99, inicio: diasAtras(85), status: "cancelada" });

  const ficha = (await api("GET", `/api/clientes/${a}`)).dados;
  assert.equal(ficha.cliente.uf, "SP");
  assert.equal(ficha.cliente.suporte_status, "ativo");
  assert.equal(ficha.cliente.dias_restantes, 80);
  assert.equal(ficha.vendas[0].valor, 1500.5);
  assert.equal(ficha.cliente.chave_hash, undefined, "a chave nunca sai da API");

  const p = (await api("GET", "/api/painel")).dados;
  assert.equal(p.totais.clientes, 3);
  assert.equal(p.totais.suportes_ativos, 2);    // Alfa (ativo) + Beta (vencendo)
  assert.equal(p.totais.suportes_vencendo, 1);  // Beta: faltam 5 dias
  assert.equal(p.totais.suportes_vencidos, 1);  // Gama
  assert.equal(p.totais.assinaturas_ativas, 1);
  assert.equal(p.totais.receita_mensal, 150);
  assert.equal(p.suportes_vencendo[0].nome, "Retífica Beta");
  assert.equal(p.vendas_por_mes.length, 12);

  // contrato: PDF aceito, conteúdo falso recusado
  const pdf = Buffer.from("%PDF-1.4\n% contrato de teste\n%%EOF");
  const env = await api("POST", `/api/clientes/${a}/contratos?nome=contrato.pdf&titulo=Contrato%20de%20suporte&data_assinatura=${diasAtras(10)}`, pdf, { "Content-Type": "application/octet-stream" });
  assert.equal(env.status, 201);
  const falso = await api("POST", `/api/clientes/${a}/contratos?nome=virus.pdf`, Buffer.from("MZ executavel"), { "Content-Type": "application/octet-stream" });
  assert.equal(falso.status, 400);
  const exe = await api("POST", `/api/clientes/${a}/contratos?nome=programa.exe`, Buffer.from("MZ"), { "Content-Type": "application/octet-stream" });
  assert.equal(exe.status, 400);
  const arq = await fetch(`${BASE}/api/contratos/${env.dados.id}/arquivo`, { headers: { cookie } });
  assert.equal(arq.status, 200);
  assert.equal(arq.headers.get("content-type"), "application/pdf");
  assert.equal(Buffer.from(await arq.arrayBuffer()).toString(), pdf.toString());
  assert.equal((await fetch(`${BASE}/api/contratos/${env.dados.id}/arquivo`)).status, 401, "arquivo exige login");
});

test("heartbeat: chave por cliente, só dados técnicos e status no painel", async () => {
  const id = (await api("GET", "/api/clientes")).dados.find((c) => c.nome === "Retífica Alfa").id;
  const { chave } = (await api("POST", `/api/clientes/${id}/chave`)).dados;
  assert.match(chave, /^hb_/);

  let p = (await api("GET", "/api/painel")).dados;
  assert.equal(p.monitor[0].monitor_status, "aguardando");

  const sinal = (k, corpo) => fetch(BASE + "/api/heartbeat", { method: "POST", headers: { Authorization: "Bearer " + k, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  assert.equal((await sinal("hb_falsa", {})).status, 401);
  const ok = await sinal(chave, {
    versao: "4.6.0", ultimo_backup: new Date().toISOString(), backup_ok: true, disco_livre_gb: 120.5, disco_total_gb: 240,
    pecas: [{ nome: "não deveria ser guardado" }],
  });
  assert.equal(ok.status, 200);
  assert.equal((await sinal(chave, {})).status, 429, "limita sinais repetidos");

  const ficha = (await api("GET", `/api/clientes/${id}`)).dados;
  assert.equal(ficha.cliente.monitor_status, "verde");
  assert.equal(ficha.cliente.hb_versao, "4.6.0");
  assert.equal(ficha.heartbeats.length, 1);
  assert.equal(ficha.heartbeats[0].pecas, undefined);
  p = (await api("GET", "/api/painel")).dados;
  assert.equal(p.totais.monitor.verde, 1);

  // nova chave invalida a anterior
  await api("POST", `/api/clientes/${id}/chave`);
  assert.equal((await sinal(chave, {})).status, 401);
});

test("regras de uso editáveis e mapa no painel", async () => {
  const antes = (await api("GET", "/api/regras")).dados.regras;
  assert.equal(antes.suporte_dias, 90);
  assert.equal((await api("PUT", "/api/regras", { ...antes, hb_vermelho_min: 30 })).status, 400); // vermelho menor que amarelo
  assert.equal((await api("PUT", "/api/regras", { ...antes, aviso_dias: 0 })).status, 400);
  const r = await api("PUT", "/api/regras", { ...antes, aviso_dias: 40, suporte_dias: 100, aplicar_vendas: true });
  assert.equal(r.status, 200);
  assert.ok(r.dados.vendas_atualizadas >= 3);
  const eu = (await api("GET", "/api/eu")).dados.config;
  assert.equal(eu.suporte_dias, 100);
  const p = (await api("GET", "/api/painel")).dados;
  assert.equal(p.aviso_dias, 40);
  const alfa = p.mapa.find((c) => c.nome === "Retífica Alfa");
  assert.ok(alfa && alfa.preciso && Math.abs(alfa.lat + 22.9) < 0.2, "Campinas no mapa");
  await api("PUT", "/api/regras", { ...antes, aplicar_vendas: true });
});

test("localização da cidade tolera grafia diferente", () => {
  const { localizar } = require("../lib/cidades");
  const campinas = localizar("Campinas", "SP");
  for (const [c, u] of [["campinas", ""], ["Campinas - SP", ""], ["Campnas", "SP"], ["CAMPINAS", "São Paulo"]]) {
    const l = localizar(c, u);
    assert.ok(l.preciso && l.lat === campinas.lat && l.lng === campinas.lng, c + "/" + u);
  }
  assert.equal(localizar("S. Paulo", "SP").preciso, true);
  assert.equal(localizar("Cidade que não existe", "MG").preciso, false);
});

test("regras de status do monitoramento", () => {
  const { situacaoMonitor } = require("../lib/app.js");
  const agora = Date.parse("2026-12-14T12:00:00Z");
  const base = { chave_hash: "x", hb_backup_ok: 1, hb_ultimo_backup: "2026-12-14T03:00:00Z", hb_disco_livre_gb: 100, hb_disco_total_gb: 200 };
  assert.equal(situacaoMonitor({ ...base, hb_ultimo: "2026-12-14T11:40:00Z" }, agora).monitor_status, "verde");
  assert.equal(situacaoMonitor({ ...base, hb_ultimo: "2026-12-14T10:00:00Z" }, agora).monitor_status, "amarelo");
  assert.equal(situacaoMonitor({ ...base, hb_ultimo: "2026-12-14T02:00:00Z" }, agora).monitor_status, "vermelho");
  const falhou = situacaoMonitor({ ...base, hb_ultimo: "2026-12-14T11:50:00Z", hb_backup_ok: 0 }, agora);
  assert.equal(falhou.monitor_status, "amarelo");
  assert.ok(falhou.alertas.includes("Último backup falhou"));
  const disco = situacaoMonitor({ ...base, hb_ultimo: "2026-12-14T11:50:00Z", hb_disco_livre_gb: 3 }, agora);
  assert.ok(disco.alertas.some((a) => a.startsWith("Disco quase cheio")));
  assert.equal(situacaoMonitor({ chave_hash: null }, agora).monitor_status, "desligado");
});
