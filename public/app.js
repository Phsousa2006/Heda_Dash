"use strict";
/* Gestão de Clientes — tela (JavaScript puro, sem bibliotecas) */

const app = document.getElementById("app");
let eu = null;

// ------------------------------------------------------------ utilitários
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const moeda = (n) => (n ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const moedaCurta = (n) => n >= 1000 ? "R$ " + (n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil" : moeda(n);
const dataBr = (d) => d ? d.slice(0, 10).split("-").reverse().join("/") : "—";
const dataHoraBr = (iso) => iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
const NOMES_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const mesBr = (m) => NOMES_MES[Number(m.slice(5, 7)) - 1] + "/" + m.slice(2, 4);
const tamanhoArq = (b) => b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
const hojeLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
function tempoDesde(iso) {
  if (!iso) return "nunca";
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `há ${h} h`;
  return `há ${Math.floor(h / 24)} dias`;
}
function diasTexto(n) {
  if (n == null) return "";
  if (n < 0) return `venceu há ${-n} ${-n === 1 ? "dia" : "dias"}`;
  if (n === 0) return "vence hoje";
  return `faltam ${n} ${n === 1 ? "dia" : "dias"}`;
}


// ------------------------------------------------------------ ícones (traço, estilo Lucide)
const ICONES = {
  painel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  clientes: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  config: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  busca: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  contrato: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  venda: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
  suporte: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  relogio: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  sinal: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  assinatura: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  grafico: '<path d="M3 3v18h18"/><path d="M7 16V11M12 16V7M17 16v-3"/>',
  conversa: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  usuario: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  chave: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  filtro: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  seta: '<path d="m9 18 6-6-6-6"/>',
  editar: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  fechar: '<path d="M18 6 6 18M6 6l12 12"/>',
  local: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  vazio: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
};
const ico = (n) => `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n] || ""}</svg>`;
const iniciais = (nome) => String(nome || "?").trim().split(/\s+/).filter((p) => p.length > 2 || /^[A-ZÀ-Ú]/.test(p)).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
const ESQUELETO = `<div class="esqueleto-tela"><div class="linha-kpi"><div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div></div><div class="esqueleto bloco"></div></div>`;

// enquanto a página rola, o mouse não dispara efeitos de "passar por cima" (deixa a rolagem lisa)
let fimRolagem = 0;
addEventListener("scroll", () => {
  if (!fimRolagem) document.documentElement.classList.add("rolando");
  clearTimeout(fimRolagem);
  fimRolagem = setTimeout(() => { document.documentElement.classList.remove("rolando"); fimRolagem = 0; }, 160);
}, { passive: true });

// ------------------------------------------------------------ efeitos: entrada em cascata, contadores e brilho
const semMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;
function contar(el) {
  const alvo = Number(el.dataset.contar), moedaFmt = el.dataset.formato === "moeda";
  const fmt = (v) => moedaFmt ? moeda(v) : Math.round(v).toLocaleString("pt-BR");
  if (semMovimento || !alvo) { el.textContent = fmt(alvo); return; }
  const ini = performance.now(), dur = 900;
  const passo = (t) => {
    const k = Math.min(1, (t - ini) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(alvo * e);
    if (k < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}
new MutationObserver(() => {
  let i = 0;
  app.querySelectorAll(".entra:not([data-animado])").forEach((el) => { el.dataset.animado = "1"; el.style.setProperty("--i", i++); });
  app.querySelectorAll("[data-contar]:not([data-animado])").forEach((el) => { el.dataset.animado = "1"; contar(el); });
  app.querySelectorAll("[data-b]:not([data-animado])").forEach((el) => { el.dataset.animado = "1"; el.style.setProperty("--i", el.dataset.b); });
}).observe(app, { childList: true, subtree: true });

const ETQ_SUPORTE = {
  ativo: ["ok", "Suporte ativo"], vencendo: ["atencao", "Vencendo"], vencido: ["critico", "Vencido"], sem_venda: ["neutro", "Sem venda"],
};
const ETQ_MONITOR = {
  verde: ["ok", "Funcionando"], amarelo: ["atencao", "Atenção"], vermelho: ["critico", "Sem sinal"],
  aguardando: ["neutro", "Aguardando 1º sinal"], desligado: ["neutro", "Não monitorado"],
};
const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];
const FORMAS_PAGAMENTO = { pix: "Pix", boleto: "Boleto", credito: "Cartão de crédito", debito: "Cartão de débito", dinheiro: "Dinheiro", transferencia: "Transferência", outro: "Outro" };
const pagamentoTexto = (v) => !v.forma_pagamento ? '<span class="muted">—</span>'
  : esc(FORMAS_PAGAMENTO[v.forma_pagamento] || v.forma_pagamento) + (v.parcelas > 1 ? `<div class="muted pequeno">${v.parcelas}x de ${moeda(v.valor / v.parcelas)}</div>` : v.parcelas === 1 ? '<div class="muted pequeno">à vista</div>' : "");
const ETQ_ASSIN = { ativa: ["ok", "Ativa"], pausada: ["atencao", "Pausada"], cancelada: ["neutro", "Cancelada"] };
const etq = (mapa, chave) => { const [cls, txt] = mapa[chave] || ["neutro", chave]; return `<span class="etq ${cls}">${esc(txt)}</span>`; };

function aviso(msg, erro = false) {
  const el = document.getElementById("aviso");
  el.textContent = msg; el.className = "visivel" + (erro ? " erro" : "");
  clearTimeout(aviso.t); aviso.t = setTimeout(() => (el.className = erro ? "erro" : ""), erro ? 5000 : 2600);
}

async function api(metodo, url, corpo, cabecalhos = {}) {
  const opcoes = { method: metodo, headers: { "X-Gestao": "1", ...cabecalhos }, credentials: "same-origin" };
  if (corpo !== undefined) {
    if (corpo instanceof Blob) opcoes.body = corpo;
    else { opcoes.body = JSON.stringify(corpo); opcoes.headers["Content-Type"] = "application/json"; }
  }
  const r = await fetch(url, opcoes);
  let dados = null;
  try { dados = await r.json(); } catch { /* sem corpo */ }
  if (r.status === 401 && url !== "/api/login") { eu = null; telaLogin(); throw new Error(dados?.erro || "Sessão expirada."); }
  if (!r.ok) throw new Error(dados?.erro || "Não foi possível concluir. Tente de novo.");
  return dados;
}

// ------------------------------------------------------------ formulário em diálogo
/* campos: [{ nome, rotulo, tipo: text|number|date|textarea|select|checkbox|file, valor, obrigatorio, opcoes:[[valor,texto]], ajuda, inteiro, passo, aceitar }] */
function formulario({ titulo, campos, botao = "Salvar", enviar, confirmacao }) {
  const dlg = document.createElement("dialog");
  const html = campos.map((c, i) => {
    const id = "f" + i;
    const req = c.obrigatorio ? " required" : "";
    const cls = c.inteiro || c.tipo === "textarea" || c.tipo === "file" ? "campo inteiro" : "campo";
    if (c.tipo === "checkbox") return `<label class="campo-check inteiro"><input type="checkbox" name="${c.nome}" ${c.valor ? "checked" : ""}> ${esc(c.rotulo)}</label>`;
    let entrada;
    if (c.tipo === "textarea") entrada = `<textarea id="${id}" name="${c.nome}"${req}>${esc(c.valor)}</textarea>`;
    else if (c.tipo === "select") entrada = `<select id="${id}" name="${c.nome}"${req}>${c.opcoes.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(c.valor ?? "") ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
    else if (c.tipo === "file") entrada = `<input id="${id}" type="file" name="${c.nome}" accept="${esc(c.aceitar || "")}"${req}>`;
    else entrada = `<input id="${id}" type="${c.tipo || "text"}" name="${c.nome}" value="${esc(c.valor)}"${req}${c.tipo === "number" ? ` step="${c.passo || "any"}" min="0" inputmode="decimal"` : ""}>`;
    return `<label class="${cls}" for="${id}"${c.mostrarSe ? ` data-mostrar-se="${esc(c.mostrarSe[0])}" data-valores="${esc(c.mostrarSe[1].join(","))}"` : ""}><span>${esc(c.rotulo)}${c.obrigatorio ? "" : ' <span class="ajuda">(opcional)</span>'}</span>${entrada}${c.ajuda ? `<span class="ajuda">${esc(c.ajuda)}</span>` : ""}</label>`;
  }).join("");
  dlg.innerHTML = `<form method="dialog" novalidate><h2>${esc(titulo)}</h2><div class="campos">${html}</div>
    <div class="erro-form" hidden></div>
    <div class="acoes"><button type="button" class="btn" data-cancelar>Cancelar</button><button class="btn primario" type="submit">${esc(botao)}</button></div></form>`;
  document.body.append(dlg);
  const form = dlg.querySelector("form");
  const erroEl = dlg.querySelector(".erro-form");
  dlg.querySelector("[data-cancelar]").addEventListener("click", () => dlg.close());
  dlg.addEventListener("close", () => dlg.remove());
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const faltando = [...form.querySelectorAll("[required]")].filter((el) => !el.closest("label[hidden]")).find((el) => el.type === "file" ? !el.files.length : !el.value.trim());
    if (faltando) { erroEl.hidden = false; erroEl.textContent = "Preencha os campos obrigatórios."; faltando.focus(); return; }
    const dados = {};
    for (const c of campos) {
      const el = form.elements[c.nome];
      if (el.closest?.("label[hidden]")) continue;
      dados[c.nome] = c.tipo === "checkbox" ? el.checked : c.tipo === "file" ? el.files[0] : el.value.trim();
    }
    if (!(await confirmarSalvar(confirmacao || "as alterações"))) return;
    const btn = form.querySelector("[type=submit]"); btn.disabled = true; btn.classList.add("carregando");
    try { await enviar(dados); dlg.close(); }
    catch (e) { erroEl.hidden = false; erroEl.textContent = e.message; }
    finally { btn.disabled = false; btn.classList.remove("carregando"); }
  });
  // campos que só aparecem conforme outro campo (ex.: parcelas só no crédito ou boleto)
  const condicionais = () => form.querySelectorAll("[data-mostrar-se]").forEach((l) => {
    const v = form.elements[l.dataset.mostrarSe]?.value || "";
    l.hidden = !l.dataset.valores.split(",").includes(v);
  });
  form.addEventListener("change", condicionais); condicionais();
  form.addEventListener("input", () => { erroEl.hidden = true; });
  dlg.showModal();
  dlg.querySelector("input:not([type=checkbox]), textarea, select")?.focus();
}

function confirmar(texto, botao = "Excluir", { detalhe = "Essa ação não pode ser desfeita.", tom = "perigo" } = {}) {
  return new Promise((ok) => {
    const dlg = document.createElement("dialog");
    dlg.className = "dlg-confirmar";
    dlg.innerHTML = `<form method="dialog"><h2>${esc(texto)}</h2><p class="muted">${esc(detalhe)}</p>
      <div class="acoes"><button class="btn" value="nao">Cancelar</button><button class="btn ${tom}" value="sim">${esc(botao)}</button></div></form>`;
    document.body.append(dlg);
    dlg.addEventListener("close", () => { ok(dlg.returnValue === "sim"); dlg.remove(); });
    dlg.showModal();
    dlg.querySelector("[value=sim]").focus();
  });
}
// pergunta antes de salvar qualquer alteração
const confirmarSalvar = (oQue = "as alterações") => confirmar(`Salvar ${oQue}?`, "Sim, salvar", { detalhe: "Confira os dados antes de confirmar.", tom: "primario" });

// ------------------------------------------------------------ login e estrutura
function telaLogin() {
  app.innerHTML = `<div class="login"><div class="orbe um"></div><div class="orbe dois"></div><div class="grade-fundo"></div><form id="form-login">
    <div class="marca"><img src="/icone.svg" alt="" width="42" height="42"><span>Gestão de Clientes<small>Heda · painel interno</small></span></div>
    <p class="boas-vindas">Entre para acompanhar clientes, contratos e suporte.</p>
    <label class="campo">Usuário<input name="usuario" autocomplete="username" required></label>
    <label class="campo">Senha<input name="senha" type="password" autocomplete="current-password" required></label>
    <div class="erro-form" hidden></div>
    <button class="btn primario" type="submit">Entrar</button>
    <div class="faixa-teste" id="dica-teste" hidden></div></form></div>`;
  const f = document.getElementById("form-login");
  fetch("/api/saude").then((r) => r.json()).then((s) => {
    if (!s.teste) return;
    const d = document.getElementById("dica-teste");
    d.hidden = false;
    d.innerHTML = `${ico("info")}<span><strong>Versão de teste.</strong> Entre com o usuário <code>${esc(s.teste.usuario)}</code> e a senha <code>${esc(s.teste.senha)}</code>.</span>`;
  }).catch(() => {});
  f.usuario.focus();
  f.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const erro = f.querySelector(".erro-form");
    try {
      await api("POST", "/api/login", { usuario: f.usuario.value, senha: f.senha.value });
      eu = await api("GET", "/api/eu");
      if (!location.hash || location.hash === "#/") location.hash = "#/painel";
      rotear();
    } catch (e) { erro.hidden = false; erro.textContent = e.message; }
  });
}

function moldura(secao, conteudo) {
  app.innerHTML = `<div class="layout">
    <nav class="lateral" aria-label="Menu">
      <div class="marca"><img src="/icone.svg" alt="" width="34" height="34"><span>Gestão de Clientes<small>Heda · painel interno</small></span></div>
      <div class="menu-titulo">Menu</div>
      <a href="#/painel" data-dica="Painel" class="${secao === "painel" ? "ativo" : ""}">${ico("painel")}<span class="txt">Painel</span></a>
      <a href="#/clientes" data-dica="Clientes" class="${secao === "clientes" ? "ativo" : ""}">${ico("clientes")}<span class="txt">Clientes</span></a>
      <a href="#/config" data-dica="Configurações" class="${secao === "config" ? "ativo" : ""}">${ico("config")}<span class="txt">Configurações</span></a>
      <div class="rodape"><div class="avatar" aria-hidden="true">${esc(iniciais(eu?.nome))}</div><div class="quem">${esc(eu?.nome)}<span>${esc(eu?.usuario)}</span></div><button type="button" id="sair" aria-label="Sair" title="Sair">${ico("sair")}</button></div>
    </nav>
    <main class="conteudo${secao === "painel" ? " conteudo-painel" : ""}" id="principal">${eu?.config?.teste ? `<div class="faixa-teste entra" data-faixa>${ico("info")}<span><strong>Versão de teste.</strong> Os dados são de exemplo e podem ser apagados quando o servidor reinicia. Fique à vontade para cadastrar e testar.</span></div>` : ""}${conteudo}</main></div>`;
  document.getElementById("sair").addEventListener("click", async () => {
    await api("POST", "/api/logout").catch(() => {}); eu = null; telaLogin();
  });
  return document.getElementById("principal");
}

// ------------------------------------------------------------ painel

function kpi(href, tom, icone, rotulo, valor, detalhe = "") {
  const tag = href ? "a" : "div";
  return `<${tag} class="numero entra ${tom}"${href ? ` href="${href}"` : ""}><div class="rotulo">${esc(rotulo)}<span class="bolha">${ico(icone)}</span></div>
    <div class="valor" data-contar="${valor}">0</div>${detalhe ? `<div class="detalhe">${detalhe}</div>` : ""}</${tag}>`;
}
function saudacao() { const h = new Date().getHours(); return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"; }
function dataLonga(d) { return new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }
// cores por categoria (estados no gráfico de barras segmentado), em ordem fixa
const CORES_UF = ["#22d3ee", "#4ade80", "#fb923c", "#a78bfa", "#60a5fa", "#f472b6"];
let mapaBr = null;
const carregarMapa = () => mapaBr ? Promise.resolve(mapaBr) : fetch("/mapa-br.json").then((r) => r.json()).then((m) => (mapaBr = m));
const tomCliente = (c) => c.monitor_status === "vermelho" || c.suporte_status === "vencido" ? "critico"
  : c.monitor_status === "amarelo" || c.suporte_status === "vencendo" ? "atencao" : "ok";
const variacao = (atual, antes) => {
  if (!antes) return atual ? `<span class="var sobe">novo</span>` : "";
  const p = Math.round(((atual - antes) / antes) * 100);
  return `<span class="var ${p >= 0 ? "sobe" : "desce"}">${p >= 0 ? "▲" : "▼"} ${Math.abs(p)}%</span>`;
};

async function telaPainel() {
  moldura("painel", ESQUELETO);
  const [d, mapa] = await Promise.all([api("GET", "/api/painel"), carregarMapa().catch(() => null)]);
  const t = d.totais;
  const problemas = t.monitor.amarelo + t.monitor.vermelho;
  const comVenda = t.suportes_ativos + t.suportes_vencidos;
  const emDia = comVenda ? Math.round(((t.suportes_ativos - t.suportes_vencendo) / comVenda) * 100) : 0;

  // clientes por estado
  const porUf = {};
  for (const c of d.mapa) porUf[c.uf] = (porUf[c.uf] || 0) + 1;
  let ufs = Object.entries(porUf).sort((a, b) => b[1] - a[1]);
  if (ufs.length > 5) { const outros = ufs.slice(4).reduce((s, x) => s + x[1], 0); ufs = [...ufs.slice(0, 4), ["Outros", outros]]; }
  const totalMapa = d.mapa.length || 1;
  let acc = 0;
  const segs = ufs.map(([uf, n], i) => { const w = (n / totalMapa) * 100; const s = `<rect x="${acc}" y="0" width="${Math.max(0, w - 0.8)}" height="6" rx="3" fill="${CORES_UF[i]}"/>`; acc += w; return s; }).join("");

  const meses = d.vendas_por_mes;
  const maxMes = Math.max(...meses.map((m) => m.valor), 1);
  const barras = meses.map((m, i) => {
    const h = Math.max(6, (m.valor / maxMes) * 64);
    return `<rect class="mini-barra${i % 2 ? " alt" : ""}" data-b="${i}" x="${i * 14 + 3}" y="${70 - h}" width="6" height="${h}" rx="3"><title>${esc(mesBr(m.mes))}: ${moeda(m.valor)}</title></rect>`;
  }).join("");

  const main = moldura("painel", `
    <section class="hero">
      <div class="hero-esq">
        <div class="entra"><span class="sobretitulo">${saudacao()}, ${esc(String(eu.nome).split(" ")[0])} · ${dataLonga(d.hoje)}</span><h1 class="hero-titulo">Visão geral</h1></div>
        <div class="entra"><div class="hero-rotulo">Receita mensal recorrente <a class="mini-link" href="#/clientes?assinatura=ativa">detalhes ${ico("seta")}</a></div>
          <div class="hero-numero" data-contar="${t.receita_mensal}" data-formato="moeda">${moeda(0)}</div>
          <div class="hero-sub">${t.assinaturas_ativas} ${t.assinaturas_ativas === 1 ? "assinatura ativa" : "assinaturas ativas"} · ${t.clientes} clientes</div></div>
        <div class="entra"><div class="hero-rotulo">Clientes por estado</div>
          ${d.mapa.length ? `<svg class="segmentos" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">${segs}</svg>
          <ul class="lista-uf">${ufs.map(([uf, n], i) => `<li><span class="ponto-cor c${i}"></span>${esc(uf)}<span class="num">${n}</span><span class="pct">${Math.round((n / totalMapa) * 100)}%</span></li>`).join("")}</ul>`
          : `<p class="muted pequeno">Preencha cidade e UF dos clientes para vê-los no mapa.</p>`}
        </div>
      </div>

      <div class="hero-centro entra">
        <div class="mapa-br" id="globo">${mapa ? desenharMapa(mapa, d.mapa) : ""}</div>
        <div class="dica-mapa" id="dica-mapa" role="status"></div>
        <div class="legenda-mapa"><span><i class="ok"></i>Em dia</span><span><i class="atencao"></i>Atenção</span><span><i class="critico"></i>Vencido ou sem sinal</span></div>
      </div>

      <div class="hero-dir">
        <div class="entra"><div class="hero-rotulo forte">Precisa de atenção</div>
          <a class="destaque-ico" href="#/clientes?suporte=vencendo"><span class="tile roxo">${ico("relogio")}</span><span>Suportes vencendo<strong data-contar="${t.suportes_vencendo}">0</strong><small>em até ${d.aviso_dias} dias</small></span></a>
          <a class="destaque-ico" href="#/clientes?monitor=problema"><span class="tile ciano">${ico("sinal")}</span><span>Sistemas com problema<strong data-contar="${problemas}">0</strong><small>de ${t.monitorados} monitorados</small></span></a>
        </div>
        <div class="entra"><div class="hero-rotulo forte">Vendas</div>
          <div class="valor-bloco"><span>Neste mês</span><strong data-contar="${t.vendas_mes_valor}" data-formato="moeda">${moeda(0)}</strong>${variacao(t.vendas_mes_valor, t.vendas_mes_anterior_valor)}<small>${t.vendas_mes_qtd} ${t.vendas_mes_qtd === 1 ? "venda" : "vendas"} · mês passado ${moeda(t.vendas_mes_anterior_valor)}</small></div>
          <div class="valor-bloco"><span>Últimos 12 meses</span><strong data-contar="${t.vendas_12m_valor}" data-formato="moeda">${moeda(0)}</strong><small>${t.vendas_12m_qtd} vendas</small></div>
        </div>
      </div>
    </section>

    <div class="cards-valores">
      <a class="card-v entra" href="#/clientes?suporte=ativo"><div class="card-topo"><span>Suportes ativos</span><span class="tile ok">${ico("suporte")}</span></div><strong data-contar="${t.suportes_ativos}">0</strong><small>dentro dos ${eu.config.suporte_dias} dias</small></a>
      <a class="card-v entra${t.suportes_vencendo ? " atencao" : ""}" href="#/clientes?suporte=vencendo"><div class="card-topo"><span>Suportes vencendo</span><span class="tile atencao">${ico("relogio")}</span></div><strong data-contar="${t.suportes_vencendo}">0</strong><small>faltam ${d.aviso_dias} dias ou menos</small></a>
      <a class="card-v entra${t.suportes_vencidos ? " critico" : ""}" href="#/clientes?suporte=vencido"><div class="card-topo"><span>Suportes vencidos</span><span class="tile critico">${ico("alerta")}</span></div><strong data-contar="${t.suportes_vencidos}">0</strong><small>fora do período de suporte</small></a>
      <div class="card-v entra card-anel"><svg class="anel" viewBox="0 0 80 80" aria-hidden="true"><circle class="trilho" cx="40" cy="40" r="32"/><circle class="progresso" cx="40" cy="40" r="32" pathLength="100" stroke-dasharray="${emDia} 100"/></svg>
        <div><span class="card-titulo">Suporte em dia</span><strong><span data-contar="${emDia}">0</span>%</strong><small>${t.suportes_ativos - t.suportes_vencendo} de ${comVenda} clientes com venda</small></div></div>
      <div class="card-v entra card-barras"><div class="card-topo"><span>Vendas por mês</span><span class="muted pequeno">12 meses</span></div>
        <svg class="mini-barras" viewBox="0 0 168 72" role="img" aria-label="Valor vendido nos últimos 12 meses">${barras}</svg></div>
      <div class="card-v entra card-progresso"><div class="card-topo"><span>Situação dos suportes</span></div>
        ${[["Ativos", t.suportes_ativos - t.suportes_vencendo, "ok"], ["Vencendo", t.suportes_vencendo, "atencao"], ["Vencidos", t.suportes_vencidos, "critico"], ["Sem venda", t.sem_venda, "neutro"]].map(([r, n, c]) => {
          const tot = comVenda + t.sem_venda || 1;
          return `<div class="prog"><div class="prog-rot"><span>${r}</span><span class="num">${n}</span></div><svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect class="prog-trilho" width="100" height="4" rx="2"/><rect class="prog-barra ${c}" width="${(n / tot) * 100}" height="4" rx="2"/></svg></div>`;
        }).join("")}</div>
    </div>

    <div class="grade-2">
      <section class="cartao entra"><h2><span class="titulo-ico">${ico("relogio")}Suportes vencendo</span></h2>${tabelaSuporte(d.suportes_vencendo, "Nenhum suporte vence nos próximos " + d.aviso_dias + " dias.")}</section>
      <section class="cartao entra"><h2><span class="titulo-ico">${ico("sinal")}Monitoramento dos sistemas</span></h2>${tabelaMonitor(d.monitor)}</section>
      <section class="cartao entra"><h2><span class="titulo-ico">${ico("grafico")}Vendas por mês</span><span class="muted pequeno">últimos 12 meses</span></h2><div id="grafico-vendas"></div></section>
      <section class="cartao entra"><h2><span class="titulo-ico">${ico("alerta")}Suportes vencidos</span></h2>${tabelaSuporte(d.suportes_vencidos.slice(0, 10), "Nenhum suporte vencido.")}</section>
    </div>
    <section class="cartao entra" data-mt><h2><span class="titulo-ico">${ico("venda")}Últimas vendas</span></h2>${tabelaUltimasVendas(d.ultimas_vendas)}</section>`);
  graficoBarras(main.querySelector("#grafico-vendas"), d.vendas_por_mes);
  ligarLinhas(main);
  ligarMapa(main, d.mapa, mapa);
}

// mapa do Brasil em hexágonos dentro de um "globo", com os clientes marcados pela cidade
function desenharMapa(m, clientes) {
  const P = m.proj, W = m.largura, H = m.altura;
  const xy = (lat, lng) => [(lng - P.oeste) * P.cos * P.esc, (P.norte - lat) * P.esc];
  const ufsComCliente = new Set(clientes.map((c) => c.uf));
  void ufsComCliente;
  // clientes na mesma cidade ficam em volta do ponto da cidade (separam ao dar zoom)
  const porLugar = {};
  clientes.forEach((c, i) => { const k = c.lat.toFixed(3) + "," + c.lng.toFixed(3); (porLugar[k] = porLugar[k] || []).push(i); });
  const pos = [];
  for (const lista of Object.values(porLugar)) {
    lista.forEach((i, j) => {
      let [x, y] = xy(clientes[i].lat, clientes[i].lng);
      // vários na mesma cidade: cada um ganha uma direção e se afasta do centro conforme o zoom
      const a = lista.length > 1 ? (2 * Math.PI * j) / lista.length - Math.PI / 2 : null;
      pos[i] = [x, y, a, lista.length];
    });
  }
  const marcas = clientes.map((c, i) => {
    const [x, y, a, n] = pos[i];
    return `<a class="marca-cli ${tomCliente(c)}" href="#/clientes/${c.id}" data-i="${i}" aria-label="${esc(c.nome)}, ${esc(c.cidade || "")} ${esc(c.uf)}">
      <g class="pos" data-x="${x.toFixed(2)}" data-y="${y.toFixed(2)}"${a === null ? "" : ` data-a="${a.toFixed(4)}" data-n="${n}"`} transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><g class="escala"><circle class="onda" r="5"/><circle class="aura" r="9"/><circle class="nucleo" r="3.6"/></g></g></a>`;
  }).join("");
  const vb = `-12 -12 ${(W + 24).toFixed(1)} ${(H + 24).toFixed(1)}`;
  // duas camadas: os milhares de pontos ficam num desenho parado, e os marcadores (que piscam) num desenho separado,
  // assim a animação dos marcadores não obriga o navegador a redesenhar o mapa inteiro a cada quadro
  // os milhares de pontos do Brasil são pintados num canvas (uma imagem só), que rola e dá zoom sem pesar;
  // os marcadores dos clientes ficam num desenho por cima
  return `<canvas class="mapa-svg mapa-fundo" aria-hidden="true"></canvas>
    <svg class="mapa-svg mapa-topo" viewBox="${vb}" role="img" aria-label="Mapa do Brasil com ${clientes.length} clientes marcados. Use a roda do mouse para dar zoom e arraste para mover.">
    <g class="camada"><g class="marcas">${marcas}</g></g></svg>
    <div class="zoom-dica">Role para dar zoom · arraste para mover</div>`;
}
function ligarMapa(raiz, clientes, m) {
  const caixa = raiz.querySelector("#globo"), dica = raiz.querySelector("#dica-mapa");
  if (!caixa || !dica) return;
  const svg = caixa.querySelector(".mapa-topo"), fundo = caixa.querySelector(".mapa-fundo"); if (!svg || !fundo || !m) return;
  const camadas = [...caixa.querySelectorAll(".camada")], escalas = [...svg.querySelectorAll(".marca-cli .escala")];
  const grupos = [...svg.querySelectorAll(".marca-cli .pos[data-a]")];
  // grade com os pontos do mapa, para saber se o mouse está mesmo em cima do Brasil
  const CEL = 5, celulas = new Set();
  for (const [x, y] of m.pontos) celulas.add(Math.round(x / CEL) + "," + Math.round(y / CEL));
  // pintura dos pontos no canvas, seguindo o mesmo enquadramento do desenho de cima
  const ufsAtivas = new Set(clientes.map((c) => c.uf)), raio = m.raio * 1.05;
  const ctx = fundo.getContext("2d");
  const pintar = () => {
    const dpr = Math.min(2, devicePixelRatio || 1), cw = fundo.clientWidth, ch = fundo.clientHeight;
    if (!cw || !ch) return;
    if (fundo.width !== Math.round(cw * dpr) || fundo.height !== Math.round(ch * dpr)) { fundo.width = Math.round(cw * dpr); fundo.height = Math.round(ch * dpr); }
    const e = Math.min(cw / W, ch / H), ox = (cw - W * e) / 2 - X0 * e, oy = (ch - H * e) / 2 - Y0 * e;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
    const k = e * z, bx = ox + tx * e, by = oy + ty * e, r = raio * k;
    const g = ctx.createRadialGradient(bx + m.largura * 0.55 * k, by + m.altura * 0.4 * k, 0, bx + m.largura * 0.55 * k, by + m.altura * 0.4 * k, m.largura * 0.7 * k);
    g.addColorStop(0, "#93c5fd"); g.addColorStop(0.55, "#6366f1"); g.addColorStop(1, "#7c3aed");
    ctx.fillStyle = g;
    for (const ativa of [false, true]) {
      ctx.globalAlpha = ativa ? 0.9 : 0.38;
      ctx.beginPath();
      for (const [x, y, uf] of m.pontos) {
        if (ufsAtivas.has(uf) !== ativa) continue;
        const px = bx + x * k, py = by + y * k;
        if (px < -r || py < -r || px > cw + r || py > ch + r) continue;
        ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, 6.2832);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  new ResizeObserver(() => pintar()).observe(fundo);
  svg.querySelectorAll(".marca-cli .pos").forEach((g) => celulas.add(Math.round(g.dataset.x / CEL) + "," + Math.round(g.dataset.y / CEL)));
  const sobreOMapa = (px, py) => {
    const cx = Math.round((px - tx) / z / CEL), cy = Math.round((py - ty) / z / CEL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (celulas.has((cx + i) + "," + (cy + j))) return true;
    return false;
  };
  const vb = svg.viewBox.baseVal, X0 = vb.x, Y0 = vb.y, W = vb.width, H = vb.height;
  let z = 1, tx = 0, ty = 0, quadro = 0;
  const limitar = () => {
    z = Math.min(10, Math.max(1, z));
    // deixa uma folga para levar a borda do Brasil até o meio da tela
    const fx = W * 0.4, fy = H * 0.4;
    tx = Math.min(X0 * (1 - z) + fx * (z - 1), Math.max((X0 + W) * (1 - z) - fx * (z - 1), tx));
    ty = Math.min(Y0 * (1 - z) + fy * (z - 1), Math.max((Y0 + H) * (1 - z) - fy * (z - 1), ty));
  };
  const aplicar = () => {
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(() => {
      const t = `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${z.toFixed(4)})`;
      for (const c of camadas) c.setAttribute("transform", t);
      pintar();
      const k = (1 / Math.pow(z, 0.85)).toFixed(4); // marcadores quase do mesmo tamanho na tela
      for (const e of escalas) e.setAttribute("transform", `scale(${k})`);
      // afastamento na tela: ~10 px sem zoom e cresce conforme aproxima
      const pxPorUnidade = (svg.getScreenCTM()?.a || 1) * z;
      for (const g of grupos) {
        const n = Number(g.dataset.n), dist = (4 + n * 1.2) * (1 + 0.6 * Math.log2(z)) / pxPorUnidade, a = Number(g.dataset.a);
        g.setAttribute("transform", `translate(${(Number(g.dataset.x) + Math.cos(a) * dist).toFixed(2)} ${(Number(g.dataset.y) + Math.sin(a) * dist).toFixed(2)})`);
      }
      caixa.classList.toggle("com-zoom", z > 1.01);
    });
  };
  // ponto do mapa (unidades do viewBox) sob a posição do mouse
  // posição do mouse em unidades do mapa (o desenho fica centralizado dentro da área)
  const ponto = (ev) => { const m = svg.getScreenCTM(); return [(ev.clientX - m.e) / m.a, (ev.clientY - m.f) / m.d]; };
  const zoomEm = (fator, px, py) => {
    const novo = Math.min(10, Math.max(1, z * fator)), f = novo / z;
    tx = px - (px - tx) * f; ty = py - (py - ty) * f; z = novo; limitar(); aplicar();
  };
  svg.addEventListener("wheel", (ev) => {
    const [px, py] = ponto(ev);
    if (!sobreOMapa(px, py)) return; // fora do desenho do Brasil a página rola normalmente
    ev.preventDefault();
    zoomEm(Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 0.05 : 0.0018)), px, py);
    esconder();
  }, { passive: false });
  aplicar();

  svg.addEventListener("dblclick", (ev) => { if (ev.target.closest(".marca-cli") || !sobreOMapa(...ponto(ev))) return; ev.preventDefault(); const [px, py] = ponto(ev); zoomEm(2, px, py); });
  // arrastar para mover (mouse e dedo)
  let arrasto = null, moveu = false;
  svg.addEventListener("pointerdown", (ev) => {
    if (z <= 1.01 || ev.button !== 0) return;
    arrasto = { x: ev.clientX, y: ev.clientY, tx, ty, k: 1 / (svg.getScreenCTM()?.a || 1) }; moveu = false;
  });
  svg.addEventListener("pointermove", (ev) => {
    if (!arrasto) return;
    const dx = ev.clientX - arrasto.x, dy = ev.clientY - arrasto.y;
    if (!moveu && Math.hypot(dx, dy) < 4) return;
    if (!moveu) { moveu = true; caixa.classList.add("arrastando"); esconder(); svg.setPointerCapture(ev.pointerId); }
    tx = arrasto.tx + dx * arrasto.k; ty = arrasto.ty + dy * arrasto.k; limitar(); aplicar();
  });
  const soltar = () => { arrasto = null; caixa.classList.remove("arrastando"); };
  svg.addEventListener("pointerup", soltar);
  svg.addEventListener("pointercancel", soltar);
  svg.addEventListener("click", (ev) => { if (moveu) { ev.preventDefault(); moveu = false; } }, true);

  const mostrar = (a) => {
    if (arrasto && moveu) return;
    const c = clientes[a.dataset.i];
    const gr = caixa.parentElement.getBoundingClientRect(), r = a.querySelector(".nucleo").getBoundingClientRect();
    dica.innerHTML = `<strong>${esc(c.nome)}</strong><span>${ico("local")}${esc(c.cidade || "")}${c.cidade ? " / " : ""}${esc(c.uf)}${c.preciso ? "" : " (aprox.)"}</span><span class="etqs">${etq(ETQ_SUPORTE, c.suporte_status)}${etq(ETQ_MONITOR, c.monitor_status)}</span>`;
    dica.style.setProperty("--x", (r.left + r.width / 2 - gr.left) + "px");
    dica.style.setProperty("--y", (r.top - gr.top) + "px");
    dica.classList.add("visivel");
  };
  function esconder() { dica.classList.remove("visivel"); }
  svg.addEventListener("mouseover", (ev) => { const a = ev.target.closest(".marca-cli"); a ? mostrar(a) : esconder(); });
  svg.addEventListener("mouseleave", esconder);
  svg.addEventListener("focusin", (ev) => { const a = ev.target.closest(".marca-cli"); if (a) mostrar(a); });
  svg.addEventListener("focusout", esconder);
}
function tabelaSuporte(lista, vazio) {
  if (!lista.length) return `<div class="vazio">${ico("vazio")}${esc(vazio)}</div>`;
  return `<div class="tabela-rolagem"><table><thead><tr><th>Cliente</th><th>Fim do suporte</th><th>Situação</th></tr></thead><tbody>
    ${lista.map((c) => `<tr class="clicavel" data-link="#/clientes/${c.id}/vendas"><td><a href="#/clientes/${c.id}/vendas">${esc(c.nome)}</a><div class="muted pequeno">${esc(c.telefone || c.cidade || "")}</div></td>
      <td>${dataBr(c.suporte_fim)}<div class="muted pequeno">${diasTexto(c.dias_restantes)}</div></td><td>${etq(ETQ_SUPORTE, c.suporte_status)}</td></tr>`).join("")}
    </tbody></table></div>`;
}
function tabelaMonitor(lista) {
  if (!lista.length) return `<div class="vazio">${ico("vazio")}<strong>Nenhum sistema monitorado ainda.</strong>Abra um cliente, vá na aba Monitoramento e gere a chave do sistema dele.</div>`;
  return `<div class="tabela-rolagem"><table><thead><tr><th>Cliente</th><th>Último sinal</th><th>Situação</th></tr></thead><tbody>
    ${lista.map((c) => `<tr class="clicavel" data-link="#/clientes/${c.id}/monitoramento"><td><a href="#/clientes/${c.id}/monitoramento">${esc(c.nome)}</a>
      ${c.alertas.length ? `<ul class="alertas">${c.alertas.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}</td>
      <td class="sem-quebra">${esc(tempoDesde(c.hb_ultimo))}<div class="muted pequeno">${c.hb_versao ? "versão " + esc(c.hb_versao) : ""}</div></td>
      <td>${etq(ETQ_MONITOR, c.monitor_status)}</td></tr>`).join("")}
    </tbody></table></div>`;
}
function tabelaUltimasVendas(lista) {
  if (!lista.length) return `<div class="vazio">${ico("vazio")}<strong>Nenhuma venda registrada.</strong>Registre as vendas na aba “Vendas e suporte” de cada cliente.</div>`;
  return `<div class="tabela-rolagem"><table><thead><tr><th>Data</th><th>Cliente</th><th>Venda</th><th class="num">Valor</th><th>Pagamento</th><th>Suporte até</th><th>Situação</th></tr></thead><tbody>
    ${lista.map((v) => `<tr class="clicavel" data-link="#/clientes/${v.cliente_id}/vendas"><td>${dataBr(v.data_venda)}</td><td>${esc(v.cliente)}</td><td>${esc(v.descricao)}</td>
      <td class="num">${moeda(v.valor)}</td><td>${pagamentoTexto(v)}</td><td>${dataBr(v.suporte_fim)}</td><td>${etq(ETQ_SUPORTE, v.suporte_status)}</td></tr>`).join("")}
    </tbody></table></div>`;
}
function ligarLinhas(raiz) {
  raiz.addEventListener("click", (ev) => {
    const tr = ev.target.closest("tr[data-link]");
    if (tr && !ev.target.closest("a, button")) location.hash = tr.dataset.link;
  });
}

// gráfico de barras (uma série, valor vendido por mês)
function graficoBarras(el, dados) {
  const L = 560, A = 220, mE = 56, mD = 8, mT = 22, mB = 26;
  const max = Math.max(...dados.map((d) => d.valor), 0);
  if (!max) { el.innerHTML = `<div class="vazio">${ico("vazio")}Ainda não há vendas nos últimos 12 meses.</div>`; return; }
  const passo = escalaPasso(max);
  const topo = Math.ceil(max / passo) * passo;
  const larg = (L - mE - mD) / dados.length;
  const y = (v) => mT + (A - mT - mB) * (1 - v / topo);
  let svg = "";
  for (let v = 0; v <= topo + 1e-9; v += passo) {
    svg += `<line class="${v === 0 ? "base" : "grade-linha"}" x1="${mE}" x2="${L - mD}" y1="${y(v)}" y2="${y(v)}"/>`;
    svg += `<text class="eixo" x="${mE - 8}" y="${y(v) + 4}" text-anchor="end">${esc(moedaCurta(v).replace(",00", ""))}</text>`;
  }
  const maiorI = dados.findIndex((d) => d.valor === max);
  dados.forEach((d, i) => {
    const bw = Math.min(28, larg * 0.6);
    const x = mE + i * larg + (larg - bw) / 2;
    const h = Math.max(0, y(0) - y(d.valor));
    const r = Math.min(4, h);
    // barra com topo arredondado e base reta
    const caminho = h > 0 ? `M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + bw - r} Q${x + bw},${y(0) - h} ${x + bw},${y(0) - h + r} V${y(0)} Z` : "";
    svg += `<rect class="alvo" data-i="${i}" x="${mE + i * larg}" y="${mT}" width="${larg}" height="${A - mT - mB}" fill="transparent"/>`;
    svg += caminho ? `<path class="barra" data-b="${i}" d="${caminho}"/>` : "";
    svg += `<text class="eixo" x="${x + bw / 2}" y="${A - 8}" text-anchor="middle">${esc(mesBr(d.mes))}</text>`;
    if (i === maiorI || (i === dados.length - 1 && Math.abs(i - maiorI) > 1)) svg += `<text class="rotulo-barra" x="${x + bw / 2}" y="${y(d.valor) - 6}" text-anchor="middle">${esc(moedaCurta(d.valor))}</text>`;
  });
  el.innerHTML = `<div class="grafico"><svg viewBox="0 0 ${L} ${A}" role="img" aria-label="Valor vendido por mês nos últimos 12 meses"><defs><linearGradient id="gradiente-barra" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient></defs>${svg}</svg><div class="dica"></div></div>
    <details class="tabela-dados"><summary>Ver em tabela</summary><table><thead><tr><th>Mês</th><th class="num">Vendas</th><th class="num">Valor</th></tr></thead><tbody>
    ${dados.map((d) => `<tr><td>${esc(mesBr(d.mes))}</td><td class="num">${d.quantidade}</td><td class="num">${moeda(d.valor)}</td></tr>`).join("")}</tbody></table></details>`;
  const caixa = el.querySelector(".grafico"), dica = el.querySelector(".dica"), svgEl = el.querySelector("svg");
  svgEl.addEventListener("mousemove", (ev) => {
    const alvo = ev.target.closest(".alvo");
    svgEl.querySelectorAll(".barra.realce").forEach((b) => b.classList.remove("realce"));
    if (!alvo) { dica.classList.remove("visivel"); return; }
    const d = dados[alvo.dataset.i];
    alvo.nextElementSibling?.classList.contains("barra") && alvo.nextElementSibling.classList.add("realce");
    const escala = svgEl.getBoundingClientRect().width / L;
    const x = (Number(alvo.getAttribute("x")) + larg / 2) * escala;
    dica.style.left = x + "px"; dica.style.top = (y(d.valor) * escala) + "px";
    dica.innerHTML = `<strong>${esc(mesBr(d.mes))}</strong><br>${moeda(d.valor)}<br>${d.quantidade} ${d.quantidade === 1 ? "venda" : "vendas"}`;
    dica.classList.add("visivel");
  });
  svgEl.addEventListener("mouseleave", () => { dica.classList.remove("visivel"); svgEl.querySelectorAll(".barra.realce").forEach((b) => b.classList.remove("realce")); });
  void caixa;
}
function escalaPasso(max) {
  const bruto = max / 4, pot = 10 ** Math.floor(Math.log10(bruto)), n = bruto / pot;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pot;
}

// ------------------------------------------------------------ lista de clientes
const GRUPOS_FILTRO = [
  ["suporte", "Suporte", [["", "Todos"], ["ativo", "Ativo"], ["vencendo", "Vencendo"], ["vencido", "Vencido"], ["sem_venda", "Sem venda"]]],
  ["monitor", "Sistema", [["", "Todos"], ["problema", "Com problema"], ["verde", "Funcionando"], ["desligado", "Não monitorado"]]],
  ["assinatura", "Assinatura", [["", "Todas"], ["ativa", "Com assinatura"], ["sem", "Sem assinatura"]]],
];

async function telaClientes(params) {
  moldura("clientes", ESQUELETO);
  const clientes = await api("GET", "/api/clientes");
  const f = { q: params.get("q") || "", suporte: params.get("suporte") || "", monitor: params.get("monitor") || "", assinatura: params.get("assinatura") || "", inativos: !!params.get("inativos") };
  const main = moldura("clientes", `
    <div class="topo entra"><div><span class="sobretitulo">Carteira</span><h1>Clientes</h1><div class="sub" id="contagem"></div></div>
      <div class="acoes">
        <div class="filtro-ancora">
          <button class="btn" id="abrir-filtros" aria-expanded="false" aria-controls="painel-filtros">${ico("filtro")}Filtros<span class="cont-filtros" id="cont-filtros" hidden></span></button>
          <div class="painel-filtros" id="painel-filtros" role="dialog" aria-label="Filtros" hidden>
            <label class="campo">Buscar<span class="busca">${ico("busca")}<input type="search" id="busca" placeholder="Nome, CNPJ/CPF, cidade ou telefone" value="${esc(f.q)}"></span></label>
            ${GRUPOS_FILTRO.map(([g, rot, ops]) => `<div class="grupo-filtro"><span class="rotulo-grupo">${rot}</span><div class="chips" role="group" aria-label="${rot}">
              ${ops.map(([v, t]) => `<button type="button" class="chip" data-grupo="${g}" data-valor="${v}" aria-pressed="${f[g] === v}">${t}</button>`).join("")}</div></div>`).join("")}
            <label class="interruptor"><input type="checkbox" id="f-inativos" ${f.inativos ? "checked" : ""}><span class="trilho"></span>Mostrar clientes inativos</label>
            <div class="rodape-filtros"><button type="button" class="btn pequeno" id="limpar-filtros">Limpar</button><button type="button" class="btn primario pequeno" id="fechar-filtros">Ver clientes</button></div>
          </div>
        </div>
        <button class="btn primario" id="novo">${ico("mais")}Novo cliente</button>
      </div></div>
    <div class="filtros-ativos" id="filtros-ativos"></div>
    <div id="lista"></div>`);
  const $ = (sel) => main.querySelector(sel);
  const lista = $("#lista"), painel = $("#painel-filtros"), botao = $("#abrir-filtros");

  const nomeFiltro = (g) => { const [, rot, ops] = GRUPOS_FILTRO.find((x) => x[0] === g); return `${rot}: ${ops.find((o) => o[0] === f[g])?.[1] || ""}`; };
  const desenhar = (animar = false) => {
    const termo = f.q.trim().toLowerCase();
    const vis = clientes.filter((c) =>
      (f.inativos || c.ativo) &&
      (!termo || [c.nome, c.documento, c.cidade, c.telefone, c.responsavel, c.email].some((v) => String(v || "").toLowerCase().includes(termo))) &&
      (!f.suporte || (f.suporte === "ativo" ? ["ativo", "vencendo"].includes(c.suporte_status) : c.suporte_status === f.suporte)) &&
      (!f.monitor || (f.monitor === "problema" ? ["amarelo", "vermelho"].includes(c.monitor_status) : c.monitor_status === f.monitor)) &&
      (!f.assinatura || (f.assinatura === "ativa" ? c.assinaturas_ativas > 0 : c.assinaturas_ativas === 0)));

    // filtros em uso: contador no botão e etiquetas removíveis
    const ativos = [];
    if (f.q) ativos.push(["q", `Busca: “${f.q}”`]);
    for (const [g] of GRUPOS_FILTRO) if (f[g]) ativos.push([g, nomeFiltro(g)]);
    if (f.inativos) ativos.push(["inativos", "Mostrando inativos"]);
    const cont = $("#cont-filtros"); cont.hidden = !ativos.length; cont.textContent = ativos.length;
    $("#filtros-ativos").innerHTML = ativos.map(([k, t]) => `<button type="button" class="filtro-ativo" data-remover="${k}" aria-label="Remover filtro ${esc(t)}">${esc(t)}${ico("fechar")}</button>`).join("");
    $("#contagem").textContent = vis.length === clientes.length
      ? `${clientes.length} ${clientes.length === 1 ? "cliente cadastrado" : "clientes cadastrados"}`
      : `${vis.length} de ${clientes.length} clientes`;
    $("#fechar-filtros").textContent = vis.length === 1 ? "Ver 1 cliente" : `Ver ${vis.length} clientes`;

    if (!clientes.length) { lista.innerHTML = `<div class="vazio">${ico("vazio")}<strong>Nenhum cliente cadastrado.</strong>Comece cadastrando o primeiro cliente no botão “Novo cliente”.</div>`; return; }
    if (!vis.length) { lista.innerHTML = `<div class="vazio">${ico("busca")}<strong>Nenhum cliente com esses filtros.</strong><button class="btn pequeno" id="limpar">Limpar filtros</button></div>`; lista.querySelector("#limpar").onclick = limpar; return; }
    const cls = animar ? "lc-linha entra" : "lc-linha";
    lista.innerHTML = `<div class="lista-clientes">
      <div class="lc-cabecalho" aria-hidden="true"><span>Cliente</span><span>Cidade</span><span>Suporte</span><span>Assinatura</span><span>Sistema</span><span></span></div>
      ${vis.map((c) => `<a class="${cls}" href="#/clientes/${c.id}">
        <span class="lc-cliente"><span class="avatar" aria-hidden="true">${esc(iniciais(c.nome))}</span><span class="lc-nome"><strong>${esc(c.nome)}</strong>${c.ativo ? "" : ' <span class="etq neutro">Inativo</span>'}<small>${esc(c.documento || c.telefone || "Sem documento")}</small></span></span>
        <span class="lc-cidade">${ico("local")}${esc([c.cidade, c.uf].filter(Boolean).join(" / ") || "—")}</span>
        <span class="lc-col"><span class="lc-rot">Suporte</span>${etq(ETQ_SUPORTE, c.suporte_status)}${c.suporte_fim ? `<small>até ${dataBr(c.suporte_fim)}</small>` : ""}</span>
        <span class="lc-col"><span class="lc-rot">Assinatura</span>${c.assinaturas_ativas ? `<strong class="mono">${moeda(c.mensalidade)}</strong><small>por mês</small>` : '<span class="muted">Sem assinatura</span>'}</span>
        <span class="lc-col"><span class="lc-rot">Sistema</span>${etq(ETQ_MONITOR, c.monitor_status)}${c.hb_ultimo ? `<small>${esc(tempoDesde(c.hb_ultimo))}</small>` : ""}</span>
        <span class="lc-seta">${ico("seta")}</span></a>`).join("")}
    </div>`;
  };
  const limpar = () => { Object.assign(f, { q: "", suporte: "", monitor: "", assinatura: "", inativos: false }); sincronizarPainel(); desenhar(); };
  const sincronizarPainel = () => {
    $("#busca").value = f.q; $("#f-inativos").checked = f.inativos;
    painel.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(f[b.dataset.grupo] === b.dataset.valor)));
  };

  // abrir e fechar o painel de filtros
  const abrir = (sim) => {
    painel.hidden = !sim; botao.setAttribute("aria-expanded", String(sim)); botao.classList.toggle("aberto", sim);
    if (sim) $("#busca").focus();
  };
  botao.addEventListener("click", () => abrir(painel.hidden));
  $("#fechar-filtros").addEventListener("click", () => { abrir(false); botao.focus(); });
  $("#limpar-filtros").addEventListener("click", limpar);
  const foraDoPainel = (ev) => { if (!painel.hidden && !ev.target.closest(".filtro-ancora")) abrir(false); };
  const teclaEsc = (ev) => { if (ev.key === "Escape" && !painel.hidden) { abrir(false); botao.focus(); } };
  document.addEventListener("click", foraDoPainel);
  document.addEventListener("keydown", teclaEsc);
  window.addEventListener("hashchange", () => { document.removeEventListener("click", foraDoPainel); document.removeEventListener("keydown", teclaEsc); }, { once: true });

  painel.addEventListener("click", (ev) => {
    const chip = ev.target.closest(".chip");
    if (!chip) return;
    f[chip.dataset.grupo] = chip.dataset.valor; sincronizarPainel(); desenhar();
  });
  $("#busca").addEventListener("input", (ev) => { f.q = ev.target.value; desenhar(); });
  $("#f-inativos").addEventListener("change", (ev) => { f.inativos = ev.target.checked; desenhar(); });
  $("#filtros-ativos").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-remover]"); if (!b) return;
    const k = b.dataset.remover; f[k] = k === "inativos" ? false : ""; sincronizarPainel(); desenhar();
  });
  $("#novo").addEventListener("click", novoCliente);
  desenhar(true);
}

const CAMPOS_CLIENTE = (c = {}) => [
  { nome: "nome", rotulo: "Nome da empresa / cliente", valor: c.nome, obrigatorio: true, inteiro: true },
  { nome: "documento", rotulo: "CNPJ / CPF", valor: c.documento },
  { nome: "responsavel", rotulo: "Responsável", valor: c.responsavel },
  { nome: "telefone", rotulo: "Telefone / WhatsApp", valor: c.telefone, tipo: "tel" },
  { nome: "email", rotulo: "E-mail", valor: c.email, tipo: "email" },
  { nome: "endereco", rotulo: "Endereço", valor: c.endereco, inteiro: true },
  { nome: "cidade", rotulo: "Cidade", valor: c.cidade },
  { nome: "uf", rotulo: "UF", tipo: "select", valor: c.uf || "", opcoes: [["", "Escolha o estado"], ...UFS.map((u) => [u, u])] },
  { nome: "observacoes", rotulo: "Observações", valor: c.observacoes, tipo: "textarea" },
];
function novoCliente() {
  formulario({
    titulo: "Novo cliente", botao: "Cadastrar cliente", campos: CAMPOS_CLIENTE(),
    enviar: async (d) => { const r = await api("POST", "/api/clientes", d); aviso("Cliente cadastrado."); location.hash = `#/clientes/${r.id}`; },
  });
}

// ------------------------------------------------------------ ficha do cliente
const ABAS = [["resumo", "Resumo"], ["contratos", "Contratos"], ["vendas", "Vendas e suporte"], ["assinaturas", "Assinaturas"], ["atendimentos", "Atendimentos"], ["monitoramento", "Monitoramento"]];

async function telaCliente(id, aba = "resumo") {
  moldura("clientes", ESQUELETO);
  const d = await api("GET", `/api/clientes/${id}`);
  const c = d.cliente;
  const contagem = { contratos: d.contratos.length, vendas: d.vendas.length, assinaturas: d.assinaturas.length, atendimentos: d.atendimentos.length };
  const main = moldura("clientes", `
    <a class="voltar entra" href="#/clientes">← Clientes</a>
    <div class="topo entra"><div class="cabecalho-cliente"><div class="avatar" aria-hidden="true">${esc(iniciais(c.nome))}</div><div><h1>${esc(c.nome)}</h1>
      <div class="sub acoes">${etq(ETQ_SUPORTE, c.suporte_status)}${c.suporte_fim ? `<span class="pequeno">suporte até ${dataBr(c.suporte_fim)} · ${diasTexto(c.dias_restantes)}</span>` : ""}
        ${etq(ETQ_MONITOR, c.monitor_status)}${c.ativo ? "" : '<span class="etq neutro">Inativo</span>'}</div></div></div>
      <div class="acoes"><button class="btn" id="editar">Editar dados</button></div></div>
    <nav class="abas entra" aria-label="Seções do cliente">${ABAS.map(([k, t]) => `<a href="#/clientes/${c.id}/${k}" class="${k === aba ? "ativo" : ""}">${t}${contagem[k] ? `<span class="cont">${contagem[k]}</span>` : ""}</a>`).join("")}</nav>
    <div id="aba"></div>`);
  main.querySelector("#editar").addEventListener("click", () => editarCliente(c));
  const el = main.querySelector("#aba");
  const recarregar = () => telaCliente(id, aba);
  ({ resumo: abaResumo, contratos: abaContratos, vendas: abaVendas, assinaturas: abaAssinaturas, atendimentos: abaAtendimentos, monitoramento: abaMonitor }[aba] || abaResumo)(el, d, recarregar);
}

function editarCliente(c) {
  formulario({
    titulo: "Editar cliente", campos: [...CAMPOS_CLIENTE(c), { nome: "ativo", rotulo: "Cliente ativo", tipo: "checkbox", valor: !!c.ativo }],
    enviar: async (d) => { await api("PUT", `/api/clientes/${c.id}`, d); aviso("Dados salvos."); rotear(); },
  });
}

function abaResumo(el, d, recarregar) {
  const c = d.cliente;
  const ultimaVenda = d.vendas[0];
  const linha = (rot, val) => `<dt>${rot}</dt><dd>${val || '<span class="muted">—</span>'}</dd>`;
  el.innerHTML = `<div class="grade-2">
    <section class="cartao entra"><h2><span class="titulo-ico">${ico("usuario")}Dados do cliente</span></h2><dl class="ficha">
      ${linha("CNPJ / CPF", esc(c.documento))}${linha("Responsável", esc(c.responsavel))}
      ${linha("Telefone", c.telefone ? `${esc(c.telefone)} · <a href="https://wa.me/${esc(waNumero(c.telefone))}" target="_blank" rel="noopener">WhatsApp</a>` : "")}
      ${linha("E-mail", c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : "")}
      ${linha("Endereço", esc([c.endereco, [c.cidade, c.uf].filter(Boolean).join(" / ")].filter(Boolean).join(" — ")))}
      ${linha("Cliente desde", dataBr(c.criado_em))}
      ${linha("Observações", esc(c.observacoes).replace(/\n/g, "<br>"))}
    </dl></section>
    <div class="pilha">
      <section class="cartao entra"><h2><span class="titulo-ico">${ico("suporte")}Suporte</span></h2><dl class="ficha">
        ${linha("Situação", etq(ETQ_SUPORTE, c.suporte_status))}
        ${linha("Fim do suporte", c.suporte_fim ? `${dataBr(c.suporte_fim)} <span class="muted">(${diasTexto(c.dias_restantes)})</span>` : "")}
        ${linha("Última venda", ultimaVenda ? `${esc(ultimaVenda.descricao)} em ${dataBr(ultimaVenda.data_venda)}` : "")}
      </dl></section>
      <section class="cartao entra"><h2><span class="titulo-ico">${ico("assinatura")}Assinatura e contratos</span></h2><dl class="ficha">
        ${linha("Assinaturas ativas", c.assinaturas_ativas ? `${c.assinaturas_ativas} · ${moeda(c.mensalidade)}/mês` : "")}
        ${linha("Contratos", d.contratos.length ? `${d.contratos.length} arquivo(s) · último: ${esc(d.contratos[0].titulo)}` : "")}
      </dl></section>
      <section class="cartao entra"><h2><span class="titulo-ico">${ico("sinal")}Sistema instalado</span></h2><dl class="ficha">
        ${linha("Situação", etq(ETQ_MONITOR, c.monitor_status))}
        ${linha("Último sinal", c.hb_ultimo ? `${dataHoraBr(c.hb_ultimo)} (${esc(tempoDesde(c.hb_ultimo))})` : "")}
        ${linha("Versão", esc(c.hb_versao))}
        ${c.alertas.length ? linha("Alertas", `<ul class="alertas">${c.alertas.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>`) : ""}
      </dl></section>
    </div></div>
    <div class="acoes" data-mt><button class="btn perigo" id="excluir">Excluir cliente</button></div>`;
  el.querySelector("#excluir").addEventListener("click", async () => {
    if (!(await confirmar(`Excluir ${c.nome} e todos os contratos, vendas e registros dele?`, "Excluir cliente"))) return;
    await api("DELETE", `/api/clientes/${c.id}`); aviso("Cliente excluído."); location.hash = "#/clientes";
  });
  void recarregar;
}
const waNumero = (t) => { let n = String(t).replace(/\D/g, ""); if (n.length <= 11) n = "55" + n; return n; };

function carregarEnvioBlob() {
  if (window.BlobUpload) return Promise.resolve(window.BlobUpload);
  return new Promise((ok, erro) => {
    const sc = document.createElement("script");
    sc.src = "/vendor/blob-upload.js";
    sc.onload = () => ok(window.BlobUpload);
    sc.onerror = () => erro(new Error("Não foi possível carregar o envio de arquivos."));
    document.head.append(sc);
  });
}

function abaContratos(el, d, recarregar) {
  const c = d.cliente;
  el.innerHTML = `<section class="cartao entra"><h2><span class="titulo-ico">${ico("contrato")}Contratos assinados</span><button class="btn primario" id="enviar">${ico("mais")}Enviar contrato</button></h2>
    ${d.contratos.length ? `<div class="tabela-rolagem"><table><thead><tr><th>Contrato</th><th>Assinado em</th><th>Validade</th><th>Arquivo</th><th></th></tr></thead><tbody>
      ${d.contratos.map((k) => `<tr><td><strong>${esc(k.titulo)}</strong>${k.observacoes ? `<div class="muted pequeno">${esc(k.observacoes)}</div>` : ""}</td>
        <td>${dataBr(k.data_assinatura)}</td><td>${dataBr(k.validade)}</td>
        <td class="pequeno">${esc(k.nome_original)}<div class="muted">${tamanhoArq(k.tamanho)}</div></td>
        <td><div class="acoes"><a class="btn pequeno" href="/api/contratos/${k.id}/arquivo" target="_blank" rel="noopener">Abrir</a>
          <a class="btn pequeno" href="/api/contratos/${k.id}/arquivo?baixar=1">Baixar</a>
          <button class="btn pequeno" data-editar="${k.id}">Editar</button>
          <button class="btn pequeno perigo" data-excluir="${k.id}">Excluir</button></div></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="vazio">${ico("vazio")}<strong>Nenhum contrato enviado.</strong>Envie o PDF ou a foto do contrato assinado no botão “Enviar contrato”.</div>`}</section>`;
  el.querySelector("#enviar").addEventListener("click", () => formulario({
    titulo: "Enviar contrato assinado", botao: "Enviar contrato",
    campos: [
      { nome: "arquivo", rotulo: "Arquivo do contrato", tipo: "file", obrigatorio: true, aceitar: ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx", ajuda: `PDF, imagem ou Word, até ${Math.round(eu.config.max_arquivo / 1048576)} MB.` },
      { nome: "titulo", rotulo: "Título", inteiro: true, ajuda: "Ex.: Contrato de licença e suporte. Se ficar vazio, usa o nome do arquivo." },
      { nome: "data_assinatura", rotulo: "Data da assinatura", tipo: "date", valor: hojeLocal() },
      { nome: "validade", rotulo: "Válido até", tipo: "date" },
      { nome: "observacoes", rotulo: "Observações", tipo: "textarea" },
    ],
    enviar: async (f) => {
      if (f.arquivo.size > eu.config.max_arquivo) throw new Error(`O arquivo passa de ${Math.round(eu.config.max_arquivo / 1048576)} MB.`);
      const dados = { nome: f.arquivo.name, titulo: f.titulo, data_assinatura: f.data_assinatura, validade: f.validade, observacoes: f.observacoes };
      if (eu.config.armazenamento === "blob") {
        // na Vercel: o arquivo vai direto do navegador para o Blob privado e depois é registrado
        const { upload } = await carregarEnvioBlob();
        const nomeSeguro = f.arquivo.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_");
        let enviado;
        try {
          enviado = await upload(`contratos/${c.id}/${nomeSeguro}`, f.arquivo, {
            access: "private", handleUploadUrl: "/api/contratos/envio", headers: { "X-Gestao": "1" }, multipart: f.arquivo.size > 5 * 1024 * 1024,
          });
        } catch (e) { throw new Error("Não foi possível enviar o arquivo: " + (e.message || e)); }
        await api("POST", `/api/clientes/${c.id}/contratos/registrar`, { ...dados, arquivo: enviado.pathname });
      } else {
        await api("POST", `/api/clientes/${c.id}/contratos?${new URLSearchParams(dados)}`, f.arquivo, { "Content-Type": "application/octet-stream" });
      }
      aviso("Contrato enviado."); recarregar();
    },
  }));
  el.addEventListener("click", async (ev) => {
    const ed = ev.target.closest("[data-editar]"), ex = ev.target.closest("[data-excluir]");
    if (ed) {
      const k = d.contratos.find((x) => x.id === Number(ed.dataset.editar));
      formulario({
        titulo: "Editar contrato", campos: [
          { nome: "titulo", rotulo: "Título", valor: k.titulo, obrigatorio: true, inteiro: true },
          { nome: "data_assinatura", rotulo: "Data da assinatura", tipo: "date", valor: k.data_assinatura },
          { nome: "validade", rotulo: "Válido até", tipo: "date", valor: k.validade },
          { nome: "observacoes", rotulo: "Observações", tipo: "textarea", valor: k.observacoes },
        ],
        enviar: async (f) => { await api("PUT", `/api/contratos/${k.id}`, f); aviso("Contrato atualizado."); recarregar(); },
      });
    }
    if (ex && await confirmar("Excluir este contrato e o arquivo enviado?", "Excluir contrato")) {
      await api("DELETE", `/api/contratos/${ex.dataset.excluir}`); aviso("Contrato excluído."); recarregar();
    }
  });
}

function abaVendas(el, d, recarregar) {
  const c = d.cliente;
  const campos = (v = {}) => [
    { nome: "descricao", rotulo: "O que foi vendido", valor: v.descricao, obrigatorio: true, inteiro: true, ajuda: "Ex.: Sistema de Estoque — licença" },
    { nome: "data_venda", rotulo: "Data da venda", tipo: "date", valor: v.data_venda || hojeLocal(), obrigatorio: true },
    { nome: "valor", rotulo: "Valor (R$)", tipo: "number", valor: v.valor ?? "" },
    { nome: "forma_pagamento", rotulo: "Forma de pagamento", tipo: "select", valor: v.forma_pagamento || "", opcoes: [["", "Não informada"], ...Object.entries(FORMAS_PAGAMENTO)] },
    { nome: "parcelas", rotulo: "Parcelas", tipo: "number", passo: "1", valor: v.parcelas ?? 1, mostrarSe: ["forma_pagamento", ["credito", "boleto"]], ajuda: "Quantas vezes (1 a 48)." },
    { nome: "suporte_dias", rotulo: "Dias de suporte", tipo: "number", passo: "1", valor: v.suporte_dias ?? eu.config.suporte_dias, ajuda: "O fim do suporte é calculado a partir da data da venda." },
    { nome: "observacoes", rotulo: "Observações", tipo: "textarea", valor: v.observacoes },
  ];
  el.innerHTML = `<section class="cartao entra"><h2><span class="titulo-ico">${ico("venda")}Vendas e suporte</span><button class="btn primario" id="nova">${ico("mais")}Registrar venda</button></h2>
    ${d.vendas.length ? `<div class="tabela-rolagem"><table><thead><tr><th>Data</th><th>Venda</th><th class="num">Valor</th><th>Pagamento</th><th>Suporte</th><th>Fim do suporte</th><th>Situação</th><th></th></tr></thead><tbody>
      ${d.vendas.map((v) => `<tr><td>${dataBr(v.data_venda)}</td><td><strong>${esc(v.descricao)}</strong>${v.observacoes ? `<div class="muted pequeno">${esc(v.observacoes)}</div>` : ""}</td>
        <td class="num">${moeda(v.valor)}</td><td>${pagamentoTexto(v)}</td><td>${v.suporte_dias} dias</td><td>${dataBr(v.suporte_fim)}<div class="muted pequeno">${diasTexto(v.dias_restantes)}</div></td>
        <td>${etq(ETQ_SUPORTE, v.suporte_status)}</td>
        <td><div class="acoes"><button class="btn pequeno" data-editar="${v.id}">Editar</button><button class="btn pequeno perigo" data-excluir="${v.id}">Excluir</button></div></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="vazio">${ico("vazio")}<strong>Nenhuma venda registrada.</strong>Ao registrar a venda, o sistema calcula sozinho o fim dos ${eu.config.suporte_dias} dias de suporte.</div>`}</section>`;
  el.querySelector("#nova").addEventListener("click", () => formulario({
    titulo: "Registrar venda", botao: "Registrar venda", campos: campos(),
    enviar: async (f) => { await api("POST", `/api/clientes/${c.id}/vendas`, f); aviso("Venda registrada."); recarregar(); },
  }));
  el.addEventListener("click", async (ev) => {
    const ed = ev.target.closest("[data-editar]"), ex = ev.target.closest("[data-excluir]");
    if (ed) {
      const v = d.vendas.find((x) => x.id === Number(ed.dataset.editar));
      formulario({ titulo: "Editar venda", campos: campos(v), enviar: async (f) => { await api("PUT", `/api/vendas/${v.id}`, f); aviso("Venda atualizada."); recarregar(); } });
    }
    if (ex && await confirmar("Excluir esta venda?", "Excluir venda")) { await api("DELETE", `/api/vendas/${ex.dataset.excluir}`); aviso("Venda excluída."); recarregar(); }
  });
}

function abaAssinaturas(el, d, recarregar) {
  const c = d.cliente;
  const campos = (a = {}) => [
    { nome: "plano", rotulo: "Plano / serviço", valor: a.plano, obrigatorio: true, inteiro: true, ajuda: "Ex.: Mensalidade do sistema + suporte" },
    { nome: "valor_mensal", rotulo: "Valor mensal (R$)", tipo: "number", valor: a.valor_mensal ?? "" },
    { nome: "dia_vencimento", rotulo: "Dia do vencimento", tipo: "number", passo: "1", valor: a.dia_vencimento ?? "" },
    { nome: "inicio", rotulo: "Início", tipo: "date", valor: a.inicio || hojeLocal(), obrigatorio: true },
    { nome: "fim", rotulo: "Fim", tipo: "date", valor: a.fim, ajuda: "Deixe vazio se não tem data para acabar." },
    { nome: "status", rotulo: "Situação", tipo: "select", valor: a.status || "ativa", obrigatorio: true, opcoes: [["ativa", "Ativa"], ["pausada", "Pausada"], ["cancelada", "Cancelada"]] },
    { nome: "observacoes", rotulo: "Observações", tipo: "textarea", valor: a.observacoes },
  ];
  el.innerHTML = `<section class="cartao entra"><h2><span class="titulo-ico">${ico("assinatura")}Assinaturas</span><button class="btn primario" id="nova">${ico("mais")}Nova assinatura</button></h2>
    ${d.assinaturas.length ? `<div class="tabela-rolagem"><table><thead><tr><th>Plano</th><th class="num">Valor mensal</th><th>Vencimento</th><th>Período</th><th>Situação</th><th></th></tr></thead><tbody>
      ${d.assinaturas.map((a) => `<tr><td><strong>${esc(a.plano)}</strong>${a.observacoes ? `<div class="muted pequeno">${esc(a.observacoes)}</div>` : ""}</td>
        <td class="num">${moeda(a.valor_mensal)}</td><td>${a.dia_vencimento ? "dia " + a.dia_vencimento : "—"}</td>
        <td>${dataBr(a.inicio)} até ${a.fim ? dataBr(a.fim) : "sem data"}</td><td>${etq(ETQ_ASSIN, a.status)}</td>
        <td><div class="acoes"><button class="btn pequeno" data-editar="${a.id}">Editar</button><button class="btn pequeno perigo" data-excluir="${a.id}">Excluir</button></div></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="vazio">${ico("vazio")}<strong>Nenhuma assinatura.</strong>Cadastre aqui mensalidades e planos recorrentes do cliente.</div>`}</section>`;
  el.querySelector("#nova").addEventListener("click", () => formulario({
    titulo: "Nova assinatura", botao: "Cadastrar assinatura", campos: campos(),
    enviar: async (f) => { await api("POST", `/api/clientes/${c.id}/assinaturas`, f); aviso("Assinatura cadastrada."); recarregar(); },
  }));
  el.addEventListener("click", async (ev) => {
    const ed = ev.target.closest("[data-editar]"), ex = ev.target.closest("[data-excluir]");
    if (ed) {
      const a = d.assinaturas.find((x) => x.id === Number(ed.dataset.editar));
      formulario({ titulo: "Editar assinatura", campos: campos(a), enviar: async (f) => { await api("PUT", `/api/assinaturas/${a.id}`, f); aviso("Assinatura atualizada."); recarregar(); } });
    }
    if (ex && await confirmar("Excluir esta assinatura?", "Excluir assinatura")) { await api("DELETE", `/api/assinaturas/${ex.dataset.excluir}`); aviso("Assinatura excluída."); recarregar(); }
  });
}

function abaAtendimentos(el, d, recarregar) {
  const c = d.cliente;
  el.innerHTML = `<section class="cartao entra"><h2><span class="titulo-ico">${ico("conversa")}Atendimentos</span><button class="btn primario" id="novo">${ico("mais")}Registrar atendimento</button></h2>
    ${d.atendimentos.length ? `<div class="tabela-rolagem"><table><thead><tr><th>Data</th><th>Canal</th><th>O que foi feito</th><th>Por</th><th></th></tr></thead><tbody>
      ${d.atendimentos.map((a) => `<tr><td>${dataBr(a.data)}</td><td>${esc(a.canal || "—")}</td><td>${esc(a.descricao).replace(/\n/g, "<br>")}</td><td class="muted">${esc(a.usuario)}</td>
        <td><button class="btn pequeno perigo" data-excluir="${a.id}">Excluir</button></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="vazio">${ico("vazio")}<strong>Nenhum atendimento registrado.</strong>Anote aqui cada chamado de suporte, visita ou treinamento.</div>`}</section>`;
  el.querySelector("#novo").addEventListener("click", () => formulario({
    titulo: "Registrar atendimento", botao: "Registrar",
    campos: [
      { nome: "data", rotulo: "Data", tipo: "date", valor: hojeLocal(), obrigatorio: true },
      { nome: "canal", rotulo: "Canal", tipo: "select", valor: "WhatsApp", obrigatorio: true, opcoes: [["WhatsApp", "WhatsApp"], ["Telefone", "Telefone"], ["Acesso remoto", "Acesso remoto"], ["Presencial", "Presencial"], ["E-mail", "E-mail"], ["Outro", "Outro"]] },
      { nome: "descricao", rotulo: "O que foi feito", tipo: "textarea", obrigatorio: true },
    ],
    enviar: async (f) => { await api("POST", `/api/clientes/${c.id}/atendimentos`, f); aviso("Atendimento registrado."); recarregar(); },
  }));
  el.addEventListener("click", async (ev) => {
    const ex = ev.target.closest("[data-excluir]");
    if (ex && await confirmar("Excluir este atendimento?", "Excluir")) { await api("DELETE", `/api/atendimentos/${ex.dataset.excluir}`); aviso("Atendimento excluído."); recarregar(); }
  });
}

function abaMonitor(el, d, recarregar) {
  const c = d.cliente;
  const endereco = location.origin + "/api/heartbeat";
  const cfg = eu.config;
  el.innerHTML = `<div class="grade-2">
    <section class="cartao entra"><h2><span class="titulo-ico">${ico("sinal")}Situação do sistema</span></h2>
      ${c.monitorado ? `<dl class="ficha">
        <dt>Situação</dt><dd>${etq(ETQ_MONITOR, c.monitor_status)}${c.alertas.length ? `<ul class="alertas">${c.alertas.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}</dd>
        <dt>Último sinal</dt><dd>${c.hb_ultimo ? `${dataHoraBr(c.hb_ultimo)} <span class="muted">(${esc(tempoDesde(c.hb_ultimo))})</span>` : '<span class="muted">ainda não chegou nenhum sinal</span>'}</dd>
        <dt>Versão</dt><dd>${esc(c.hb_versao || "—")}</dd>
        <dt>Último backup</dt><dd>${c.hb_ultimo_backup ? dataHoraBr(c.hb_ultimo_backup) : "—"}${c.hb_backup_ok === 0 ? ' <span class="etq critico">Falhou</span>' : c.hb_backup_ok === 1 ? ' <span class="etq ok">OK</span>' : ""}</dd>
        <dt>Disco</dt><dd>${c.hb_disco_livre_gb != null ? `${c.hb_disco_livre_gb.toFixed(1).replace(".", ",")} GB livres${c.hb_disco_total_gb ? ` de ${Math.round(c.hb_disco_total_gb)} GB` : ""}` : "—"}</dd>
        <dt>Computador</dt><dd>${esc(c.hb_sistema || "—")}</dd>
        <dt>Chave</dt><dd><code>${esc(c.chave_prefixo)}…</code> <span class="muted pequeno">criada em ${dataHoraBr(c.chave_criada_em)}</span></dd>
      </dl>
      <div class="acoes" data-mt><button class="btn" id="gerar">Gerar nova chave</button><button class="btn perigo" id="desligar">Desligar monitoramento</button></div>`
      : `<div class="vazio">${ico("vazio")}<strong>Monitoramento desligado.</strong>Gere uma chave e coloque no sistema instalado neste cliente. A partir daí ele avisa aqui a cada 15 minutos que está funcionando.</div>
         <button class="btn primario" id="gerar">${ico("chave")}Gerar chave do cliente</button>`}
      <div id="chave-nova"></div>
    </section>
    <section class="cartao entra"><h2><span class="titulo-ico">${ico("info")}Como funciona</span></h2>
      <p>O sistema do cliente envia um sinal para <code>${esc(endereco)}</code> a cada 15 a 30 minutos, só com dados técnicos: versão, último backup e espaço em disco.</p>
      <ul class="lista-regras">
        <li><span class="etq ok">Funcionando</span> último sinal há até ${cfg.hb_amarelo_min} min.</li>
        <li><span class="etq atencao">Atenção</span> sem sinal há mais de ${cfg.hb_amarelo_min} min, backup com problema ou disco quase cheio.</li>
        <li><span class="etq critico">Sem sinal</span> nenhum sinal há mais de ${Math.round(cfg.hb_vermelho_min / 60)} h.</li>
      </ul>
      <p class="muted pequeno">Se a internet do cliente cair, o sistema dele continua funcionando normalmente na rede local; só este painel mostra que está sem sinal.</p>
    </section></div>
    <section class="cartao entra" data-mt><h2><span class="titulo-ico">${ico("grafico")}Últimos sinais recebidos</span></h2>
      ${d.heartbeats.length ? `<div class="tabela-rolagem"><table><thead><tr><th>Recebido em</th><th>Versão</th><th>Último backup</th><th class="num">Disco livre</th></tr></thead><tbody>
        ${d.heartbeats.map((h) => `<tr><td>${dataHoraBr(h.recebido_em)}</td><td>${esc(h.versao || "—")}</td>
          <td>${h.ultimo_backup ? dataHoraBr(h.ultimo_backup) : "—"}${h.backup_ok === 0 ? ' <span class="etq critico">Falhou</span>' : ""}</td>
          <td class="num">${h.disco_livre_gb != null ? h.disco_livre_gb.toFixed(1).replace(".", ",") + " GB" : "—"}</td></tr>`).join("")}
      </tbody></table></div>` : `<div class="vazio">${ico("vazio")}Nenhum sinal recebido ainda.</div>`}</section>`;
  el.querySelector("#gerar").addEventListener("click", async () => {
    if (c.monitorado && !(await confirmar("Gerar uma nova chave? A chave atual para de funcionar na hora e o sistema do cliente precisa ser atualizado.", "Gerar nova chave"))) return;
    const r = await api("POST", `/api/clientes/${c.id}/chave`);
    const caixa = el.querySelector("#chave-nova");
    caixa.innerHTML = `<div data-mt><h3>Chave do cliente</h3>
      <p class="muted pequeno">Copie agora. Por segurança ela não aparece de novo; se perder, gere outra.</p>
      <div class="chave">${esc(r.chave)}</div>
      <div class="acoes" data-mt><button class="btn pequeno" id="copiar">Copiar chave</button><button class="btn pequeno" id="ok">Já copiei</button></div>
      <p class="pequeno" data-mt>Teste de envio (Windows PowerShell):</p>
      <pre class="codigo">${esc(`Invoke-RestMethod -Method Post -Uri "${endereco}" \`
  -Headers @{ Authorization = "Bearer ${r.chave}" } \`
  -ContentType "application/json" \`
  -Body '{"versao":"4.6.0","ultimo_backup":"${new Date().toISOString()}","backup_ok":true,"disco_livre_gb":120.5,"disco_total_gb":240}'`)}</pre></div>`;
    caixa.querySelector("#copiar").addEventListener("click", async () => { await navigator.clipboard.writeText(r.chave); aviso("Chave copiada."); });
    caixa.querySelector("#ok").addEventListener("click", recarregar);
  });
  el.querySelector("#desligar")?.addEventListener("click", async () => {
    if (!(await confirmar("Desligar o monitoramento deste cliente? A chave atual para de funcionar.", "Desligar"))) return;
    await api("DELETE", `/api/clientes/${c.id}/chave`); aviso("Monitoramento desligado."); recarregar();
  });
}

// ------------------------------------------------------------ configurações
let abaConfig = "sec-usuarios"; // lembra a aba aberta ao recarregar a tela
// regras editáveis: [campo, rótulo, unidade, explicação]
const CAMPOS_REGRAS = [
  ["suporte_dias", "Dias de suporte", "dias", "Prazo padrão contado da data da venda."],
  ["aviso_dias", "Aviso de vencimento", "dias", "Marca como “vencendo” quando faltar isso ou menos."],
  ["hb_amarelo_min", "Sinal atrasado (amarelo)", "min", "Sem sinal do sistema por mais tempo que isso."],
  ["hb_vermelho_h", "Sem sinal (vermelho)", "horas", "Sem sinal do sistema por mais tempo que isso."],
  ["backup_max_horas", "Backup atrasado", "horas", "Avisa quando o último backup for mais antigo."],
  ["disco_min_gb", "Disco quase cheio", "GB", "Avisa quando o espaço livre ficar abaixo disso."],
];
const valorRegra = (cfg, nome) => nome === "hb_vermelho_h" ? Math.round(cfg.hb_vermelho_min / 60) : cfg[nome];
async function telaConfig() {
  moldura("config", ESQUELETO);
  const usuarios = await api("GET", "/api/usuarios");
  const cfg = eu.config;
  const main = moldura("config", `
    <div class="topo entra"><div><span class="sobretitulo">Sistema</span><h1>Configurações</h1></div></div>
    <nav class="abas-config entra" role="tablist" aria-label="Seções das configurações">
      <button type="button" role="tab" data-ir="sec-usuarios" class="ativo">${ico("clientes")}Usuários</button>
      <button type="button" role="tab" data-ir="sec-regras">${ico("config")}Regras de uso</button>
      <button type="button" role="tab" data-ir="sec-sistema">${ico("info")}Sobre o sistema</button>
    </nav>
    <section class="secao-config entra" id="sec-usuarios">
      <div class="secao-cab"><h2>Usuários</h2><div class="acoes"><button class="btn" id="senha">Trocar minha senha</button><button class="btn primario" id="novo-usuario">${ico("mais")}Novo usuário</button></div></div>
      <div class="tabela-rolagem"><table><thead><tr><th>Usuário</th><th>Nome</th><th></th></tr></thead><tbody>
      ${usuarios.map((u) => `<tr><td>${esc(u.usuario)}</td><td>${esc(u.nome)}</td><td class="num">${u.usuario === eu.usuario ? '<span class="muted pequeno">você</span>' : `<button class="btn pequeno perigo" data-excluir="${u.id}" data-nome="${esc(u.usuario)}">Excluir</button>`}</td></tr>`).join("")}
      </tbody></table></div>
    </section>
    <section class="secao-config entra" id="sec-regras">
      <div class="secao-cab"><div><h2>Regras de uso</h2><p class="muted pequeno">Definem quando o suporte vence e quando um sistema aparece com problema.</p></div>
        <div class="acoes"><button type="button" class="btn primario" id="regras-editar">${ico("editar")}Editar</button></div></div>
      <form id="regras" class="form-regras lendo" novalidate>
        ${CAMPOS_REGRAS.map(([nome, rotulo, unidade, ajuda]) => `<label class="campo-regra"><span class="regra-rot">${esc(rotulo)}<small>${esc(ajuda)}</small></span>
          <span class="regra-entrada"><input type="number" name="${nome}" min="1" step="1" inputmode="numeric" required disabled value="${valorRegra(cfg, nome)}"><span class="unidade">${esc(unidade)}</span></span></label>`).join("")}
        <div class="so-editando">
          <label class="campo-check inteiro"><input type="checkbox" name="aplicar_vendas" disabled> Aplicar o novo prazo de suporte também às vendas já cadastradas com o prazo atual (${cfg.suporte_dias} dias)</label>
          <div class="erro-form" hidden></div>
          <div class="acoes"><button type="button" class="btn" id="regras-cancelar">Cancelar</button><button type="button" class="btn" id="regras-padrao">Voltar ao padrão</button><button class="btn primario" type="submit">Salvar regras</button></div>
        </div>
      </form>
    </section>
    <section class="secao-config entra" id="sec-sistema">
      <div class="secao-cab"><h2>Sobre o sistema</h2></div>
      <dl class="ficha">
        <dt>Modo</dt><dd>${cfg.teste ? "Versão de teste (dados de exemplo)" : "Produção"}</dd>
        <dt>Contratos</dt><dd>${cfg.armazenamento === "blob" ? "Guardados no Vercel Blob privado" : "Guardados na pasta local do servidor"}</dd>
        <dt>Versão</dt><dd class="mono">${esc(VERSAO_TELA && !VERSAO_TELA.startsWith("__") ? VERSAO_TELA : "local")}</dd>
      </dl>
    </section>`);
  // atalhos das seções
  const abas = main.querySelector(".abas-config");
  const mostrarAba = (id) => {
    abaConfig = id;
    main.querySelectorAll(".secao-config").forEach((sec) => { sec.hidden = sec.id !== id; });
    abas.querySelectorAll("[data-ir]").forEach((b) => { const sim = b.dataset.ir === id; b.classList.toggle("ativo", sim); b.setAttribute("aria-selected", sim); });
  };
  abas.addEventListener("click", (ev) => { const b = ev.target.closest("[data-ir]"); if (b) mostrarAba(b.dataset.ir); });
  mostrarAba(abaConfig);
  const fr = main.querySelector("#regras"), erroR = fr.querySelector(".erro-form"), btnEditar = main.querySelector("#regras-editar");
  const modoEdicao = (sim) => {
    fr.classList.toggle("lendo", !sim);
    fr.querySelectorAll("input").forEach((i) => { i.disabled = !sim; });
    btnEditar.hidden = sim; erroR.hidden = true;
    if (sim) fr.elements.suporte_dias.focus();
  };
  btnEditar.addEventListener("click", () => modoEdicao(true));
  main.querySelector("#regras-cancelar").addEventListener("click", () => {
    for (const [nome] of CAMPOS_REGRAS) fr.elements[nome].value = valorRegra(eu.config, nome);
    fr.elements.aplicar_vendas.checked = false;
    modoEdicao(false);
  });
  fr.addEventListener("input", () => { erroR.hidden = true; });
  main.querySelector("#regras-padrao").addEventListener("click", async () => {
    const { padrao } = await api("GET", "/api/regras");
    for (const [nome] of CAMPOS_REGRAS) fr.elements[nome].value = valorRegra(padrao, nome);
    aviso("Valores padrão preenchidos. Clique em Salvar regras para usar.");
  });
  fr.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const corpo = { aplicar_vendas: fr.elements.aplicar_vendas.checked };
    for (const [nome, rotulo] of CAMPOS_REGRAS) {
      const v = Number(fr.elements[nome].value);
      if (!Number.isInteger(v) || v < 1) { erroR.hidden = false; erroR.textContent = `Informe um número inteiro em “${rotulo}”.`; fr.elements[nome].focus(); return; }
      if (nome === "hb_vermelho_h") corpo.hb_vermelho_min = v * 60; else corpo[nome] = v;
    }
    if (!(await confirmarSalvar("as novas regras de uso"))) return;
    const btn = fr.querySelector("[type=submit]"); btn.disabled = true; btn.classList.add("carregando");
    try {
      const r = await api("PUT", "/api/regras", corpo);
      eu = await api("GET", "/api/eu");
      aviso(r.vendas_atualizadas ? `Regras salvas. ${r.vendas_atualizadas} ${r.vendas_atualizadas === 1 ? "venda passou" : "vendas passaram"} a usar o novo prazo.` : "Regras salvas.");
      telaConfig();
    } catch (e) { erroR.hidden = false; erroR.textContent = e.message; }
    finally { btn.disabled = false; btn.classList.remove("carregando"); }
  });
  main.querySelector("#novo-usuario").addEventListener("click", () => formulario({
    titulo: "Novo usuário", botao: "Criar usuário", campos: [
      { nome: "nome", rotulo: "Nome", obrigatorio: true },
      { nome: "usuario", rotulo: "Usuário (para entrar)", obrigatorio: true, ajuda: "Letras minúsculas, sem espaço." },
      { nome: "senha", rotulo: "Senha", tipo: "password", obrigatorio: true, ajuda: "Pelo menos 8 caracteres." },
    ],
    enviar: async (f) => { await api("POST", "/api/usuarios", f); aviso("Usuário criado."); telaConfig(); },
  }));
  main.querySelector("#senha").addEventListener("click", () => formulario({
    titulo: "Trocar minha senha", botao: "Trocar senha", campos: [
      { nome: "atual", rotulo: "Senha atual", tipo: "password", obrigatorio: true, inteiro: true },
      { nome: "nova", rotulo: "Nova senha", tipo: "password", obrigatorio: true, inteiro: true, ajuda: "Pelo menos 8 caracteres." },
    ],
    enviar: async (f) => { await api("POST", "/api/senha", f); aviso("Senha trocada."); },
  }));
  main.addEventListener("click", async (ev) => {
    const ex = ev.target.closest("[data-excluir]");
    if (ex && await confirmar(`Excluir o usuário ${ex.dataset.nome}?`, "Excluir usuário")) { await api("DELETE", `/api/usuarios/${ex.dataset.excluir}`); aviso("Usuário excluído."); telaConfig(); }
  });
}

// ------------------------------------------------------------ rotas
async function rotear() {
  if (!eu) return telaLogin();
  const [caminho, busca] = (location.hash.slice(1) || "/painel").split("?");
  const partes = caminho.split("/").filter(Boolean);
  try {
    if (partes[0] === "clientes" && partes[1] === "novo") { await telaClientes(new URLSearchParams()); novoCliente(); }
    else if (partes[0] === "clientes" && partes[1]) await telaCliente(Number(partes[1]), partes[2]);
    else if (partes[0] === "clientes") await telaClientes(new URLSearchParams(busca));
    else if (partes[0] === "config") await telaConfig();
    else await telaPainel();
    window.scrollTo(0, 0);
  } catch (e) {
    if (eu) { aviso(e.message, true); }
  }
}
window.addEventListener("hashchange", rotear);
window.addEventListener("unhandledrejection", (ev) => { aviso(ev.reason?.message || "Algo deu errado.", true); });

(async () => {
  try { eu = await api("GET", "/api/eu"); } catch { eu = null; }
  rotear();
})();
// quando sai uma versão nova na Vercel, recarrega a página para não ficar com a tela antiga aberta
const VERSAO_TELA = new URL(document.currentScript?.src || location.href).searchParams.get("v");
let ultimaChecagem = 0;
async function conferirVersao() {
  if (!VERSAO_TELA || VERSAO_TELA.startsWith("__") || Date.now() - ultimaChecagem < 60000) return;
  ultimaChecagem = Date.now();
  try {
    const r = await fetch("/api/saude", { cache: "no-store" }).then((x) => x.json());
    if (r.versao && r.versao !== "local" && r.versao !== VERSAO_TELA && !document.querySelector("dialog[open]")) location.reload();
  } catch { /* sem conexão: tenta depois */ }
}
window.addEventListener("hashchange", conferirVersao);
document.addEventListener("visibilitychange", () => { if (!document.hidden) conferirVersao(); });
setInterval(conferirVersao, 120000);
// atualiza o painel sozinho a cada 2 minutos
setInterval(() => { if (eu && (location.hash === "#/painel" || !location.hash) && !document.querySelector("dialog[open]")) telaPainel().catch(() => {}); }, 120000);
