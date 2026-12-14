"use strict";
/*
 * Regras e rotas da API. Usado pelo servidor local (iniciar-local.js) e pela função da Vercel (api/index.js).
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const bd = require("./db");
const { localizar, siglaDe } = require("./cidades");
const armazenamento = require("./arquivos");

// ---------------------------------------------------------------- configuração
const env = process.env;
const NA_VERCEL = !!env.VERCEL;
// modo de teste: na Vercel sem banco configurado (ou com MODO_TESTE=1), usa dados de exemplo temporários
const MODO_TESTE = env.MODO_TESTE === "1" || (NA_VERCEL && !bd.usandoPostgres());
const DADOS = MODO_TESTE && NA_VERCEL ? "/tmp/heda-teste" : path.resolve(env.DADOS_DIR || path.join(__dirname, "..", "dados"));
const FUSO = env.FUSO || "America/Sao_Paulo";
// regras de uso: valores iniciais vêm das variáveis do servidor; depois podem ser editadas em Configurações
const REGRAS_PADRAO = {
  suporte_dias: Number(env.SUPORTE_DIAS || 90),
  aviso_dias: Number(env.AVISO_DIAS || 15),
  hb_amarelo_min: Number(env.HB_AMARELO_MIN || 60),
  hb_vermelho_min: Number(env.HB_VERMELHO_MIN || 360),
  backup_max_horas: Number(env.BACKUP_MAX_HORAS || 26),
  disco_min_gb: Number(env.DISCO_MIN_GB || 5),
};
// limites de cada regra: [mínimo, máximo, nome para mensagens]
const LIMITES_REGRAS = {
  suporte_dias: [1, 3650, "Dias de suporte"],
  aviso_dias: [1, 365, "Aviso de vencimento"],
  hb_amarelo_min: [5, 10080, "Sinal atrasado (amarelo)"],
  hb_vermelho_min: [10, 43200, "Sem sinal (vermelho)"],
  backup_max_horas: [1, 720, "Backup atrasado"],
  disco_min_gb: [1, 10000, "Disco mínimo"],
};
const R = { ...REGRAS_PADRAO };
async function carregarRegras() {
  const linhas = await bd.todos("SELECT chave, valor FROM configuracoes");
  Object.assign(R, REGRAS_PADRAO);
  for (const { chave, valor } of linhas) if (chave in REGRAS_PADRAO && Number.isFinite(Number(valor))) R[chave] = Number(valor);
}
const HB_RETENCAO_DIAS = Number(env.HB_RETENCAO_DIAS || 30);
const CONFIAR_PROXY = NA_VERCEL || env.CONFIAR_PROXY === "1";
const COOKIE_SEGURO = NA_VERCEL || env.COOKIE_SEGURO === "1";
const SESSAO_MS = 12 * 60 * 60 * 1000;
const MAX_ARQUIVO = 20 * 1024 * 1024;
const MAX_ARQUIVO_FUNCAO = 4 * 1024 * 1024; // limite de corpo das funções da Vercel (4,5 MB)

const VERSAO = String(env.VERCEL_GIT_COMMIT_SHA || "local").slice(0, 7);
const agoraIso = () => new Date().toISOString();

function preparar() {
  if (NA_VERCEL && !MODO_TESTE) {
    const faltando = [];
    if (!armazenamento.usaBlob()) faltando.push("o Blob privado (BLOB_READ_WRITE_TOKEN)");
    if (faltando.length) falha(503, "Falta configurar na Vercel: " + faltando.join(" e ") + ". Veja o passo a passo no LEIA-ME e faça um novo deploy.");
  }
  bd.abrir(DADOS, { emMemoria: MODO_TESTE && NA_VERCEL });
  return armazenamento.abrir(DADOS, MODO_TESTE);
}

// ---------------------------------------------------------------- datas
const fmtData = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });
const hoje = () => fmtData.format(new Date());
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
function somaDias(data, dias) {
  const d = new Date(data + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
function difDias(a, b) { return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000); }

// ---------------------------------------------------------------- regras de suporte
function situacaoSuporte(venda, dataHoje = hoje()) {
  const fim = somaDias(venda.data_venda, venda.suporte_dias);
  const restam = difDias(dataHoje, fim);
  let status = "ativo";
  if (restam < 0) status = "vencido";
  else if (restam <= R.aviso_dias) status = "vencendo";
  return { suporte_fim: fim, dias_restantes: restam, suporte_status: status };
}
const comSuporte = (v) => ({ ...v, ...situacaoSuporte(v) });
function suporteDoCliente(vendas) {
  let melhor = null;
  for (const v of vendas) { const s = comSuporte(v); if (!melhor || s.suporte_fim > melhor.suporte_fim) melhor = s; }
  if (!melhor) return { suporte_status: "sem_venda", suporte_fim: null, dias_restantes: null };
  return { suporte_status: melhor.suporte_status, suporte_fim: melhor.suporte_fim, dias_restantes: melhor.dias_restantes };
}

// ---------------------------------------------------------------- regras de monitoramento
function situacaoMonitor(c, agora = Date.now()) {
  if (!c.chave_hash) return { monitor_status: "desligado", minutos_sem_sinal: null, alertas: [] };
  if (!c.hb_ultimo) return { monitor_status: "aguardando", minutos_sem_sinal: null, alertas: [] };
  const min = Math.floor((agora - Date.parse(c.hb_ultimo)) / 60000);
  let status = "verde";
  if (min > R.hb_vermelho_min) status = "vermelho";
  else if (min > R.hb_amarelo_min) status = "amarelo";
  const alertas = [];
  if (status !== "verde") alertas.push("Sem sinal há " + tempoHumano(min));
  if (c.hb_backup_ok === 0) alertas.push("Último backup falhou");
  if (c.hb_ultimo_backup) {
    const h = (agora - Date.parse(c.hb_ultimo_backup)) / 3600000;
    if (h > R.backup_max_horas) alertas.push("Backup atrasado (" + tempoHumano(Math.floor(h * 60)) + ")");
  } else if (c.hb_backup_ok !== null && c.hb_backup_ok !== undefined) {
    alertas.push("Nenhum backup informado");
  }
  if (c.hb_disco_livre_gb != null) {
    const pct = c.hb_disco_total_gb ? c.hb_disco_livre_gb / c.hb_disco_total_gb : 1;
    if (c.hb_disco_livre_gb < R.disco_min_gb || pct < 0.1) alertas.push("Disco quase cheio (" + Number(c.hb_disco_livre_gb).toFixed(1) + " GB livres)");
  }
  if (status === "verde" && alertas.length) status = "amarelo";
  return { monitor_status: status, minutos_sem_sinal: min, alertas };
}
function tempoHumano(min) {
  if (min < 60) return min + " min";
  const h = Math.floor(min / 60);
  return h < 48 ? h + " h" : Math.floor(h / 24) + " dias";
}

// ---------------------------------------------------------------- senhas
function scrypt(senha, salt) {
  return new Promise((ok, erro) => crypto.scrypt(String(senha), salt, 32, { N: 16384, r: 8, p: 1 },
    (e, k) => e ? erro(e) : ok(k.toString("base64"))));
}
async function gerarSenha(senha) { const salt = crypto.randomBytes(16).toString("base64"); return { salt, hash: await scrypt(senha, salt) }; }
async function confereSenha(u, senha) {
  const h = Buffer.from(await scrypt(senha, u.salt), "base64");
  const esperado = Buffer.from(u.hash, "base64");
  return h.length === esperado.length && crypto.timingSafeEqual(h, esperado);
}
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

// cria o admin no primeiro uso; na Vercel a senha vem de ADMIN_SENHA
async function garantirAdmin() {
  if (await bd.um("SELECT id FROM usuarios LIMIT 1")) return null;
  if (MODO_TESTE) {
    const demo = require("./demo");
    const { salt, hash } = await gerarSenha(demo.SENHA);
    try { await bd.exec("INSERT INTO usuarios (usuario, nome, salt, hash, criado_em) VALUES (?,?,?,?,?)", [demo.USUARIO, "Administrador", salt, hash, agoraIso()]); }
    catch { return null; }
    await demo.semear(bd, sha256);
    return demo.SENHA;
  }
  if (NA_VERCEL && !env.ADMIN_SENHA) return null; // sem senha definida não cria nada
  const senha = env.ADMIN_SENHA || crypto.randomBytes(9).toString("base64url");
  const { salt, hash } = await gerarSenha(senha);
  try {
    await bd.exec("INSERT INTO usuarios (usuario, nome, salt, hash, criado_em) VALUES (?,?,?,?,?)", ["admin", "Administrador", salt, hash, agoraIso()]);
  } catch { return null; } // outra instância criou ao mesmo tempo
  return env.ADMIN_SENHA ? "(a definida em ADMIN_SENHA)" : senha;
}

// ---------------------------------------------------------------- HTTP utilitários
class ErroHttp extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const falha = (status, msg) => { throw new ErroHttp(status, msg); };

const CABECALHOS_SEGURANCA = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
};
function enviar(res, status, corpo, extra = {}) {
  res.writeHead(status, { ...CABECALHOS_SEGURANCA, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra });
  res.end(JSON.stringify(corpo));
}
function corpoJaLido(req) {
  // na Vercel, os "helpers" leem o corpo antes de chamar a função e deixam em req.body
  if (!req.readableEnded && !req.complete) return null;
  const d = Object.getOwnPropertyDescriptor(req, "body");
  if (!d) return null;
  let b;
  try { b = req.body; } catch { falha(400, "JSON inválido."); }
  if (b === undefined || b === null) return Buffer.alloc(0);
  if (Buffer.isBuffer(b)) return b;
  if (typeof b === "string") return Buffer.from(b);
  return Buffer.from(JSON.stringify(b));
}
function lerCorpo(req, limite) {
  const pronto = corpoJaLido(req);
  if (pronto) {
    if (pronto.length > limite) return Promise.reject(new ErroHttp(413, "Arquivo ou dados grandes demais."));
    return Promise.resolve(pronto);
  }
  return new Promise((ok, erro) => {
    const partes = []; let tam = 0;
    req.on("data", (c) => {
      tam += c.length;
      if (tam > limite) { erro(new ErroHttp(413, "Arquivo ou dados grandes demais.")); req.destroy(); return; }
      partes.push(c);
    });
    req.on("end", () => ok(Buffer.concat(partes)));
    req.on("error", erro);
  });
}
async function lerJson(req, limite = 256 * 1024) {
  const buf = await lerCorpo(req, limite);
  if (!buf.length) return {};
  if (buf.length > limite) falha(413, "Dados grandes demais.");
  try { return JSON.parse(buf.toString("utf8")); } catch { falha(400, "JSON inválido."); }
}
function ipDe(req) {
  if (CONFIAR_PROXY && req.headers["x-forwarded-for"]) return String(req.headers["x-forwarded-for"]).split(",")[0].trim();
  return req.socket?.remoteAddress || "";
}
function cookies(req) {
  const out = {};
  for (const p of String(req.headers.cookie || "").split(";")) {
    const i = p.indexOf("="); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  }
  return out;
}

// validação
function texto(v, max = 500, obrigatorio = false, nome = "campo") {
  if (v === undefined || v === null || v === "") { if (obrigatorio) falha(400, `Preencha ${nome}.`); return null; }
  const s = String(v).trim();
  if (obrigatorio && !s) falha(400, `Preencha ${nome}.`);
  return s.slice(0, max) || null;
}
function data(v, obrigatorio = false, nome = "a data") {
  if (!v) { if (obrigatorio) falha(400, `Informe ${nome}.`); return null; }
  if (!RE_DATA.test(v) || isNaN(Date.parse(v))) falha(400, `Data inválida em ${nome}.`);
  return v;
}
function numero(v, padrao = 0, nome = "valor") {
  if (v === undefined || v === null || v === "") return padrao;
  const n = Number(String(v).replace(",", "."));
  if (!Number.isFinite(n) || n < 0) falha(400, `Número inválido em ${nome}.`);
  return n;
}
function inteiro(v, padrao, min, max, nome) {
  if (v === undefined || v === null || v === "") return padrao;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) falha(400, `${nome} deve ser um número entre ${min} e ${max}.`);
  return n;
}

// ---------------------------------------------------------------- tentativas de login (no banco, vale para todas as instâncias)
async function verificaBloqueio(ip) {
  const t = await bd.um("SELECT ate FROM falhas_login WHERE ip = ?", [ip]);
  if (t?.ate && t.ate > agoraIso()) falha(429, "Muitas tentativas. Aguarde alguns minutos e tente de novo.");
}
async function registraFalha(ip) {
  const t = await bd.um("SELECT n FROM falhas_login WHERE ip = ?", [ip]);
  const n = (t?.n || 0) + 1;
  const bloqueia = n >= 5;
  await bd.exec("INSERT INTO falhas_login (ip, n, ate) VALUES (?,?,?) ON CONFLICT (ip) DO UPDATE SET n = excluded.n, ate = excluded.ate",
    [ip, bloqueia ? 0 : n, bloqueia ? new Date(Date.now() + 5 * 60000).toISOString() : null]);
}

// ---------------------------------------------------------------- dados montados
async function clienteOu404(id) {
  const c = await bd.um("SELECT * FROM clientes WHERE id = ?", [Number(id)]);
  if (!c) falha(404, "Cliente não encontrado.");
  return c;
}
function clientePublico(c, vendas, assinaturas) {
  const { chave_hash, ...resto } = c;
  const ativas = assinaturas.filter((a) => a.status === "ativa");
  return {
    ...resto,
    monitorado: !!chave_hash,
    ...suporteDoCliente(vendas),
    ...situacaoMonitor(c),
    assinaturas_ativas: ativas.length,
    mensalidade: ativas.reduce((s, a) => s + a.valor_mensal, 0),
  };
}
async function listaClientes() {
  const [clientes, vendas, assin] = await Promise.all([
    bd.todos("SELECT * FROM clientes ORDER BY lower(nome)"),
    bd.todos("SELECT * FROM vendas"),
    bd.todos("SELECT * FROM assinaturas"),
  ]);
  const porCli = (l) => { const m = new Map(); for (const x of l) { if (!m.has(x.cliente_id)) m.set(x.cliente_id, []); m.get(x.cliente_id).push(x); } return m; };
  const vm = porCli(vendas), am = porCli(assin);
  return clientes.map((c) => clientePublico(c, vm.get(c.id) || [], am.get(c.id) || []));
}

const ordemMonitor = (s) => ({ vermelho: 0, amarelo: 1, aguardando: 2, verde: 3 }[s] ?? 4);
async function painel() {
  const dHoje = hoje();
  const [clientes, vendasBrutas, assin] = await Promise.all([
    listaClientes(),
    bd.todos("SELECT v.*, c.nome AS cliente FROM vendas v JOIN clientes c ON c.id = v.cliente_id"),
    bd.todos("SELECT a.*, c.nome AS cliente FROM assinaturas a JOIN clientes c ON c.id = a.cliente_id WHERE a.status = 'ativa'"),
  ]);
  const vendas = vendasBrutas.map(comSuporte);
  const ativosCli = clientes.filter((c) => c.ativo);
  const mesAtual = dHoje.slice(0, 7);
  const vendasMes = vendas.filter((v) => v.data_venda.startsWith(mesAtual));
  const [ano, mes] = mesAtual.split("-").map(Number);
  const meses = [];
  for (let i = 11; i >= 0; i--) meses.push(new Date(Date.UTC(ano, mes - 1 - i, 1)).toISOString().slice(0, 7));
  const vendasPorMes = meses.map((m) => {
    const l = vendas.filter((v) => v.data_venda.startsWith(m));
    return { mes: m, quantidade: l.length, valor: l.reduce((s, v) => s + v.valor, 0) };
  });
  const comVenda = clientes.filter((c) => c.suporte_status !== "sem_venda");
  const contar = (st) => comVenda.filter((c) => c.suporte_status === st).length;
  const resumoCli = (c) => ({ id: c.id, nome: c.nome, cidade: c.cidade, telefone: c.telefone, suporte_fim: c.suporte_fim, dias_restantes: c.dias_restantes, suporte_status: c.suporte_status });
  const monitorados = clientes.filter((c) => c.monitorado);
  const mon = { verde: 0, amarelo: 0, vermelho: 0, aguardando: 0 };
  for (const c of monitorados) mon[c.monitor_status]++;
  return {
    hoje: dHoje,
    aviso_dias: R.aviso_dias,
    mapa: ativosCli.map((c) => ({ c, l: localizar(c.cidade, c.uf) })).filter((x) => x.l).map(({ c, l }) => ({
      id: c.id, nome: c.nome, cidade: c.cidade, uf: l.uf, lat: l.lat, lng: l.lng, preciso: l.preciso,
      suporte_status: c.suporte_status, monitor_status: c.monitor_status, mensalidade: c.mensalidade,
    })),
    sem_local: ativosCli.filter((c) => !localizar(c.cidade, c.uf)).length,
    totais: {
      clientes: ativosCli.length,
      assinaturas_ativas: assin.length,
      receita_mensal: assin.reduce((s, a) => s + a.valor_mensal, 0),
      vendas_12m_valor: vendasPorMes.reduce((s, m) => s + m.valor, 0),
      vendas_12m_qtd: vendasPorMes.reduce((s, m) => s + m.quantidade, 0),
      vendas_mes_anterior_valor: vendasPorMes[10].valor,
      sem_venda: clientes.filter((c) => c.ativo && c.suporte_status === "sem_venda").length,
      vendas_mes_qtd: vendasMes.length,
      vendas_mes_valor: vendasMes.reduce((s, v) => s + v.valor, 0),
      suportes_ativos: contar("ativo") + contar("vencendo"),
      suportes_vencendo: contar("vencendo"),
      suportes_vencidos: contar("vencido"),
      monitor: mon,
      monitorados: monitorados.length,
    },
    vendas_por_mes: vendasPorMes,
    suportes_vencendo: comVenda.filter((c) => c.suporte_status === "vencendo").sort((a, b) => a.dias_restantes - b.dias_restantes).map(resumoCli),
    suportes_vencidos: comVenda.filter((c) => c.suporte_status === "vencido").sort((a, b) => b.dias_restantes - a.dias_restantes).map(resumoCli),
    monitor: monitorados
      .map((c) => ({ id: c.id, nome: c.nome, monitor_status: c.monitor_status, minutos_sem_sinal: c.minutos_sem_sinal, alertas: c.alertas, hb_ultimo: c.hb_ultimo, hb_versao: c.hb_versao, hb_ultimo_backup: c.hb_ultimo_backup, hb_disco_livre_gb: c.hb_disco_livre_gb }))
      .sort((a, b) => ordemMonitor(a.monitor_status) - ordemMonitor(b.monitor_status) || a.nome.localeCompare(b.nome)),
    ultimas_vendas: vendas.sort((a, b) => b.data_venda.localeCompare(a.data_venda) || b.id - a.id).slice(0, 8),
  };
}

// ---------------------------------------------------------------- contratos
const TIPOS_ARQUIVO = {
  ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const EXIBE_NO_NAVEGADOR = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);
function confereAssinatura(buf, ext) {
  const ini = buf.subarray(0, 8);
  if (ext === ".pdf") return ini.subarray(0, 5).toString("latin1") === "%PDF-";
  if (ext === ".png") return ini.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === ".jpg" || ext === ".jpeg") return ini[0] === 0xff && ini[1] === 0xd8;
  if (ext === ".webp") return buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP";
  if (ext === ".docx") return ini[0] === 0x50 && ini[1] === 0x4b;
  if (ext === ".doc") return ini.equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  return false;
}
function nomeArquivoSeguro(nome) {
  const limpo = String(nome || "").replace(/[\\/\r\n"]/g, "_").trim().slice(0, 200);
  const ext = path.extname(limpo).toLowerCase();
  if (!limpo || !TIPOS_ARQUIVO[ext]) falha(400, "Formato não aceito. Envie PDF, imagem (JPG, PNG, WEBP) ou Word (DOC, DOCX).");
  return { nome: limpo, ext, tipo: TIPOS_ARQUIVO[ext] };
}
function metadadosContrato(fonte, nomeOriginal, ext) {
  return {
    titulo: texto(fonte.titulo, 160) || path.basename(nomeOriginal, ext),
    data_assinatura: data(fonte.data_assinatura, false, "a data de assinatura"),
    validade: data(fonte.validade, false, "a validade"),
    observacoes: texto(fonte.observacoes, 2000),
  };
}
async function gravarContrato(clienteId, m, arquivo, nomeOriginal, tipo, tamanho) {
  return bd.inserir("INSERT INTO contratos (cliente_id, titulo, data_assinatura, validade, arquivo, nome_original, tipo, tamanho, observacoes, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?)",
    [clienteId, m.titulo, m.data_assinatura, m.validade, arquivo, nomeOriginal, tipo, tamanho, m.observacoes, agoraIso()]);
}

// ---------------------------------------------------------------- rotas
const rotas = [];
const rota = (metodo, padrao, fn, publica = false) => {
  const chaves = [];
  const re = new RegExp("^" + padrao.replace(/:(\w+)/g, (_, k) => { chaves.push(k); return "(\\d+)"; }) + "$");
  rotas.push({ metodo, re, chaves, fn, publica });
};

rota("GET", "/api/saude", ({ res }) => enviar(res, 200, { ok: true, versao: VERSAO, hora: agoraIso(), node: process.version, banco: bd.usandoPostgres() ? "postgres" : MODO_TESTE && NA_VERCEL ? "teste-memoria" : "sqlite", ...(MODO_TESTE ? { teste: { usuario: "admin", senha: require("./demo").SENHA } } : {}) }), true);

rota("POST", "/api/login", async ({ req, res }) => {
  const ip = ipDe(req);
  await verificaBloqueio(ip);
  const b = await lerJson(req);
  const u = await bd.um("SELECT * FROM usuarios WHERE usuario = ?", [String(b.usuario || "").trim().toLowerCase()]);
  if (!u || !(await confereSenha(u, b.senha || ""))) { await registraFalha(ip); falha(401, "Usuário ou senha incorretos."); }
  await bd.exec("DELETE FROM falhas_login WHERE ip = ?", [ip]);
  enviar(res, 200, { usuario: u.usuario, nome: u.nome }, { "Set-Cookie": cookieSessao(criarToken(u)) });
}, true);

// heartbeat: o sistema instalado no cliente manda um sinal a cada 15–30 minutos
rota("POST", "/api/heartbeat", async ({ req, res }) => {
  const auth = String(req.headers.authorization || "");
  const chave = auth.startsWith("Bearer ") ? auth.slice(7).trim() : String(req.headers["x-chave-cliente"] || "").trim();
  if (!chave) falha(401, "Chave do cliente ausente.");
  const c = await bd.um("SELECT id, hb_ultimo FROM clientes WHERE chave_hash = ?", [sha256(chave)]);
  if (!c) falha(401, "Chave inválida.");
  if (c.hb_ultimo && Date.now() - Date.parse(c.hb_ultimo) < 20000) falha(429, "Sinal recebido há pouco. Envie no máximo um por minuto.");

  const b = await lerJson(req, 4096);
  // só dados técnicos; qualquer outro campo é ignorado
  const versao = texto(b.versao, 40);
  const sistema = texto(b.sistema, 80);
  let ultimoBackup = null;
  if (b.ultimo_backup) { const t = Date.parse(b.ultimo_backup); if (!isNaN(t)) ultimoBackup = new Date(t).toISOString(); }
  const backupOk = typeof b.backup_ok === "boolean" ? (b.backup_ok ? 1 : 0) : null;
  const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e6 ? v : null);
  const livre = num(b.disco_livre_gb), total = num(b.disco_total_gb);
  const agora = agoraIso();
  await bd.exec("INSERT INTO heartbeats (cliente_id, recebido_em, versao, ultimo_backup, backup_ok, disco_livre_gb, disco_total_gb, sistema) VALUES (?,?,?,?,?,?,?,?)",
    [c.id, agora, versao, ultimoBackup, backupOk, livre, total, sistema]);
  await bd.exec(`UPDATE clientes SET hb_ultimo = ?, hb_versao = ?, hb_ultimo_backup = ?, hb_backup_ok = ?,
     hb_disco_livre_gb = ?, hb_disco_total_gb = ?, hb_sistema = ? WHERE id = ?`, [agora, versao, ultimoBackup, backupOk, livre, total, sistema, c.id]);
  if (Math.random() < 0.02) await limpeza(); // de vez em quando apaga sinais antigos
  enviar(res, 200, { ok: true, recebido_em: agora, proximo_em_minutos: 15 });
}, true);

// sessão
rota("POST", "/api/logout", async ({ req, res }) => {
  enviar(res, 200, { ok: true }, { "Set-Cookie": cookieSessao("") });
});
rota("GET", "/api/eu", ({ res, usuario, arq }) => enviar(res, 200, {
  usuario: usuario.usuario, nome: usuario.nome,
  config: {
    suporte_dias: R.suporte_dias, aviso_dias: R.aviso_dias, hb_amarelo_min: R.hb_amarelo_min, hb_vermelho_min: R.hb_vermelho_min,
    backup_max_horas: R.backup_max_horas, disco_min_gb: R.disco_min_gb, teste: MODO_TESTE, armazenamento: arq.modo, max_arquivo: arq.modo === "local" && NA_VERCEL ? MAX_ARQUIVO_FUNCAO : MAX_ARQUIVO,
  },
}));
rota("POST", "/api/senha", async ({ req, res, usuario }) => {
  const b = await lerJson(req);
  if (!(await confereSenha(usuario, b.atual || ""))) falha(400, "A senha atual não confere.");
  if (String(b.nova || "").length < 8) falha(400, "A nova senha precisa de pelo menos 8 caracteres.");
  const { salt, hash } = await gerarSenha(b.nova);
  await bd.exec("UPDATE usuarios SET salt = ?, hash = ? WHERE id = ?", [salt, hash, usuario.id]);
  enviar(res, 200, { ok: true }, { "Set-Cookie": cookieSessao(criarToken({ ...usuario, salt, hash })) });
});

// regras de uso (editáveis em Configurações)
rota("GET", "/api/regras", ({ res }) => enviar(res, 200, { regras: R, padrao: REGRAS_PADRAO }));
rota("PUT", "/api/regras", async ({ req, res }) => {
  const b = await lerJson(req);
  const novas = {};
  for (const [chave, [min, max, nome]] of Object.entries(LIMITES_REGRAS)) novas[chave] = inteiro(b[chave], R[chave], min, max, nome);
  if (novas.hb_vermelho_min <= novas.hb_amarelo_min) falha(400, "O tempo do vermelho precisa ser maior que o do amarelo.");
  if (novas.aviso_dias >= novas.suporte_dias) falha(400, "O aviso de vencimento precisa ser menor que os dias de suporte.");
  let vendasAtualizadas = 0;
  if (b.aplicar_vendas && novas.suporte_dias !== R.suporte_dias) {
    const n = await bd.um("SELECT count(*) AS n FROM vendas WHERE suporte_dias = ?", [R.suporte_dias]);
    vendasAtualizadas = Number(n?.n || 0);
    await bd.exec("UPDATE vendas SET suporte_dias = ? WHERE suporte_dias = ?", [novas.suporte_dias, R.suporte_dias]);
  }
  for (const [chave, valor] of Object.entries(novas)) {
    await bd.exec("INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor", [chave, String(valor)]);
  }
  Object.assign(R, novas);
  enviar(res, 200, { ok: true, regras: R, vendas_atualizadas: vendasAtualizadas });
});

// usuários
rota("GET", "/api/usuarios", async ({ res }) => enviar(res, 200, await bd.todos("SELECT id, usuario, nome, criado_em FROM usuarios ORDER BY usuario")));
rota("POST", "/api/usuarios", async ({ req, res }) => {
  const b = await lerJson(req);
  const usuario = texto(b.usuario, 40, true, "o usuário").toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) falha(400, "Usuário: use de 3 a 40 letras minúsculas, números, ponto, hífen ou sublinhado.");
  const nome = texto(b.nome, 80, true, "o nome");
  if (String(b.senha || "").length < 8) falha(400, "A senha precisa de pelo menos 8 caracteres.");
  if (await bd.um("SELECT id FROM usuarios WHERE usuario = ?", [usuario])) falha(409, "Já existe um usuário com esse nome.");
  const { salt, hash } = await gerarSenha(b.senha);
  await bd.exec("INSERT INTO usuarios (usuario, nome, salt, hash, criado_em) VALUES (?,?,?,?,?)", [usuario, nome, salt, hash, agoraIso()]);
  enviar(res, 201, { ok: true });
});
rota("DELETE", "/api/usuarios/:id", async ({ res, usuario, p }) => {
  if (Number(p.id) === usuario.id) falha(400, "Você não pode excluir o seu próprio usuário.");
  await bd.exec("DELETE FROM usuarios WHERE id = ?", [Number(p.id)]);
  enviar(res, 200, { ok: true });
});

// painel
rota("GET", "/api/painel", async ({ res }) => enviar(res, 200, await painel()));

// clientes
function camposCliente(b) {
  return [
    texto(b.nome, 120, true, "o nome do cliente"), texto(b.documento, 30), texto(b.responsavel, 80),
    texto(b.telefone, 30), texto(b.email, 120), texto(b.endereco, 200), texto(b.cidade, 80),
    (siglaDe(b.uf) || texto(b.uf, 2)?.toUpperCase()) ?? null, texto(b.observacoes, 4000), b.ativo === false || b.ativo === 0 ? 0 : 1,
  ];
}
rota("GET", "/api/clientes", async ({ res }) => enviar(res, 200, await listaClientes()));
rota("POST", "/api/clientes", async ({ req, res }) => {
  const f = camposCliente(await lerJson(req)); const t = agoraIso();
  const id = await bd.inserir(`INSERT INTO clientes (nome, documento, responsavel, telefone, email, endereco, cidade, uf, observacoes, ativo, criado_em, atualizado_em)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, [...f, t, t]);
  enviar(res, 201, { id });
});
rota("GET", "/api/clientes/:id", async ({ res, p }) => {
  const c = await clienteOu404(p.id);
  const [vendas, assinaturas, contratos, atendimentos, heartbeats] = await Promise.all([
    bd.todos("SELECT * FROM vendas WHERE cliente_id = ? ORDER BY data_venda DESC, id DESC", [c.id]),
    bd.todos("SELECT * FROM assinaturas WHERE cliente_id = ? ORDER BY CASE WHEN status = 'ativa' THEN 0 ELSE 1 END, inicio DESC", [c.id]),
    bd.todos("SELECT id, titulo, data_assinatura, validade, nome_original, tipo, tamanho, observacoes, criado_em FROM contratos WHERE cliente_id = ? ORDER BY COALESCE(data_assinatura, criado_em) DESC", [c.id]),
    bd.todos("SELECT * FROM atendimentos WHERE cliente_id = ? ORDER BY data DESC, id DESC", [c.id]),
    bd.todos("SELECT * FROM heartbeats WHERE cliente_id = ? ORDER BY recebido_em DESC LIMIT 50", [c.id]),
  ]);
  enviar(res, 200, { cliente: clientePublico(c, vendas, assinaturas), vendas: vendas.map(comSuporte), assinaturas, contratos, atendimentos, heartbeats });
});
rota("PUT", "/api/clientes/:id", async ({ req, res, p }) => {
  const c = await clienteOu404(p.id);
  const f = camposCliente(await lerJson(req));
  await bd.exec("UPDATE clientes SET nome=?, documento=?, responsavel=?, telefone=?, email=?, endereco=?, cidade=?, uf=?, observacoes=?, ativo=?, atualizado_em=? WHERE id=?", [...f, agoraIso(), c.id]);
  enviar(res, 200, { ok: true });
});
rota("DELETE", "/api/clientes/:id", async ({ res, p, arq }) => {
  const c = await clienteOu404(p.id);
  const arquivos = await bd.todos("SELECT arquivo FROM contratos WHERE cliente_id = ?", [c.id]);
  await bd.exec("DELETE FROM clientes WHERE id = ?", [c.id]);
  await Promise.all(arquivos.map((a) => arq.apagar(a.arquivo).catch(() => {})));
  enviar(res, 200, { ok: true });
});

// chave de monitoramento: mostrada uma única vez
rota("POST", "/api/clientes/:id/chave", async ({ res, p }) => {
  const c = await clienteOu404(p.id);
  const chave = "hb_" + crypto.randomBytes(24).toString("base64url");
  await bd.exec("UPDATE clientes SET chave_hash = ?, chave_prefixo = ?, chave_criada_em = ? WHERE id = ?", [sha256(chave), chave.slice(0, 7), agoraIso(), c.id]);
  enviar(res, 200, { chave });
});
rota("DELETE", "/api/clientes/:id/chave", async ({ res, p }) => {
  const c = await clienteOu404(p.id);
  await bd.exec("UPDATE clientes SET chave_hash = NULL, chave_prefixo = NULL, chave_criada_em = NULL WHERE id = ?", [c.id]);
  enviar(res, 200, { ok: true });
});

// vendas
const FORMAS_PAGAMENTO = ["pix", "boleto", "credito", "debito", "dinheiro", "transferencia", "outro"];
function camposVenda(b) {
  const forma = b.forma_pagamento ? String(b.forma_pagamento) : null;
  if (forma && !FORMAS_PAGAMENTO.includes(forma)) falha(400, "Forma de pagamento inválida.");
  const parcelas = forma === "credito" || forma === "boleto" ? inteiro(b.parcelas, 1, 1, 48, "Parcelas") : null;
  return [
    data(b.data_venda, true, "a data da venda"), texto(b.descricao, 200, true, "o que foi vendido"),
    numero(b.valor, 0, "valor"), inteiro(b.suporte_dias, R.suporte_dias, 0, 3650, "Dias de suporte"), texto(b.observacoes, 2000),
    forma, parcelas,
  ];
}
rota("POST", "/api/clientes/:id/vendas", async ({ req, res, p }) => {
  const c = await clienteOu404(p.id); const f = camposVenda(await lerJson(req));
  const id = await bd.inserir("INSERT INTO vendas (cliente_id, data_venda, descricao, valor, suporte_dias, observacoes, forma_pagamento, parcelas, criado_em) VALUES (?,?,?,?,?,?,?,?,?)", [c.id, ...f, agoraIso()]);
  enviar(res, 201, { id });
});
rota("PUT", "/api/vendas/:id", async ({ req, res, p }) => {
  const f = camposVenda(await lerJson(req));
  if (!(await bd.exec("UPDATE vendas SET data_venda=?, descricao=?, valor=?, suporte_dias=?, observacoes=?, forma_pagamento=?, parcelas=? WHERE id=?", [...f, Number(p.id)]))) falha(404, "Venda não encontrada.");
  enviar(res, 200, { ok: true });
});
rota("DELETE", "/api/vendas/:id", async ({ res, p }) => { await bd.exec("DELETE FROM vendas WHERE id = ?", [Number(p.id)]); enviar(res, 200, { ok: true }); });

// assinaturas
function camposAssinatura(b) {
  return [
    texto(b.plano, 120, true, "o plano"), numero(b.valor_mensal, 0, "valor mensal"),
    data(b.inicio, true, "o início"), data(b.fim, false, "o fim"),
    inteiro(b.dia_vencimento, null, 1, 31, "Dia de vencimento"),
    ["ativa", "pausada", "cancelada"].includes(b.status) ? b.status : "ativa", texto(b.observacoes, 2000),
  ];
}
rota("POST", "/api/clientes/:id/assinaturas", async ({ req, res, p }) => {
  const c = await clienteOu404(p.id); const f = camposAssinatura(await lerJson(req));
  const id = await bd.inserir("INSERT INTO assinaturas (cliente_id, plano, valor_mensal, inicio, fim, dia_vencimento, status, observacoes, criado_em) VALUES (?,?,?,?,?,?,?,?,?)", [c.id, ...f, agoraIso()]);
  enviar(res, 201, { id });
});
rota("PUT", "/api/assinaturas/:id", async ({ req, res, p }) => {
  const f = camposAssinatura(await lerJson(req));
  if (!(await bd.exec("UPDATE assinaturas SET plano=?, valor_mensal=?, inicio=?, fim=?, dia_vencimento=?, status=?, observacoes=? WHERE id=?", [...f, Number(p.id)]))) falha(404, "Assinatura não encontrada.");
  enviar(res, 200, { ok: true });
});
rota("DELETE", "/api/assinaturas/:id", async ({ res, p }) => { await bd.exec("DELETE FROM assinaturas WHERE id = ?", [Number(p.id)]); enviar(res, 200, { ok: true }); });

// contratos — modo local: o arquivo vem no corpo; os dados, no endereço
rota("POST", "/api/clientes/:id/contratos", async ({ req, res, p, url, arq }) => {
  if (arq.modo !== "local") falha(400, "Neste servidor os contratos são enviados direto para o Vercel Blob.");
  const c = await clienteOu404(p.id);
  const { nome, ext, tipo } = nomeArquivoSeguro(url.searchParams.get("nome"));
  const m = metadadosContrato(Object.fromEntries(url.searchParams), nome, ext);
  const buf = await lerCorpo(req, NA_VERCEL ? MAX_ARQUIVO_FUNCAO : MAX_ARQUIVO);
  if (!buf.length) falha(400, "Arquivo vazio.");
  if (!confereAssinatura(buf, ext)) falha(400, "O conteúdo do arquivo não corresponde à extensão " + ext + ".");
  const arquivo = `${c.id}-${crypto.randomBytes(12).toString("hex")}${ext}`;
  await arq.salvar(arquivo, buf);
  enviar(res, 201, { id: await gravarContrato(c.id, m, arquivo, nome, tipo, buf.length) });
});

// contratos — modo Vercel Blob, passo 1: libera o envio direto do navegador para o Blob
// (o registro no banco é feito pelo passo 2, então não precisamos do aviso de conclusão do Blob)
rota("POST", "/api/contratos/envio", async (ctx) => {
  const { req, res } = ctx;
  const corpo = await lerJson(req, 64 * 1024);
  const { handleUpload } = require("@vercel/blob/client");
  if (corpo.type === "blob.generate-client-token") {
    await exigirSessao(ctx); // só quem está logado pode enviar
  }
  const resposta = await handleUpload({
    body: corpo,
    request: req,
    onBeforeGenerateToken: async (pathname) => {
      const m = /^contratos\/(\d+)\/[^/]+$/.exec(pathname);
      if (!m) falha(400, "Caminho de arquivo inválido.");
      await clienteOu404(m[1]);
      const { tipo } = nomeArquivoSeguro(path.basename(pathname));
      return { allowedContentTypes: [tipo], maximumSizeInBytes: MAX_ARQUIVO, addRandomSuffix: true };
    },
  });
  enviar(res, 200, resposta);
}, true);

// contratos — modo Vercel Blob, passo 2: confere o arquivo enviado e registra o contrato
rota("POST", "/api/clientes/:id/contratos/registrar", async ({ req, res, p, arq }) => {
  if (arq.modo !== "blob") falha(400, "Envio direto ao Blob não está ligado neste servidor.");
  const c = await clienteOu404(p.id);
  const b = await lerJson(req);
  const caminho = String(b.arquivo || "");
  if (!new RegExp(`^contratos/${c.id}/[^/]+$`).test(caminho)) falha(400, "Arquivo inválido.");
  const { nome, ext, tipo } = nomeArquivoSeguro(b.nome);
  const m = metadadosContrato(b, nome, ext);
  const info = await arq.info(caminho);
  if (!info) falha(400, "O arquivo não chegou ao armazenamento. Tente enviar de novo.");
  if (info.size > MAX_ARQUIVO) { await arq.apagar(caminho); falha(400, "O arquivo passa de 20 MB."); }
  if (!confereAssinatura(await arq.inicio(caminho), ext)) { await arq.apagar(caminho); falha(400, "O conteúdo do arquivo não corresponde à extensão " + ext + "."); }
  if (await bd.um("SELECT id FROM contratos WHERE arquivo = ?", [caminho])) falha(409, "Esse arquivo já foi registrado.");
  enviar(res, 201, { id: await gravarContrato(c.id, m, caminho, nome, tipo, info.size) });
});

rota("GET", "/api/contratos/:id/arquivo", async ({ res, p, url, arq }) => {
  const k = await bd.um("SELECT * FROM contratos WHERE id = ?", [Number(p.id)]);
  if (!k) falha(404, "Contrato não encontrado.");
  const conteudo = await arq.ler(k.arquivo);
  if (!conteudo) falha(404, "O arquivo deste contrato não foi encontrado no armazenamento.");
  const baixar = url.searchParams.get("baixar") === "1" || !EXIBE_NO_NAVEGADOR.has(k.tipo);
  const nomeAscii = k.nome_original.replace(/[^\x20-\x7e]/g, "_");
  res.writeHead(200, {
    ...CABECALHOS_SEGURANCA,
    "X-Frame-Options": "SAMEORIGIN",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
    "Content-Type": k.tipo, "Cache-Control": "private, no-store",
    "Content-Disposition": `${baixar ? "attachment" : "inline"}; filename="${nomeAscii}"; filename*=UTF-8''${encodeURIComponent(k.nome_original)}`,
  });
  await new Promise((ok, erro) => { conteudo.stream.on("error", erro); res.on("finish", ok); res.on("close", ok); conteudo.stream.pipe(res); });
});
rota("PUT", "/api/contratos/:id", async ({ req, res, p }) => {
  const b = await lerJson(req);
  const n = await bd.exec("UPDATE contratos SET titulo=?, data_assinatura=?, validade=?, observacoes=? WHERE id=?",
    [texto(b.titulo, 160, true, "o título"), data(b.data_assinatura), data(b.validade), texto(b.observacoes, 2000), Number(p.id)]);
  if (!n) falha(404, "Contrato não encontrado.");
  enviar(res, 200, { ok: true });
});
rota("DELETE", "/api/contratos/:id", async ({ res, p, arq }) => {
  const k = await bd.um("SELECT arquivo FROM contratos WHERE id = ?", [Number(p.id)]);
  if (k) { await bd.exec("DELETE FROM contratos WHERE id = ?", [Number(p.id)]); await arq.apagar(k.arquivo).catch(() => {}); }
  enviar(res, 200, { ok: true });
});

// atendimentos
rota("POST", "/api/clientes/:id/atendimentos", async ({ req, res, p, usuario }) => {
  const c = await clienteOu404(p.id); const b = await lerJson(req);
  const id = await bd.inserir("INSERT INTO atendimentos (cliente_id, data, canal, descricao, usuario, criado_em) VALUES (?,?,?,?,?,?)",
    [c.id, data(b.data, false) || hoje(), texto(b.canal, 40), texto(b.descricao, 4000, true, "a descrição"), usuario.nome, agoraIso()]);
  enviar(res, 201, { id });
});
rota("DELETE", "/api/atendimentos/:id", async ({ res, p }) => { await bd.exec("DELETE FROM atendimentos WHERE id = ?", [Number(p.id)]); enviar(res, 200, { ok: true }); });

// ---------------------------------------------------------------- sessão e despacho
// sessão sem estado: o cookie é assinado (HMAC), então funciona em qualquer instância da Vercel,
// mesmo no modo de teste em que cada instância tem o próprio banco em memória
const SEGREDO_SESSAO = crypto.createHash("sha256").update("heda-sessao|" + (env.SESSAO_SEGREDO || env.DATABASE_URL || env.BLOB_READ_WRITE_TOKEN || env.ADMIN_SENHA || env.VERCEL_PROJECT_ID || DADOS)).digest();
const assinar = (dados) => crypto.createHmac("sha256", SEGREDO_SESSAO).update(dados).digest("base64url");
// trocar a senha derruba as sessões antigas (no modo de teste cada instância cria o admin de novo, então não confere)
const marcaSenha = (u) => MODO_TESTE ? "teste" : sha256(u.hash + u.salt).slice(0, 12);
function criarToken(u) {
  const dados = Buffer.from(JSON.stringify({ u: u.id, s: marcaSenha(u), e: Date.now() + SESSAO_MS })).toString("base64url");
  return dados + "." + assinar(dados);
}
function lerToken(t) {
  const [dados, ass] = String(t || "").split(".");
  if (!dados || !ass) return null;
  const esperado = Buffer.from(assinar(dados)), recebido = Buffer.from(ass);
  if (esperado.length !== recebido.length || !crypto.timingSafeEqual(esperado, recebido)) return null;
  try { const p = JSON.parse(Buffer.from(dados, "base64url").toString()); return p.e > Date.now() ? p : null; } catch { return null; }
}
const cookieSessao = (token) => `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${token ? SESSAO_MS / 1000 : 0}${COOKIE_SEGURO ? "; Secure" : ""}`;
async function exigirSessao(ctx) {
  const p = lerToken(cookies(ctx.req).sid);
  if (!p) falha(401, "Sessão expirada. Entre de novo.");
  ctx.usuario = await bd.um("SELECT * FROM usuarios WHERE id = ?", [p.u]);
  if (!ctx.usuario || marcaSenha(ctx.usuario) !== p.s) falha(401, "Sessão expirada. Entre de novo.");
  // proteção contra requisições forjadas por outros sites
  if (ctx.req.method !== "GET" && ctx.req.headers["x-gestao"] !== "1") falha(403, "Requisição recusada.");
  // renova a sessão enquanto o sistema estiver em uso
  if (p.e - Date.now() < SESSAO_MS / 2) ctx.renovar = cookieSessao(criarToken(ctx.usuario));
}

async function limpeza() {
  await bd.exec("DELETE FROM heartbeats WHERE recebido_em < ?", [new Date(Date.now() - HB_RETENCAO_DIAS * 86400000).toISOString()]);
}

let adminVerificado = false;
async function tratarApi(req, res) {
  // na Vercel, a reescrita de /api/* para a função manda o caminho original em ?rota=
  const url = new URL(req.url, "http://local");
  let caminho = url.pathname;
  if (url.searchParams.has("__rota")) { caminho = "/api/" + url.searchParams.get("__rota"); url.searchParams.delete("__rota"); }
  try {
    const arq = preparar();
    if (!adminVerificado) {
      const senha = await garantirAdmin();
      if (senha) console.log(`\n  Primeiro acesso:  usuário admin   senha: ${senha}\n`);
      adminVerificado = !!(await bd.um("SELECT id FROM usuarios LIMIT 1"));
      if (!adminVerificado && caminho === "/api/login") falha(503, "Nenhum usuário criado ainda. Defina a variável ADMIN_SENHA na Vercel e faça um novo deploy.");
    }
    let achou = null; const p = {};
    for (const r of rotas) {
      const m = r.re.exec(caminho);
      if (!m) continue;
      if (r.metodo !== req.method) { achou = achou || "metodo"; continue; }
      r.chaves.forEach((k, i) => (p[k] = m[i + 1]));
      achou = r; break;
    }
    if (!achou) falha(404, "Endereço não encontrado.");
    if (achou === "metodo") falha(405, "Método não permitido.");
    await carregarRegras();
    const ctx = { req, res, p, url, arq };
    if (!achou.publica) { await exigirSessao(ctx); if (ctx.renovar) res.setHeader("Set-Cookie", ctx.renovar); }
    await achou.fn(ctx);
  } catch (e) {
    if (res.headersSent) { res.destroy(); return; }
    if (e instanceof ErroHttp) return enviar(res, e.status, { erro: e.message });
    if (e?.name?.startsWith?.("Blob")) { console.error(e); return enviar(res, 400, { erro: "Falha no armazenamento de arquivos: " + e.message }); }
    console.error(e);
    enviar(res, 500, { erro: "Erro interno. Tente de novo." });
  }
}

module.exports = {
  tratarApi, limpeza, garantirAdmin, gerarSenha, preparar, bd,
  situacaoSuporte, situacaoMonitor, suporteDoCliente, somaDias, difDias,
};
