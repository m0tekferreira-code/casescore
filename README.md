# CaseScore

Plataforma de triagem inteligente de casos jurídicos para escritórios de advocacia. O advogado descreve o caso em texto livre e recebe, em segundos, uma classificação estruturada e um parecer jurídico completo gerado por IA.

---

## O problema que resolve

Escritórios de advocacia perdem tempo analisando casos antes mesmo de decidir se vale a pena aceitá-los. O CaseScore automatiza essa triagem inicial: o advogado cola a descrição do caso, e o sistema devolve probabilidade de êxito, complexidade, urgência, recomendação de aceitar ou recusar, e um parecer escrito com base legal e próximos passos.

---

## Como funciona (pipeline de IA)

A análise de cada caso passa por dois modelos de linguagem em sequência:

```
Descrição do caso (texto livre)
        │
        ▼
  ┌─────────────┐
  │  JEV Model  │  ← decisões estruturadas
  │  (Typesafe) │
  └──────┬──────┘
         │  área, probabilidade (%), complexidade,
         │  urgência, recomendação, honorários viáveis
         ▼
  ┌──────────────┐
  │ Claude Haiku │  ← análise escrita
  │ (Anthropic)  │
  └──────┬───────┘
         │  parecer em markdown:
         │  resumo, pontos fortes/fracos,
         │  base legal, estimativa de valor, próximos passos
         ▼
   Resultado salvo no banco + exibido ao usuário
```

Ambos os modelos são acessados via **OpenRouter**, que funciona como gateway unificado para múltiplos provedores de IA.

---

## Conceitos de IA utilizados

### LLM (Large Language Model)
O projeto usa dois LLMs com papéis distintos e complementares:

- **Claude Haiku** (Anthropic via OpenRouter) — modelo de linguagem usado para geração de texto jurídico. Recebe o relato do caso + a classificação já feita pelo JEV e produz um parecer estruturado em markdown, como um advogado sênior escreveria.

- **JEV 1.14 — Judgment Engine for Verdicts** (Typesafe via OpenRouter) — modelo especializado em raciocínio estruturado, lançado em setembro de 2026. Diferente de um LLM tradicional que gera texto livre, o JEV responde perguntas tipadas: `choice` (escolhe entre opções predefinidas), `score` (valor numérico 0–4) e `noul` (probabilidade 0–1). Cada resposta vem acompanhada de um `confidence` score — o sistema usa esse score para sinalizar campos com baixa confiança ao advogado. É um paradigma diferente de geração de texto: mais próximo de um sistema de decisão do que de um chat.

### Orquestração multi-modelo
Os dois modelos trabalham em pipeline sequencial: o JEV classifica primeiro (rápido, estruturado), e o Claude usa essa classificação como contexto para escrever o parecer (mais rico, fundamentado). Isso evita que o LLM precise tanto "inventar" a classificação quanto escrever o texto — cada modelo faz o que faz melhor.

### Prompt Engineering
O prompt enviado ao Claude é montado dinamicamente incluindo os campos do JEV (área, probabilidade, complexidade, urgência, recomendação). Isso guia o modelo a produzir uma análise coerente com a classificação estruturada, em vez de repetir o trabalho do JEV.

> **Sem RAG:** o projeto não usa recuperação de documentos (embeddings, banco vetorial, busca semântica). A IA trabalha apenas com o contexto imediato do relato. Para versões futuras, embeddings de jurisprudência ou doutrinas poderiam enriquecer as análises.

> **Sem MCP:** não há Model Context Protocol — a comunicação com os modelos é via HTTP direto (fetch para a API do OpenRouter).

---

## Stack técnica

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js |
| Framework | Express 4 |
| Banco de dados | SQLite (better-sqlite3) |
| Autenticação | JWT (jsonwebtoken) + bcrypt |
| IA — classificação | JEV (Typesafe) via OpenRouter |
| IA — geração de texto | Claude Haiku (Anthropic) via OpenRouter |
| Frontend | HTML + CSS + JavaScript puro (sem framework) |
| Segurança HTTP | Helmet, CORS, Rate Limiting |

---

## Arquitetura

```
casescore/
├── server.js              # Ponto de entrada — Express, middlewares, rotas
├── db.js                  # Inicialização do SQLite, schema das tabelas
├── routes/
│   ├── auth.js            # Registro e login de escritórios (JWT)
│   ├── cases.js           # CRUD de casos + disparo da análise de IA
│   └── admin.js           # Painel superadmin (ativar/desativar escritórios)
├── services/
│   ├── jev.js             # Chamada ao JEV — retorna classificação estruturada
│   └── ai.js              # Chamada ao Claude — retorna parecer em markdown
└── public/
    ├── landing.html        # Página de apresentação
    ├── index.html          # Login / registro
    ├── bem-vindo.html      # Tela pós-cadastro (aguardando ativação)
    ├── dashboard.html      # Lista de casos do escritório
    ├── novo-caso.html      # Formulário de novo caso
    ├── caso.html           # Visualização do parecer completo
    └── superadmin.html     # Painel administrativo
```

---

## Banco de dados

O projeto usa **SQLite** via `better-sqlite3` — uma biblioteca síncrona (sem callbacks/promises) que faz queries bloqueantes. Para o volume de um SaaS de escritórios jurídicos, é uma escolha pragmática: zero configuração de servidor, backup trivial (copiar o arquivo `.db`), e performance adequada para dezenas de escritórios simultâneos.

**Duas tabelas:**

```sql
escritorios (id, nome, email, senha, ativo, criado_em)
casos       (id, escritorio_id, cliente, parte_contraria, descricao,
             area, probabilidade, complexidade, urgencia, recomendacao,
             honorarios_viaveis, analise_completa, status, criado_em)
```

Multi-tenancy simples: cada `caso` tem um `escritorio_id` e todas as queries filtram por ele. Escritórios só veem seus próprios dados.

---

## Autenticação e segurança

- **Registro com ativação manual:** novos escritórios entram com `ativo = 0` e só conseguem logar após o superadmin ativar a conta. Evita uso não autorizado.
- **JWT com expiração de 30 dias** para escritórios, 8 horas para admin.
- **bcrypt (salt rounds = 10):** senhas jamais armazenadas em texto puro.
- **Rate limiting:** 10 tentativas de login por 15 minutos (escritório) e 5 tentativas (admin).
- **Helmet:** define headers HTTP de segurança (CSP, HSTS, X-Frame-Options etc).
- **CORS restrito:** só aceita requisições das origens configuradas em `ALLOWED_ORIGINS`.

---

## API

### Autenticação
| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/auth/register` | Cadastrar escritório |
| POST | `/api/auth/login` | Login — retorna JWT |

### Casos *(requer Bearer token)*
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/cases` | Listar casos do escritório |
| GET | `/api/cases/:id` | Buscar caso específico |
| POST | `/api/cases/analisar` | Criar e analisar novo caso |
| DELETE | `/api/cases/:id` | Deletar caso |

### Admin *(Bearer token admin)*
| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/admin/login` | Login administrativo |
| GET | `/api/admin/stats` | Estatísticas + lista de escritórios |
| GET | `/api/admin/cases` | Todos os casos de todos os escritórios |
| GET | `/api/admin/activity` | Atividade recente |
| PATCH | `/api/admin/escritorio/:id/ativar` | Ativar escritório |
| PATCH | `/api/admin/escritorio/:id/desativar` | Desativar escritório |
| DELETE | `/api/admin/escritorio/:id` | Remover escritório |

---

## Rodando localmente

```bash
# 1. Instalar dependências
npm install

# 2. Configurar variáveis de ambiente
cp .env.example .env
# Edite .env com suas chaves

# 3. Iniciar
npm start
# → http://localhost:4200
```

### Variáveis de ambiente

```env
JWT_SECRET=         # Segredo para assinar os tokens dos escritórios
ADMIN_JWT_SECRET=   # Segredo separado para tokens de admin
ADMIN_PASSWORD=     # Senha de acesso ao superadmin
OPENROUTER_KEY=     # Chave da API do OpenRouter (openrouter.ai)
ALLOWED_ORIGINS=    # Origem(ns) permitida(s) no CORS, separadas por vírgula
PORT=4200           # Porta do servidor (padrão: 4200)
```

> Obtenha sua chave em [openrouter.ai/keys](https://openrouter.ai/keys). Os modelos usados são `typesafe/jev-1.14` e `anthropic/claude-haiku-4.5`.

---

## Limitações e avisos importantes

### Citações jurídicas geradas por IA
A seção **Referências Legais para Pesquisar** do parecer traz temas e institutos jurídicos gerais, não citações verificadas. O modelo é instruído explicitamente a não inventar números de processos, súmulas ou datas de decisões — mas toda referência deve ser conferida em fonte oficial (Planalto, STJ, STF, TRT) antes de qualquer uso profissional. Um aviso com esse texto aparece ao final de cada parecer gerado.

### Baixa confiança na classificação
O JEV retorna um score de confiança para cada campo (área, complexidade, urgência, recomendação). Quando qualquer campo fica abaixo do limiar de 0,5, o sistema exibe um aviso explícito no parecer indicando quais campos devem ser revisados manualmente.

### LGPD e dados dos clientes
Os relatos de casos enviados ao sistema trafegam pela API do OpenRouter (infraestrutura de terceiro) para processamento pelos modelos de IA. **Não envie dados pessoais identificáveis dos clientes** (nome completo, CPF, endereço) na descrição do caso — descreva os fatos jurídicos sem identificar as partes. Para uso em produção em escritórios regulados, avalie a necessidade de DPA (Data Processing Agreement) com a OpenRouter e oriente os usuários sobre essa limitação antes do cadastro.

---

## Deploy

O projeto é um servidor Node.js convencional. Funciona em qualquer VPS com Node 18+:

```bash
# Exemplo com PM2
npm install -g pm2
pm2 start server.js --name casescore
pm2 save
```

Configure um proxy reverso (nginx) na frente para HTTPS e compressão.

---

## Licença

MIT
