#!/usr/bin/env node
"use strict";
/*
 * Servidor local (no seu computador). Na Vercel quem responde é api/index.js.
 *
 *   node iniciar-local.js                       # http://localhost:8090
 *   node iniciar-local.js --porta 9000 --dados ./dados
 *   node iniciar-local.js --redefinir-senha admin
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function arg(nome, padrao) { const i = process.argv.indexOf(nome); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : padrao; }
if (process.argv.includes("--dados")) process.env.DADOS_DIR = arg("--dados");
const PORTA = Number(arg("--porta", process.env.PORT || 8090));

const app = require("./lib/app");
const PUBLICO = path.join(__dirname, "public");
const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self' https://vercel.com https://*.blob.vercel-storage.com; frame-src 'self' blob:; object-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2" };

function estatico(req, res, caminhoUrl) {
  let rel = decodeURIComponent(caminhoUrl);
  if (rel === "/" || !path.extname(rel)) rel = "/index.html";
  const arq = path.join(PUBLICO, path.normalize(rel));
  if (!arq.startsWith(PUBLICO + path.sep) || !fs.existsSync(arq) || !fs.statSync(arq).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); res.end("Não encontrado"); return;
  }
  res.writeHead(200, { "Content-Type": TIPOS[path.extname(arq)] || "application/octet-stream", "Cache-Control": "no-cache",
    "Content-Security-Policy": CSP, "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" });
  fs.createReadStream(arq).pipe(res);
}

const servidor = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://local");
  if (pathname.startsWith("/api/")) return app.tratarApi(req, res);
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); res.end(); return; }
  estatico(req, res, pathname);
});

async function principal() {
  app.preparar();
  const i = process.argv.indexOf("--redefinir-senha");
  if (i >= 0) {
    const usuario = process.argv[i + 1];
    const u = usuario && await app.bd.um("SELECT * FROM usuarios WHERE usuario = ?", [usuario]);
    if (!u) { console.error("Usuário não encontrado: " + (usuario || "(informe o usuário)")); process.exit(1); }
    const senha = crypto.randomBytes(9).toString("base64url");
    const { salt, hash } = await app.gerarSenha(senha);
    await app.bd.exec("UPDATE usuarios SET salt = ?, hash = ? WHERE id = ?", [salt, hash, u.id]);
    await app.bd.exec("DELETE FROM sessoes WHERE usuario_id = ?", [u.id]);
    console.log(`Nova senha de ${usuario}: ${senha}`);
    process.exit(0);
  }
  const senha = await app.garantirAdmin();
  if (senha) console.log(`\n  Primeiro acesso:  usuário admin   senha: ${senha}\n  Troque a senha em Configurações depois de entrar.\n`);
  await app.limpeza();
  setInterval(() => app.limpeza().catch(() => {}), 3600000).unref();
  servidor.listen(PORTA, () => console.log(`Gestão de Clientes rodando em http://localhost:${PORTA}`));
}
principal();
