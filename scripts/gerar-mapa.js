"use strict";
/*
 * Gera os dados de localização usados no painel (rodar só quando quiser atualizar):
 *   node scripts/gerar-mapa.js municipios.csv estados.csv brazil-states.geojson
 * Fontes: github.com/kelvins/municipios-brasileiros (MIT) e
 *         github.com/codeforamerica/click_that_hood (contorno dos estados).
 * Saída: lib/geo/cidades-br.json (coordenadas por cidade) e public/mapa-br.json (pontos do mapa).
 */
const fs = require("node:fs");
const path = require("node:path");
const [municipiosCsv, estadosCsv, geojson] = process.argv.slice(2);
const normalizar = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const linhas = (f) => fs.readFileSync(f, "utf8").replace(/^﻿/, "").trim().split(/\r?\n/).slice(1).map((l) => l.split(","));

const estados = {}, ufPorCodigo = {};
for (const [cod, uf, , lat, lng] of linhas(estadosCsv)) { ufPorCodigo[cod] = uf; estados[uf] = { c: [Number(lat), Number(lng)], m: {} }; }
for (const [, nome, lat, lng, , codUf] of linhas(municipiosCsv)) {
  const uf = ufPorCodigo[codUf];
  estados[uf].m[normalizar(nome)] = [Number(lat), Number(lng)];
}
fs.writeFileSync(path.join(__dirname, "..", "lib", "geo", "cidades-br.json"), JSON.stringify(estados));

// pontos em grade hexagonal dentro do contorno do Brasil
const geo = JSON.parse(fs.readFileSync(geojson, "utf8"));
const SIGLA = { "Acre": "AC", "Alagoas": "AL", "Amapá": "AP", "Amazonas": "AM", "Bahia": "BA", "Ceará": "CE", "Distrito Federal": "DF", "Espírito Santo": "ES", "Goiás": "GO", "Maranhão": "MA", "Mato Grosso": "MT", "Mato Grosso do Sul": "MS", "Minas Gerais": "MG", "Pará": "PA", "Paraíba": "PB", "Paraná": "PR", "Pernambuco": "PE", "Piauí": "PI", "Rio de Janeiro": "RJ", "Rio Grande do Norte": "RN", "Rio Grande do Sul": "RS", "Rondônia": "RO", "Roraima": "RR", "Santa Catarina": "SC", "São Paulo": "SP", "Sergipe": "SE", "Tocantins": "TO" };
const poligonos = [];
for (const f of geo.features) {
  const uf = f.properties.sigla || SIGLA[f.properties.name];
  if (!uf) throw new Error("Estado sem sigla: " + JSON.stringify(f.properties));
  const multi = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const p of multi) poligonos.push({ uf, aneis: p });
}
const dentro = (x, y, anel) => { let d = false; for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) { const [xi, yi] = anel[i], [xj, yj] = anel[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d; } return d; };
const ufDoPonto = (lng, lat) => { for (const p of poligonos) if (dentro(lng, lat, p.aneis[0]) && !p.aneis.slice(1).some((a) => dentro(lng, lat, a))) return p.uf; return null; };

// projeção: equiretangular com correção de cosseno na latitude média do Brasil
const B = { oeste: -74.2, leste: -34.6, norte: 5.5, sul: -34 }, COS = Math.cos((-14 * Math.PI) / 180);
const ESC = 10; // unidades por grau
const W = (B.leste - B.oeste) * COS * ESC, H = (B.norte - B.sul) * ESC;
const PASSO = 0.62; // graus entre pontos
const pontos = [];
let linha = 0;
for (let lat = B.norte; lat >= B.sul; lat -= PASSO * 0.866, linha++) {
  for (let lng = B.oeste + (linha % 2 ? PASSO / (2 * COS) : 0); lng <= B.leste; lng += PASSO / COS) {
    const uf = ufDoPonto(lng, lat);
    if (uf) pontos.push([+((lng - B.oeste) * COS * ESC).toFixed(1), +((B.norte - lat) * ESC).toFixed(1), uf]);
  }
}
const centros = {};
for (const [uf, e] of Object.entries(estados)) centros[uf] = [+((e.c[1] - B.oeste) * COS * ESC).toFixed(1), +((B.norte - e.c[0]) * ESC).toFixed(1)];
fs.writeFileSync(path.join(__dirname, "..", "public", "mapa-br.json"), JSON.stringify({ proj: { oeste: B.oeste, norte: B.norte, cos: COS, esc: ESC }, largura: +W.toFixed(1), altura: +H.toFixed(1), raio: +(PASSO * ESC * 0.36).toFixed(2), centros, pontos }));
console.log("cidades:", Object.values(estados).reduce((s, e) => s + Object.keys(e.m).length, 0), "pontos:", pontos.length, "tamanho", W.toFixed(0), "x", H.toFixed(0));
