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

const ETQ_SUPORTE = {
  ativo: ["ok", "Suporte ativo"], vencendo: ["atencao", "Vencendo"], vencido: ["critico", "Vencido"], sem_venda: ["neutro", "Sem venda"],
};
const ETQ_MONITOR = {
  verde: ["ok", "Funcionando"], amarelo: ["atencao", "Atenção"], vermelho: ["critico", "Sem sinal"],
  aguardando: ["neutro", "Aguardando 1º sinal"], desligado: ["neutro", "Não monitorado"],
};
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
function formulario({ titulo, campos, botao = "Salvar", enviar }) {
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
    return `<label class="${cls}" for="${id}"><span>${esc(c.rotulo)}${c.obrigatorio ? "" : ' <span class="ajuda">(opcional)</span>'}</span>${entrada}${c.ajuda ? `<span class="ajuda">${esc(c.ajuda)}</span>` : ""}</label>`;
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
    const faltando = [...form.querySelectorAll("[required]")].find((el) => el.type === "file" ? !el.files.length : !el.value.trim());
    if (faltando) { erroEl.hidden = false; erroEl.textContent = "Preencha os campos obrigatórios."; faltando.focus(); return; }
    const dados = {};
    for (const c of campos) {
      const el = form.elements[c.nome];
      dados[c.nome] = c.tipo === "checkbox" ? el.checked : c.tipo === "file" ? el.files[0] : el.value.trim();
    }
    const btn = form.querySelector("[type=submit]"); btn.disabled = true;
    try { await enviar(dados); dlg.close(); }
    catch (e) { erroEl.hidden = false; erroEl.textContent = e.message; }
    finally { btn.disabled = false; }
  });
  form.addEventListener("input", () => { erroEl.hidden = true; });
  dlg.showModal();
  dlg.querySelector("input:not([type=checkbox]), textarea, select")?.focus();
}

function confirmar(texto, botao = "Excluir") {
  return new Promise((ok) => {
    const dlg = document.createElement("dialog");
    dlg.innerHTML = `<form method="dialog"><h2>${esc(texto)}</h2><p class="muted">Essa ação não pode ser desfeita.</p>
      <div class="acoes"><button class="btn" value="nao">Cancelar</button><button class="btn perigo" value="sim">${esc(botao)}</button></div></form>`;
    document.body.append(dlg);
    dlg.addEventListener("close", () => { ok(dlg.returnValue === "sim"); dlg.remove(); });
    dlg.showModal();
  });
}

// ------------------------------------------------------------ login e estrutura
function telaLogin() {
  app.innerHTML = `<div class="login"><form class="cartao" id="form-login">
    <div class="marca"><img src="/icone.svg" alt="" width="28" height="28"> Gestão de Clientes</div>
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
    d.innerHTML = `<strong>Versão de teste.</strong> Entre com o usuário <code>${esc(s.teste.usuario)}</code> e a senha <code>${esc(s.teste.senha)}</code>.`;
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
      <div class="marca"><img src="/icone.svg" alt="" width="28" height="28"> Gestão de Clientes</div>
      <a href="#/painel" class="${secao === "painel" ? "ativo" : ""}">Painel</a>
      <a href="#/clientes" class="${secao === "clientes" ? "ativo" : ""}">Clientes</a>
      <a href="#/config" class="${secao === "config" ? "ativo" : ""}">Configurações</a>
      <div class="rodape"><div>${esc(eu?.nome)}</div><button type="button" id="sair">Sair</button></div>
    </nav>
    <main class="conteudo" id="principal">${eu?.config?.teste ? `<div class="faixa-teste" data-faixa><strong>Versão de teste.</strong> Os dados são de exemplo e podem ser apagados quando o servidor reinicia. Fique à vontade para cadastrar e testar.</div>` : ""}${conteudo}</main></div>`;
  document.getElementById("sair").addEventListener("click", async () => {
    await api("POST", "/api/logout").catch(() => {}); eu = null; telaLogin();
  });
  return document.getElementById("principal");
}

// ------------------------------------------------------------ painel
async function telaPainel() {
  moldura("painel", `<p class="muted">Carregando…</p>`);
  const d = await api("GET", "/api/painel");
  const t = d.totais;
  const problemas = t.monitor.amarelo + t.monitor.vermelho;
  const main = moldura("painel", `
    <div class="topo"><div><h1>Painel</h1><div class="sub">Hoje, ${dataBr(d.hoje)}</div></div>
      <div class="acoes"><a class="btn primario" href="#/clientes/novo">Novo cliente</a></div></div>
    <div class="numeros">
      <a class="numero" href="#/clientes"><div class="rotulo">Clientes ativos</div><div class="valor">${t.clientes}</div></a>
      <a class="numero" href="#/clientes?assinatura=ativa"><div class="rotulo">Assinaturas ativas</div><div class="valor">${t.assinaturas_ativas}</div><div class="detalhe">${moeda(t.receita_mensal)} por mês</div></a>
      <div class="numero"><div class="rotulo">Vendas no mês</div><div class="valor">${t.vendas_mes_qtd}</div><div class="detalhe">${moeda(t.vendas_mes_valor)}</div></div>
      <a class="numero" href="#/clientes?suporte=ativo"><div class="rotulo">Suportes ativos</div><div class="valor">${t.suportes_ativos}</div><div class="detalhe">dentro dos dias de suporte</div></a>
      <a class="numero ${t.suportes_vencendo ? "atencao" : ""}" href="#/clientes?suporte=vencendo"><div class="rotulo">Vencendo em até ${d.aviso_dias} dias</div><div class="valor">${t.suportes_vencendo}</div></a>
      <a class="numero ${t.suportes_vencidos ? "critico" : ""}" href="#/clientes?suporte=vencido"><div class="rotulo">Suportes vencidos</div><div class="valor">${t.suportes_vencidos}</div></a>
      <a class="numero ${t.monitor.vermelho ? "critico" : problemas ? "atencao" : ""}" href="#/clientes?monitor=problema"><div class="rotulo">Sistemas com problema</div><div class="valor">${problemas}</div><div class="detalhe">de ${t.monitorados} monitorados</div></a>
    </div>
    <div class="grade-2">
      <section class="cartao"><h2>Suportes vencendo</h2>${tabelaSuporte(d.suportes_vencendo, "Nenhum suporte vence nos próximos " + d.aviso_dias + " dias.")}</section>
      <section class="cartao"><h2>Monitoramento dos sistemas</h2>${tabelaMonitor(d.monitor)}</section>
      <section class="cartao"><h2>Vendas por mês <span class="muted pequeno">últimos 12 meses</span></h2><div id="grafico-vendas"></div></section>
      <section class="cartao"><h2>Suportes vencidos</h2>${tabelaSuporte(d.suportes_vencidos.slice(0, 10), "Nenhum suporte vencido.")}</section>
    </div>
    <section class="cartao" data-mt><h2>Últimas vendas</h2>${tabelaUltimasVendas(d.ultimas_vendas)}</section>`);
  graficoBarras(main.querySelector("#grafico-vendas"), d.vendas_por_mes);
  ligarLinhas(main);
}

function tabelaSuporte(lista, vazio) {
  if (!lista.length) return `<div class="vazio">${esc(vazio)}</div>`;
  return `<div class="tabela-rolagem"><table><thead><tr><th>Cliente</th><th>Fim do suporte</th><th>Situação</th></tr></thead><tbody>
    ${lista.map((c) => `<tr class="clicavel" data-link="#/clientes/${c.id}/vendas"><td><a href="#/clientes/${c.id}/vendas">${esc(c.nome)}</a><div class="muted pequeno">${esc(c.telefone || c.cidade || "")}</div></td>
      <td>${dataBr(c.suporte_fim)}<div class="muted pequeno">${diasTexto(c.dias_restantes)}</div></td><td>${etq(ETQ_SUPORTE, c.suporte_status)}</td></tr>`).join("")}
    </tbody></table></div>`;
}
function tabelaMonitor(lista) {
  if (!lista.length) return `<div class="vazio"><strong>Nenhum sistema monitorado ainda.</strong>Abra um cliente, vá na aba Monitoramento e gere a chave do sistema dele.</div>`;
  return `<div class="tabela-rolagem"><table><thead><tr><th>Cliente</th><th>Último sinal</th><th>Situação</th></tr></thead><tbody>
    ${lista.map((c) => `<tr class="clicavel" data-link="#/clientes/${c.id}/monitoramento"><td><a href="#/clientes/${c.id}/monitoramento">${esc(c.nome)}</a>
      ${c.alertas.length ? `<ul class="alertas">${c.alertas.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}</td>
      <td class="sem-quebra">${esc(tempoDesde(c.hb_ultimo))}<div class="muted pequeno">${c.hb_versao ? "versão " + esc(c.hb_versao) : ""}</div></td>
      <td>${etq(ETQ_MONITOR, c.monitor_status)}</td></tr>`).join("")}
    </tbody></table></div>`;
}
function tabelaUltimasVendas(lista) {
  if (!lista.length) return `<div class="vazio"><strong>Nenhuma venda registrada.</strong>Registre as vendas na aba “Vendas e suporte” de cada cliente.</div>`;
  return `<div class="tabela-rolagem"><table><thead><tr><th>Data</th><th>Cliente</th><th>Venda</th><th class="num">Valor</th><th>Suporte até</th><th>Situação</th></tr></thead><tbody>
    ${lista.map((v) => `<tr class="clicavel" data-link="#/clientes/${v.cliente_id}/vendas"><td>${dataBr(v.data_venda)}</td><td>${esc(v.cliente)}</td><td>${esc(v.descricao)}</td>
      <td class="num">${moeda(v.valor)}</td><td>${dataBr(v.suporte_fim)}</td><td>${etq(ETQ_SUPORTE, v.suporte_status)}</td></tr>`).join("")}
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
  if (!max) { el.innerHTML = `<div class="vazio">Ainda não há vendas nos últimos 12 meses.</div>`; return; }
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
    svg += caminho ? `<path class="barra" d="${caminho}"/>` : "";
    svg += `<text class="eixo" x="${x + bw / 2}" y="${A - 8}" text-anchor="middle">${esc(mesBr(d.mes))}</text>`;
    if (i === maiorI || (i === dados.length - 1 && Math.abs(i - maiorI) > 1)) svg += `<text class="rotulo-barra" x="${x + bw / 2}" y="${y(d.valor) - 6}" text-anchor="middle">${esc(moedaCurta(d.valor))}</text>`;
  });
  el.innerHTML = `<div class="grafico"><svg viewBox="0 0 ${L} ${A}" role="img" aria-label="Valor vendido por mês nos últimos 12 meses">${svg}</svg><div class="dica"></div></div>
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
async function telaClientes(filtros) {
  moldura("clientes", `<p class="muted">Carregando…</p>`);
  const clientes = await api("GET", "/api/clientes");
  const main = moldura("clientes", `
    <div class="topo"><div><h1>Clientes</h1><div class="sub">${clientes.length} ${clientes.length === 1 ? "cliente cadastrado" : "clientes cadastrados"}</div></div>
      <button class="btn primario" id="novo">Novo cliente</button></div>
    <section class="cartao">
      <div class="filtros">
        <input type="search" id="busca" placeholder="Buscar por nome, CNPJ/CPF, cidade ou telefone" aria-label="Buscar cliente" value="${esc(filtros.get("q") || "")}">
        <select id="f-suporte" aria-label="Filtrar por suporte">
          ${[["", "Todos os suportes"], ["ativo", "Suporte ativo"], ["vencendo", "Vencendo"], ["vencido", "Vencido"], ["sem_venda", "Sem venda"]].map(([v, t]) => `<option value="${v}" ${filtros.get("suporte") === v ? "selected" : ""}>${t}</option>`).join("")}
        </select>
        <select id="f-monitor" aria-label="Filtrar por monitoramento">
          ${[["", "Todo monitoramento"], ["problema", "Com problema"], ["verde", "Funcionando"], ["desligado", "Não monitorado"]].map(([v, t]) => `<option value="${v}" ${filtros.get("monitor") === v ? "selected" : ""}>${t}</option>`).join("")}
        </select>
        <select id="f-assin" aria-label="Filtrar por assinatura">
          ${[["", "Todas as assinaturas"], ["ativa", "Com assinatura ativa"], ["sem", "Sem assinatura ativa"]].map(([v, t]) => `<option value="${v}" ${filtros.get("assinatura") === v ? "selected" : ""}>${t}</option>`).join("")}
        </select>
        <label class="campo-check"><input type="checkbox" id="f-inativos" ${filtros.get("inativos") ? "checked" : ""}> Mostrar inativos</label>
      </div>
      <div id="lista"></div>
    </section>`);
  const lista = main.querySelector("#lista");
  const desenhar = () => {
    const termo = main.querySelector("#busca").value.trim().toLowerCase();
    const sup = main.querySelector("#f-suporte").value, mon = main.querySelector("#f-monitor").value, ass = main.querySelector("#f-assin").value;
    const inativos = main.querySelector("#f-inativos").checked;
    const vis = clientes.filter((c) =>
      (inativos || c.ativo) &&
      (!termo || [c.nome, c.documento, c.cidade, c.telefone, c.responsavel, c.email].some((v) => String(v || "").toLowerCase().includes(termo))) &&
      (!sup || (sup === "ativo" ? ["ativo", "vencendo"].includes(c.suporte_status) : c.suporte_status === sup)) &&
      (!mon || (mon === "problema" ? ["amarelo", "vermelho"].includes(c.monitor_status) : c.monitor_status === mon)) &&
      (!ass || (ass === "ativa" ? c.assinaturas_ativas > 0 : c.assinaturas_ativas === 0)));
    if (!clientes.length) { lista.innerHTML = `<div class="vazio"><strong>Nenhum cliente cadastrado.</strong>Comece cadastrando o primeiro cliente no botão “Novo cliente”.</div>`; return; }
    if (!vis.length) { lista.innerHTML = `<div class="vazio"><strong>Nenhum cliente com esses filtros.</strong><button class="btn pequeno" id="limpar">Limpar filtros</button></div>`; lista.querySelector("#limpar").onclick = () => (location.hash = "#/clientes"); return; }
    lista.innerHTML = `<div class="tabela-rolagem"><table><thead><tr><th>Cliente</th><th>Cidade</th><th>Suporte</th><th>Assinatura</th><th>Sistema</th></tr></thead><tbody>
      ${vis.map((c) => `<tr class="clicavel" data-link="#/clientes/${c.id}"><td><a href="#/clientes/${c.id}">${esc(c.nome)}</a>${c.ativo ? "" : ' <span class="etq neutro">Inativo</span>'}<div class="muted pequeno">${esc(c.documento || c.telefone || "")}</div></td>
        <td>${esc([c.cidade, c.uf].filter(Boolean).join(" / ") || "—")}</td>
        <td>${etq(ETQ_SUPORTE, c.suporte_status)}${c.suporte_fim ? `<div class="muted pequeno">até ${dataBr(c.suporte_fim)}</div>` : ""}</td>
        <td>${c.assinaturas_ativas ? `${etq(ETQ_ASSIN, "ativa")}<div class="muted pequeno">${moeda(c.mensalidade)}/mês</div>` : '<span class="muted">—</span>'}</td>
        <td>${etq(ETQ_MONITOR, c.monitor_status)}${c.hb_ultimo ? `<div class="muted pequeno">${esc(tempoDesde(c.hb_ultimo))}</div>` : ""}</td></tr>`).join("")}
      </tbody></table></div>`;
  };
  main.querySelectorAll(".filtros input, .filtros select").forEach((el) => el.addEventListener("input", desenhar));
  main.querySelector("#novo").addEventListener("click", novoCliente);
  ligarLinhas(main);
  desenhar();
}

const CAMPOS_CLIENTE = (c = {}) => [
  { nome: "nome", rotulo: "Nome da empresa / cliente", valor: c.nome, obrigatorio: true, inteiro: true },
  { nome: "documento", rotulo: "CNPJ / CPF", valor: c.documento },
  { nome: "responsavel", rotulo: "Responsável", valor: c.responsavel },
  { nome: "telefone", rotulo: "Telefone / WhatsApp", valor: c.telefone, tipo: "tel" },
  { nome: "email", rotulo: "E-mail", valor: c.email, tipo: "email" },
  { nome: "endereco", rotulo: "Endereço", valor: c.endereco, inteiro: true },
  { nome: "cidade", rotulo: "Cidade", valor: c.cidade },
  { nome: "uf", rotulo: "UF", valor: c.uf },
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
  moldura("clientes", `<p class="muted">Carregando…</p>`);
  const d = await api("GET", `/api/clientes/${id}`);
  const c = d.cliente;
  const contagem = { contratos: d.contratos.length, vendas: d.vendas.length, assinaturas: d.assinaturas.length, atendimentos: d.atendimentos.length };
  const main = moldura("clientes", `
    <a class="voltar" href="#/clientes">← Clientes</a>
    <div class="topo"><div><h1>${esc(c.nome)}</h1>
      <div class="sub acoes">${etq(ETQ_SUPORTE, c.suporte_status)}${c.suporte_fim ? `<span class="pequeno">suporte até ${dataBr(c.suporte_fim)} · ${diasTexto(c.dias_restantes)}</span>` : ""}
        ${etq(ETQ_MONITOR, c.monitor_status)}${c.ativo ? "" : '<span class="etq neutro">Inativo</span>'}</div></div>
      <div class="acoes"><button class="btn" id="editar">Editar dados</button></div></div>
    <nav class="abas" aria-label="Seções do cliente">${ABAS.map(([k, t]) => `<a href="#/clientes/${c.id}/${k}" class="${k === aba ? "ativo" : ""}">${t}${contagem[k] ? `<span class="cont">${contagem[k]}</span>` : ""}</a>`).join("")}</nav>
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
    <section class="cartao"><h2>Dados do cliente</h2><dl class="ficha">
      ${linha("CNPJ / CPF", esc(c.documento))}${linha("Responsável", esc(c.responsavel))}
      ${linha("Telefone", c.telefone ? `${esc(c.telefone)} · <a href="https://wa.me/${esc(waNumero(c.telefone))}" target="_blank" rel="noopener">WhatsApp</a>` : "")}
      ${linha("E-mail", c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : "")}
      ${linha("Endereço", esc([c.endereco, [c.cidade, c.uf].filter(Boolean).join(" / ")].filter(Boolean).join(" — ")))}
      ${linha("Cliente desde", dataBr(c.criado_em))}
      ${linha("Observações", esc(c.observacoes).replace(/\n/g, "<br>"))}
    </dl></section>
    <div class="pilha">
      <section class="cartao"><h2>Suporte</h2><dl class="ficha">
        ${linha("Situação", etq(ETQ_SUPORTE, c.suporte_status))}
        ${linha("Fim do suporte", c.suporte_fim ? `${dataBr(c.suporte_fim)} <span class="muted">(${diasTexto(c.dias_restantes)})</span>` : "")}
        ${linha("Última venda", ultimaVenda ? `${esc(ultimaVenda.descricao)} em ${dataBr(ultimaVenda.data_venda)}` : "")}
      </dl></section>
      <section class="cartao"><h2>Assinatura e contratos</h2><dl class="ficha">
        ${linha("Assinaturas ativas", c.assinaturas_ativas ? `${c.assinaturas_ativas} · ${moeda(c.mensalidade)}/mês` : "")}
        ${linha("Contratos", d.contratos.length ? `${d.contratos.length} arquivo(s) · último: ${esc(d.contratos[0].titulo)}` : "")}
      </dl></section>
      <section class="cartao"><h2>Sistema instalado</h2><dl class="ficha">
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
  el.innerHTML = `<section class="cartao"><h2>Contratos assinados <button class="btn primario" id="enviar">Enviar contrato</button></h2>
    ${d.contratos.length ? `<div class="tabela-rolagem"><table><thead><tr><th>Contrato</th><th>Assinado em</th><th>Validade</th><th>Arquivo</th><th></th></tr></thead><tbody>
      ${d.contratos.map((k) => `<tr><td><strong>${esc(k.titulo)}</strong>${k.observacoes ? `<div class="muted pequeno">${esc(k.observacoes)}</div>` : ""}</td>
        <td>${dataBr(k.data_assinatura)}</td><td>${dataBr(k.validade)}</td>
        <td class="pequeno">${esc(k.nome_original)}<div class="muted">${tamanhoArq(k.tamanho)}</div></td>
        <td><div class="acoes"><a class="btn pequeno" href="/api/contratos/${k.id}/arquivo" target="_blank" rel="noopener">Abrir</a>
          <a class="btn pequeno" href="/api/contratos/${k.id}/arquivo?baixar=1">Baixar</a>
          <button class="btn pequeno" data-editar="${k.id}">Editar</button>
          <button class="btn pequeno perigo" data-excluir="${k.id}">Excluir</button></div></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="vazio"><strong>Nenhum contrato enviado.</strong>Envie o PDF ou a foto do contrato assinado no botão “Enviar contrato”.</div>`}</section>`;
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
    { nome: "suporte_dias", rotulo: "Dias de suporte", tipo: "number", passo: "1", valor: v.suporte_dias ?? eu.config.suporte_dias, ajuda: "O fim do suporte é calculado a partir da data da venda." },
    { nome: "observacoes", rotulo: "Observações", tipo: "textarea", valor: v.observacoes },
  ];
  el.innerHTML = `<section class="cartao"><h2>Vendas e suporte <button class="btn primario" id="nova">Registrar venda</button></h2>
    ${d.vendas.length ? `<div class="tabela-rolagem"><table><thead><tr><th>Data</th><th>Venda</th><th class="num">Valor</th><th>Suporte</th><th>Fim do suporte</th><th>Situação</th><th></th></tr></thead><tbody>
      ${d.vendas.map((v) => `<tr><td>${dataBr(v.data_venda)}</td><td><strong>${esc(v.descricao)}</strong>${v.observacoes ? `<div class="muted pequeno">${esc(v.observacoes)}</div>` : ""}</td>
        <td class="num">${moeda(v.valor)}</td><td>${v.suporte_dias} dias</td><td>${dataBr(v.suporte_fim)}<div class="muted pequeno">${diasTexto(v.dias_restantes)}</div></td>
        <td>${etq(ETQ_SUPORTE, v.suporte_status)}</td>
        <td><div class="acoes"><button class="btn pequeno" data-editar="${v.id}">Editar</button><button class="btn pequeno perigo" data-excluir="${v.id}">Excluir</button></div></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="vazio"><strong>Nenhuma venda registrada.</strong>Ao registrar a venda, o sistema calcula sozinho o fim dos ${eu.config.suporte_dias} dias de suporte.</div>`}</section>`;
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
  el.innerHTML = `<section class="cartao"><h2>Assinaturas <button class="btn primario" id="nova">Nova assinatura</button></h2>
    ${d.assinaturas.length ? `<div class="tabela-rolagem"><table><thead><tr><th>Plano</th><th class="num">Valor mensal</th><th>Vencimento</th><th>Período</th><th>Situação</th><th></th></tr></thead><tbody>
      ${d.assinaturas.map((a) => `<tr><td><strong>${esc(a.plano)}</strong>${a.observacoes ? `<div class="muted pequeno">${esc(a.observacoes)}</div>` : ""}</td>
        <td class="num">${moeda(a.valor_mensal)}</td><td>${a.dia_vencimento ? "dia " + a.dia_vencimento : "—"}</td>
        <td>${dataBr(a.inicio)} até ${a.fim ? dataBr(a.fim) : "sem data"}</td><td>${etq(ETQ_ASSIN, a.status)}</td>
        <td><div class="acoes"><button class="btn pequeno" data-editar="${a.id}">Editar</button><button class="btn pequeno perigo" data-excluir="${a.id}">Excluir</button></div></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="vazio"><strong>Nenhuma assinatura.</strong>Cadastre aqui mensalidades e planos recorrentes do cliente.</div>`}</section>`;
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
  el.innerHTML = `<section class="cartao"><h2>Atendimentos <button class="btn primario" id="novo">Registrar atendimento</button></h2>
    ${d.atendimentos.length ? `<div class="tabela-rolagem"><table><thead><tr><th>Data</th><th>Canal</th><th>O que foi feito</th><th>Por</th><th></th></tr></thead><tbody>
      ${d.atendimentos.map((a) => `<tr><td>${dataBr(a.data)}</td><td>${esc(a.canal || "—")}</td><td>${esc(a.descricao).replace(/\n/g, "<br>")}</td><td class="muted">${esc(a.usuario)}</td>
        <td><button class="btn pequeno perigo" data-excluir="${a.id}">Excluir</button></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="vazio"><strong>Nenhum atendimento registrado.</strong>Anote aqui cada chamado de suporte, visita ou treinamento.</div>`}</section>`;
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
    <section class="cartao"><h2>Situação do sistema</h2>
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
      : `<div class="vazio"><strong>Monitoramento desligado.</strong>Gere uma chave e coloque no sistema instalado neste cliente. A partir daí ele avisa aqui a cada 15 minutos que está funcionando.</div>
         <button class="btn primario" id="gerar">Gerar chave do cliente</button>`}
      <div id="chave-nova"></div>
    </section>
    <section class="cartao"><h2>Como funciona</h2>
      <p>O sistema do cliente envia um sinal para <code>${esc(endereco)}</code> a cada 15 a 30 minutos, só com dados técnicos: versão, último backup e espaço em disco.</p>
      <ul>
        <li><span class="etq ok">Funcionando</span> último sinal há até ${cfg.hb_amarelo_min} min.</li>
        <li><span class="etq atencao">Atenção</span> sem sinal há mais de ${cfg.hb_amarelo_min} min, backup com problema ou disco quase cheio.</li>
        <li><span class="etq critico">Sem sinal</span> nenhum sinal há mais de ${Math.round(cfg.hb_vermelho_min / 60)} h.</li>
      </ul>
      <p class="muted pequeno">Se a internet do cliente cair, o sistema dele continua funcionando normalmente na rede local; só este painel mostra que está sem sinal.</p>
    </section></div>
    <section class="cartao" data-mt><h2>Últimos sinais recebidos</h2>
      ${d.heartbeats.length ? `<div class="tabela-rolagem"><table><thead><tr><th>Recebido em</th><th>Versão</th><th>Último backup</th><th class="num">Disco livre</th></tr></thead><tbody>
        ${d.heartbeats.map((h) => `<tr><td>${dataHoraBr(h.recebido_em)}</td><td>${esc(h.versao || "—")}</td>
          <td>${h.ultimo_backup ? dataHoraBr(h.ultimo_backup) : "—"}${h.backup_ok === 0 ? ' <span class="etq critico">Falhou</span>' : ""}</td>
          <td class="num">${h.disco_livre_gb != null ? h.disco_livre_gb.toFixed(1).replace(".", ",") + " GB" : "—"}</td></tr>`).join("")}
      </tbody></table></div>` : `<div class="vazio">Nenhum sinal recebido ainda.</div>`}</section>`;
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
async function telaConfig() {
  moldura("config", `<p class="muted">Carregando…</p>`);
  const usuarios = await api("GET", "/api/usuarios");
  const cfg = eu.config;
  const main = moldura("config", `
    <div class="topo"><div><h1>Configurações</h1></div></div>
    <div class="grade-2">
      <section class="cartao"><h2>Usuários <button class="btn primario pequeno" id="novo-usuario">Novo usuário</button></h2>
        <table><thead><tr><th>Usuário</th><th>Nome</th><th></th></tr></thead><tbody>
        ${usuarios.map((u) => `<tr><td>${esc(u.usuario)}</td><td>${esc(u.nome)}</td><td>${u.usuario === eu.usuario ? '<span class="muted pequeno">você</span>' : `<button class="btn pequeno perigo" data-excluir="${u.id}" data-nome="${esc(u.usuario)}">Excluir</button>`}</td></tr>`).join("")}
        </tbody></table>
        <div class="acoes" data-mt><button class="btn" id="senha">Trocar minha senha</button></div>
      </section>
      <section class="cartao"><h2>Regras em uso</h2><dl class="ficha">
        <dt>Suporte padrão</dt><dd>${cfg.suporte_dias} dias a partir da data da venda</dd>
        <dt>“Vencendo”</dt><dd>faltam ${cfg.aviso_dias} dias ou menos</dd>
        <dt>Sinal atrasado</dt><dd>amarelo após ${cfg.hb_amarelo_min} min, vermelho após ${Math.round(cfg.hb_vermelho_min / 60)} h</dd>
        <dt>Backup atrasado</dt><dd>mais de ${cfg.backup_max_horas} h sem backup</dd>
      </dl><p class="muted pequeno">Esses valores mudam nas variáveis do servidor (veja o LEIA-ME).</p></section>
    </div>`);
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
// atualiza o painel sozinho a cada 2 minutos
setInterval(() => { if (eu && (location.hash === "#/painel" || !location.hash) && !document.querySelector("dialog[open]")) telaPainel().catch(() => {}); }, 120000);
