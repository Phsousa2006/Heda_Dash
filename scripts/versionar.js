"use strict";
/* Roda no build da Vercel: põe a versão (commit) nos links do CSS e do JS para o navegador nunca usar arquivo antigo. */
const fs = require("node:fs");
const path = require("node:path");
const versao = String(process.env.VERCEL_GIT_COMMIT_SHA || Date.now().toString(36)).slice(0, 7);
const arq = path.join(__dirname, "..", "public", "index.html");
fs.writeFileSync(arq, fs.readFileSync(arq, "utf8").replaceAll("__VERSAO__", versao));
console.log("versão nos arquivos:", versao);
