"use strict";
// Função da Vercel: todas as rotas /api/* chegam aqui (veja vercel.json).
let app = null, erroAoCarregar = null;
try { app = require("../lib/app"); } catch (e) { erroAoCarregar = e; console.error("Falha ao carregar o sistema:", e); }

module.exports = async (req, res) => {
  if (!app) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ erro: "Falha ao iniciar o sistema: " + (erroAoCarregar?.message || "desconhecida") }));
    return;
  }
  try { await app.tratarApi(req, res); }
  catch (e) { console.error(e); if (!res.headersSent) { res.statusCode = 500; res.end(JSON.stringify({ erro: "Erro interno." })); } }
};
