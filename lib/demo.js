"use strict";
/*
 * Modo de teste: dados de exemplo para ver o sistema funcionando
 * sem banco nem Blob configurados. Na Vercel os dados ficam na pasta
 * temporária da função e podem ser apagados quando ela reinicia.
 */
const USUARIO = "admin";
const SENHA = "demo1234";

const dia = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const horasAtras = (h) => new Date(Date.now() - h * 3600000).toISOString();
const minAtras = (m) => new Date(Date.now() - m * 60000).toISOString();

async function semear(bd, sha256) {
  const t = new Date().toISOString();
  const clientes = [
    { nome: "Retífica Alfa Motores", documento: "12.345.678/0001-90", responsavel: "Carlos Souza", telefone: "(19) 99999-1111", email: "contato@alfamotores.com.br", cidade: "Campinas", uf: "SP",
      vendas: [[12, "Sistema de Estoque — licença", 1800]], assinatura: 149.9,
      sinal: { min: 6, versao: "4.6.0", backupH: 3, ok: 1, livre: 118.4, total: 237 }, atendimento: "Ajuda para cadastrar kit de juntas." },
    { nome: "Retífica Beta", documento: "23.456.789/0001-01", responsavel: "Marcos Lima", telefone: "(11) 98888-2222", cidade: "Jundiaí", uf: "SP",
      vendas: [[82, "Sistema de Estoque — licença", 1500]], sinal: { min: 95, versao: "4.6.0", backupH: 20, ok: 1, livre: 64, total: 120 } },
    { nome: "Motores Gama Ltda", responsavel: "Paulo Reis", telefone: "(19) 97777-3333", cidade: "Campinas", uf: "SP",
      vendas: [[130, "Sistema de Estoque — licença", 1500]], sinal: { min: 60 * 30, versao: "4.5.2", backupH: 50, ok: 1, livre: 80, total: 240 } },
    { nome: "Diesel Delta", documento: "34.567.890/0001-12", responsavel: "Ana Prado", telefone: "(31) 96666-4444", cidade: "Belo Horizonte", uf: "MG",
      vendas: [[40, "Sistema de Estoque — licença", 2200], [300, "Sistema de Estoque — versão antiga", 1100]], assinatura: 149.9,
      sinal: { min: 10, versao: "4.5.2", backupH: 40, ok: 0, livre: 3.2, total: 120 }, atendimento: "Backup falhando: orientado a liberar espaço no disco." },
    { nome: "Retífica Épsilon", responsavel: "João Martins", telefone: "(16) 95555-5555", cidade: "Ribeirão Preto", uf: "SP",
      vendas: [[5, "Sistema de Estoque — licença", 1900]], assinatura: 99.9 },
    { nome: "Usinagem Zeta", responsavel: "Fernanda Alves", telefone: "(41) 94444-6666", cidade: "Curitiba", uf: "PR",
      vendas: [[200, "Sistema de Estoque — licença", 1200], [95, "Treinamento da equipe", 400]] },
    { nome: "Retífica Nordeste Diesel", responsavel: "Rafael Costa", telefone: "(81) 93333-7777", cidade: "Recife", uf: "PE",
      vendas: [[25, "Sistema de Estoque — licença", 2100]], assinatura: 179.9, sinal: { min: 4, versao: "4.6.0", backupH: 5, ok: 1, livre: 210, total: 480 } },
    { nome: "Motores Cerrado", responsavel: "Luciana Melo", telefone: "(62) 92222-8888", cidade: "Goiânia", uf: "GO",
      vendas: [[60, "Sistema de Estoque — licença", 1700]], assinatura: 129.9, sinal: { min: 12, versao: "4.6.0", backupH: 8, ok: 1, livre: 90, total: 240 } },
    { nome: "Retífica Gaúcha", responsavel: "Bruno Schmidt", telefone: "(51) 91111-9999", cidade: "Caxias do Sul", uf: "RS",
      vendas: [[78, "Sistema de Estoque — licença", 1600]] },
  ];
  for (const c of clientes) {
    const id = await bd.inserir(`INSERT INTO clientes (nome, documento, responsavel, telefone, email, cidade, uf, observacoes, ativo, criado_em, atualizado_em)
      VALUES (?,?,?,?,?,?,?,?,1,?,?)`, [c.nome, c.documento || null, c.responsavel || null, c.telefone || null, c.email || null, c.cidade, c.uf, "Cliente de exemplo do modo de teste.", t, t]);
    for (const [diasAtras, desc, valor] of c.vendas) {
      await bd.exec("INSERT INTO vendas (cliente_id, data_venda, descricao, valor, suporte_dias, forma_pagamento, parcelas, criado_em) VALUES (?,?,?,?,90,?,?,?)", [id, dia(diasAtras), desc, valor, ...[["pix", null], ["credito", 3], ["boleto", 2], ["transferencia", null]][(id + diasAtras) % 4], t]);
    }
    if (c.assinatura) {
      await bd.exec("INSERT INTO assinaturas (cliente_id, plano, valor_mensal, inicio, dia_vencimento, status, criado_em) VALUES (?,?,?,?,10,'ativa',?)", [id, "Mensalidade + suporte", c.assinatura, dia(c.vendas[0][0]), t]);
    }
    if (c.atendimento) {
      await bd.exec("INSERT INTO atendimentos (cliente_id, data, canal, descricao, usuario, criado_em) VALUES (?,?,?,?,?,?)", [id, dia(2), "WhatsApp", c.atendimento, "Administrador", t]);
    }
    if (c.sinal) {
      const s = c.sinal;
      const chave = "hb_demo_" + id;
      await bd.exec(`UPDATE clientes SET chave_hash = ?, chave_prefixo = ?, chave_criada_em = ?, hb_ultimo = ?, hb_versao = ?, hb_ultimo_backup = ?, hb_backup_ok = ?,
        hb_disco_livre_gb = ?, hb_disco_total_gb = ?, hb_sistema = ? WHERE id = ?`,
        [sha256(chave), chave.slice(0, 7), t, minAtras(s.min), s.versao, horasAtras(s.backupH), s.ok, s.livre, s.total, "Windows 10", id]);
      for (let i = 0; i < 6; i++) {
        await bd.exec("INSERT INTO heartbeats (cliente_id, recebido_em, versao, ultimo_backup, backup_ok, disco_livre_gb, disco_total_gb, sistema) VALUES (?,?,?,?,?,?,?,?)",
          [id, minAtras(s.min + i * 15), s.versao, horasAtras(s.backupH), s.ok, s.livre, s.total, "Windows 10"]);
      }
    }
  }
}

module.exports = { USUARIO, SENHA, semear };
