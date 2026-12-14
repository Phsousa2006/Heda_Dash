"use strict";
/* Localiza um cliente no mapa pela cidade e UF do cadastro (sem serviço externo). */
const dados = require("./geo/cidades-br.json");
const normalizar = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const NOMES_UF = {
  acre: "AC", alagoas: "AL", amapa: "AP", amazonas: "AM", bahia: "BA", ceara: "CE", "distrito federal": "DF", "espirito santo": "ES",
  goias: "GO", maranhao: "MA", "mato grosso": "MT", "mato grosso do sul": "MS", "minas gerais": "MG", para: "PA", paraiba: "PB",
  parana: "PR", pernambuco: "PE", piaui: "PI", "rio de janeiro": "RJ", "rio grande do norte": "RN", "rio grande do sul": "RS",
  rondonia: "RO", roraima: "RR", "santa catarina": "SC", "sao paulo": "SP", sergipe: "SE", tocantins: "TO",
};
// abreviações comuns na hora de digitar
const ABREV = [[/\bs\b/g, "sao"], [/\bsta\b/g, "santa"], [/\bsto\b/g, "santo"], [/\bn sra\b/g, "nossa senhora"], [/\bnsa sra\b/g, "nossa senhora"], [/\bmal\b/g, "marechal"], [/\bpres\b/g, "presidente"], [/\bgov\b/g, "governador"], [/\bcel\b/g, "coronel"], [/\bdr\b/g, "doutor"]];

function siglaDe(uf) {
  const n = normalizar(uf);
  if (!n) return "";
  if (n.length === 2 && dados[n.toUpperCase()]) return n.toUpperCase();
  return NOMES_UF[n] || "";
}

function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const at = [i];
    for (let j = 1; j <= b.length; j++) at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = at;
  }
  return ant[b.length];
}

const cache = new Map();
function localizar(cidade, uf) {
  const chave = cidade + "|" + uf;
  if (!cache.has(chave)) { if (cache.size > 5000) cache.clear(); cache.set(chave, localizarSemCache(cidade, uf)); }
  return cache.get(chave);
}
function localizarSemCache(cidade, uf) {
  let texto = String(cidade || "");
  let sigla = siglaDe(uf);
  // "Campinas - SP", "Campinas/SP", "Campinas, SP" ou "Campinas (SP)"
  const m = texto.match(/^(.*?)[\s]*[-/,(]\s*([A-Za-z]{2})\s*\)?\s*$/);
  if (m && dados[m[2].toUpperCase()]) { texto = m[1]; sigla = sigla || m[2].toUpperCase(); }
  let nome = normalizar(texto);
  for (const [re, por] of ABREV) nome = nome.replace(re, por);
  const estados = sigla ? [[sigla, dados[sigla]]] : Object.entries(dados);
  if (nome) {
    for (const [s, e] of estados) if (e.m[nome]) return { lat: e.m[nome][0], lng: e.m[nome][1], uf: s, preciso: true };
    // erro de digitação: pega a cidade com o nome mais parecido
    const limite = nome.length <= 5 ? 1 : nome.length <= 10 ? 2 : 3;
    let melhor = null;
    for (const [s, e] of estados) for (const n of Object.keys(e.m)) {
      const d = distancia(nome, n);
      if (d <= limite && (!melhor || d < melhor.d)) melhor = { d, s, c: e.m[n] };
    }
    if (melhor) return { lat: melhor.c[0], lng: melhor.c[1], uf: melhor.s, preciso: true };
  }
  if (sigla) return { lat: dados[sigla].c[0], lng: dados[sigla].c[1], uf: sigla, preciso: false };
  return null;
}
module.exports = { localizar, normalizar, siglaDe };
