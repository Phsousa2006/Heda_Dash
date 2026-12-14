"use strict";
// Função da Vercel: todas as rotas /api/* chegam aqui (veja vercel.json).
const { tratarApi } = require("../lib/app");
module.exports = (req, res) => tratarApi(req, res);
