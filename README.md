# Gestão de Clientes

Sistema interno da empresa para acompanhar os clientes do Sistema de Estoque:

- **Clientes**, cada um com a sua página e abas: Resumo, Contratos, Vendas e suporte, Assinaturas, Atendimentos e Monitoramento.
- **Contratos assinados**: envio do PDF, foto ou Word do contrato (até 20 MB), com data de assinatura e validade. Abrir e baixar pelo próprio sistema.
- **Suporte de 90 dias** calculado sozinho a partir da data de cada venda. O cliente fica *Suporte ativo*, *Vencendo* (faltam 15 dias ou menos) ou *Vencido*.
- **Painel** com clientes ativos, assinaturas ativas e receita mensal, vendas do mês, suportes ativos, vencendo e vencidos, gráfico de vendas dos últimos 12 meses e o monitoramento dos sistemas.
- **Monitoramento (heartbeat)**: o sistema instalado no cliente manda um sinal de vida a cada 15 minutos. Verde até 1 h sem sinal, amarelo depois disso (ou se o backup falhou / disco quase cheio), vermelho com mais de 6 h sem sinal.
- Login com usuário e senha, vários usuários.

Roda na **Vercel** (banco Postgres da Neon + arquivos no Vercel Blob privado) ou no seu computador (SQLite e pasta local, sem configurar nada). O código é o mesmo; ele escolhe sozinho pelo que estiver configurado.

## Versão de teste na Vercel (sem configurar nada)

Se a Vercel não tiver banco configurado, o sistema entra sozinho no **modo de teste**: já vem com clientes, vendas, contratos e sinais de exemplo, e a tela de entrada mostra o login (`admin` / `demo1234`).

1. Na Vercel: **Add New → Project** e importe o repositório `Heda_Dash`.
2. Deixe *Framework Preset* em **Other** e clique em **Deploy**.
3. Abra o endereço que a Vercel mostrar.

No modo de teste os dados ficam numa pasta temporária: dá para cadastrar e testar à vontade, mas eles podem sumir quando o servidor reinicia, e os contratos ficam limitados a 4 MB. Quem tiver o endereço consegue entrar, então não coloque dados reais. Quando criar o banco (passos abaixo), o modo de teste desliga sozinho.

## Colocar na Vercel para uso real (passo a passo)

1. Na Vercel: **Add New → Project** e importe o repositório `Heda_Dash`. Deixe *Framework Preset* em **Other** e clique em **Deploy**. Até terminar os passos abaixo, o sistema mostra uma mensagem dizendo o que falta configurar.
2. **Banco de dados:** no projeto, aba **Storage → Create Database → Neon (Postgres)**, plano gratuito, região *São Paulo* (ou a mais próxima) e conecte ao projeto. A Vercel cria a variável `DATABASE_URL` sozinha.
3. **Arquivos dos contratos:** ainda em **Storage → Create → Blob**, escolha acesso **Private** e marque **Add a read-write token env var** (cria `BLOB_READ_WRITE_TOKEN`, necessário para enviar arquivos grandes direto do navegador).
4. **Senha do primeiro acesso:** em **Settings → Environment Variables**, crie `ADMIN_SENHA` com uma senha forte.
5. Em **Deployments**, clique nos três pontinhos do último deploy → **Redeploy**.
6. Abra o endereço do projeto (ex.: `heda-dash.vercel.app`), entre com o usuário `admin` e a senha do passo 4. Depois troque a senha em **Configurações** (a variável `ADMIN_SENHA` só é usada para criar o admin na primeira vez).

As tabelas do banco são criadas sozinhas no primeiro acesso. Contratos podem ter até 20 MB.

## Rodar no computador

```bash
npm install
npm start                       # http://localhost:8090 (SQLite em ./dados)
node iniciar-local.js --redefinir-senha admin
npm test                        # testes com SQLite
npm run test:pg                 # mesmos testes com Postgres (PGlite)
```

No computador os dados ficam na pasta `dados/` (banco `gestao.db` e pasta `contratos/`). Se quiser usar o banco da Vercel localmente, coloque `DATABASE_URL` e `BLOB_READ_WRITE_TOKEN` nas variáveis de ambiente (`vercel env pull`).

### Variáveis (opcionais)

| Variável | Padrão | O que faz |
|---|---|---|
| `DATABASE_URL` | — | Postgres (Neon). Sem ela, usa SQLite local |
| `BLOB_READ_WRITE_TOKEN` | — | Vercel Blob privado para os contratos. Sem ela, usa a pasta local |
| `MODO_TESTE` | — | `1` força o modo de teste com dados de exemplo |
| `ADMIN_SENHA` | aleatória no PC | Senha do `admin` criado no primeiro uso (obrigatória na Vercel) |
| `SUPORTE_DIAS` | 90 | Dias de suporte padrão de cada venda |
| `AVISO_DIAS` | 15 | A partir de quantos dias o suporte aparece como "vencendo" |
| `HB_AMARELO_MIN` | 60 | Minutos sem sinal para ficar amarelo |
| `HB_VERMELHO_MIN` | 360 | Minutos sem sinal para ficar vermelho |
| `BACKUP_MAX_HORAS` | 26 | Horas sem backup para gerar alerta |
| `DISCO_MIN_GB` | 5 | Espaço livre mínimo antes do alerta de disco |
| `HB_RETENCAO_DIAS` | 30 | Por quantos dias o histórico de sinais é guardado |
| `FUSO` | America/Sao_Paulo | Fuso usado para "hoje" |

As regras de suporte, sinal, backup e disco também podem ser editadas na tela **Configurações → Regras de uso**. O que for salvo lá fica no banco e vale no lugar das variáveis acima.

O mapa do painel localiza cada cliente pela **cidade e UF** do cadastro, sem serviço externo. Os dados das cidades vêm de `kelvins/municipios-brasileiros` e o contorno dos estados de `codeforamerica/click_that_hood`; para atualizar, rode `node scripts/gerar-mapa.js municipios.csv estados.csv brazil-states.geojson`.

### Estrutura

- `public/` tela (HTML, CSS e JavaScript puro). `public/vendor/blob-upload.js` é gerado por `npm run vendor:blob`.
- `api/index.js` função da Vercel; todas as rotas `/api/*` chegam nela (`vercel.json`).
- `lib/app.js` regras e rotas; `lib/db.js` banco (Postgres ou SQLite); `lib/arquivos.js` contratos (Blob ou pasta).
- `iniciar-local.js` servidor para rodar no computador.

## API de heartbeat (para o Estoque)

1. Na página do cliente, aba **Monitoramento**, clique em **Gerar chave do cliente**. A chave aparece uma vez só.
2. O sistema do cliente envia, a cada 15 a 30 minutos:

```http
POST /api/heartbeat
Authorization: Bearer hb_xxxxxxxx
Content-Type: application/json

{
  "versao": "4.6.0",
  "ultimo_backup": "2026-12-14T17:30:00-03:00",
  "backup_ok": true,
  "disco_livre_gb": 120.5,
  "disco_total_gb": 240,
  "sistema": "Windows 10"
}
```

Todos os campos são opcionais. **Só esses dados técnicos são guardados**; qualquer outro campo é descartado, então peças, OS e dados dos clientes do cliente nunca chegam aqui. Recomenda-se citar o envio desses dados técnicos no contrato.

Respostas: `200` recebido, `401` chave inválida, `429` sinal repetido em menos de 20 s.

O endereço é `https://SEU-PROJETO.vercel.app/api/heartbeat`. Um exemplo pronto de envio está em [`exemplos/enviar-heartbeat.js`](exemplos/enviar-heartbeat.js). Se a internet do cliente cair, o Estoque continua funcionando na rede local; só o painel mostra "sem sinal".

Gerar uma chave nova invalida a anterior na hora. A chave é guardada só como hash no banco.

## Segurança

- Senhas com scrypt, sessão em cookie `HttpOnly` + `SameSite=Strict` + `Secure`, bloqueio de 5 min após 5 senhas erradas.
- Toda alteração exige o cabeçalho `X-Gestao: 1` (proteção contra requisições de outros sites).
- Contratos: só PDF, imagem e Word, com conferência do conteúdo real do arquivo; ficam em Blob **privado** e só abrem para quem está logado.
- Cabeçalhos de segurança (CSP sem scripts embutidos, `nosniff`, `X-Frame-Options`).
