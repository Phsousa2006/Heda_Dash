"use strict";
/*
 * Onde ficam os arquivos dos contratos:
 *  - Vercel Blob (privado): quando existe BLOB_READ_WRITE_TOKEN.
 *    O navegador envia o arquivo direto para o Blob (sem o limite de 4,5 MB das funções)
 *    e o servidor só libera o envio para quem está logado.
 *  - Pasta local: no seu computador.
 */
const fs = require("node:fs");
const path = require("node:path");
const { Readable } = require("node:stream");

const usaBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;

function local(pasta) {
  const dir = path.join(pasta, "contratos");
  fs.mkdirSync(dir, { recursive: true });
  const caminho = (nome) => {
    const c = path.join(dir, path.basename(nome));
    return c;
  };
  return {
    modo: "local",
    async salvar(nome, buf) { fs.writeFileSync(caminho(nome), buf); },
    async existe(nome) { return fs.existsSync(caminho(nome)); },
    async inicio(nome, n = 16) {
      const fd = fs.openSync(caminho(nome), "r");
      try { const b = Buffer.alloc(n); const lidos = fs.readSync(fd, b, 0, n, 0); return b.subarray(0, lidos); } finally { fs.closeSync(fd); }
    },
    async ler(nome) {
      if (!fs.existsSync(caminho(nome))) return null;
      return { stream: fs.createReadStream(caminho(nome)) };
    },
    async apagar(nome) { fs.rmSync(caminho(nome), { force: true }); },
  };
}

function blob() {
  const sdk = require("@vercel/blob");
  return {
    modo: "blob",
    async info(nome) {
      try { return await sdk.head(nome); } catch (e) { if (e instanceof sdk.BlobNotFoundError) return null; throw e; }
    },
    async inicio(nome, n = 16) {
      const r = await sdk.get(nome, { access: "private" });
      if (!r || r.statusCode !== 200) return Buffer.alloc(0);
      const leitor = r.stream.getReader();
      const partes = []; let tam = 0;
      while (tam < n) { const { done, value } = await leitor.read(); if (done) break; partes.push(Buffer.from(value)); tam += value.length; }
      leitor.cancel().catch(() => {});
      return Buffer.concat(partes).subarray(0, n);
    },
    async ler(nome) {
      const r = await sdk.get(nome, { access: "private" });
      if (!r || r.statusCode !== 200) return null;
      return { stream: Readable.fromWeb(r.stream) };
    },
    async apagar(nome) { await sdk.del(nome).catch(() => {}); },
  };
}

let atual = null;
module.exports = {
  usaBlob,
  abrir(pasta, teste = false) { if (!atual) atual = usaBlob() && !teste ? blob() : local(pasta); return atual; },
};
