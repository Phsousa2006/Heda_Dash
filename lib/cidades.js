"use strict";
/* Localiza um cliente no mapa pela cidade e UF do cadastro (sem serviço externo). */
const dados = require("./geo/cidades-br.json");
const normalizar = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function localizar(cidade, uf) {
  const sigla = String(uf || "").trim().toUpperCase();
  const nome = normalizar(cidade);
  const estados = dados[sigla] ? [[sigla, dados[sigla]]] : Object.entries(dados);
  if (nome) {
    for (const [s, e] of estados) if (e.m[nome]) return { lat: e.m[nome][0], lng: e.m[nome][1], uf: s, preciso: true };
  }
  if (dados[sigla]) return { lat: dados[sigla].c[0], lng: dados[sigla].c[1], uf: sigla, preciso: false };
  return null;
}
module.exports = { localizar, normalizar };
