# Exclusividade na confirmação de vaga — FieldPro

Implementação isolada do requisito 2 (exclusividade na confirmação de vaga sob
concorrência), descrito em `../DECISOES.md`. Node.js + TypeScript, Express e
`pg` puro (sem ORM/query builder) — o `UPDATE` condicional que garante a
exclusividade está diretamente no código, em [src/app.ts](src/app.ts).

## Pré-requisitos

- Node.js 18 ou superior (usa `fetch` nativo)
- Docker Desktop (ou outro daemon Docker compatível com `docker compose`)

## Passo a passo (PowerShell, do clone até o teste passar)

Execute os comandos abaixo, nesta ordem:

```powershell
git clone <url-do-repositorio>

cd processo-mycareforce\codigo

npm install

npm run db:up

npm run migrate

npm test
```

Detalhes de cada passo:

1. `git clone` — clona o repositório; o nome da pasta criada é
   `processo-mycareforce` (ajuste se você clonou com outro nome).
2. `cd processo-mycareforce\codigo` — entra na pasta deste projeto dentro do
   repositório.
3. `npm install` — instala Express, `pg`, TypeScript, `ts-node` e os tipos
   necessários.
4. `npm run db:up` — sobe um Postgres 16 via Docker (`docker compose up -d`),
   escutando em `localhost:5434` (porta 5434 no host para não conflitar com
   instalações nativas de Postgres que já estejam usando as portas padrão
   5432/5433 nesta máquina), com usuário/senha/banco `postgres`/`postgres`/`fieldpro`.
   O Postgres leva alguns segundos para aceitar conexões depois do container
   subir; se o passo seguinte falhar com erro de conexão recusada, aguarde
   alguns segundos e rode `npm run migrate` novamente.
   Se a porta 5434 também já estiver em uso na sua máquina, mude o
   mapeamento em [docker-compose.yml](docker-compose.yml) e a
   `connectionString` padrão em [src/db.ts](src/db.ts) (ou defina a variável
   de ambiente `DATABASE_URL`) para uma porta livre.
5. `npm run migrate` — aplica a migration em [migrations/001_create_vagas.sql](migrations/001_create_vagas.sql),
   criando a tabela `vagas`.
6. `npm test` — roda [tests/concorrencia.test.ts](tests/concorrencia.test.ts):
   - sobe o servidor real (`src/server.ts`) como processo filho, escutando na
     porta 3001;
   - insere uma vaga com `status = 'aberta'` diretamente no Postgres;
   - dispara 100 requisições HTTP reais em paralelo para
     `POST /vagas/:id/aceitar`, uma para cada `operador_id` (`operador-1` a
     `operador-100`);
   - confere que exatamente 1 respondeu com sucesso (200) e as outras 99 com
     409;
   - confere no banco que a vaga ficou `confirmada` com o `operador_id` do
     único vencedor.

Saída esperada ao final: `OK: 1 sucesso (operador-N) e 99 conflitos, banco
consistente.` e o processo encerra com código 0.

## Endpoint

`POST /vagas/:id/aceitar`

Corpo: `{ "operador_id": "<string>" }` (sem autenticação — fora de escopo
nesta etapa).

- `200`: a vaga foi confirmada por esse `operador_id` (seja porque venceu a
  concorrência agora, seja porque é um retry do próprio vencedor).
- `409`: a vaga já está confirmada por outro operador, ou não existe/não está
  `aberta`.

## Documentação da API (Swagger)

O contrato do endpoint está descrito em [openapi.json](openapi.json) (OpenAPI
3.0) e é servido como uma UI interativa pelo próprio servidor, em `/docs`.

Com o Postgres já de pé (`npm run db:up` + `npm run migrate`, ver passo a
passo acima), suba o servidor:

```powershell
npm start
```

E abra no navegador:

```
http://localhost:3000/docs
```

## Como chamar o endpoint

Como não existe endpoint de criação de vaga (fora de escopo nesta etapa), é
preciso inserir uma vaga `aberta` direto no Postgres antes de chamar
`/aceitar`. Com o container do banco rodando (nome padrão `codigo-postgres-1`):

```powershell
docker exec -it codigo-postgres-1 psql -U postgres -d fieldpro -c "INSERT INTO vagas (id, status) VALUES (gen_random_uuid(), 'aberta') RETURNING id;"
```

Copie o `id` retornado. Com o servidor rodando (`npm start`), chame o
endpoint por uma das opções abaixo.

**Opção 1 — pela UI do Swagger** (mais simples): abra
`http://localhost:3000/docs`, expanda `POST /vagas/{id}/aceitar`, clique em
"Try it out", preencha `id` e o corpo `{ "operador_id": "operador-1" }`, e
clique em "Execute".

**Opção 2 — PowerShell:**

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/vagas/<id-da-vaga>/aceitar" `
  -ContentType "application/json" `
  -Body '{"operador_id": "operador-1"}'
```

**Opção 3 — curl:**

```bash
curl -X POST "http://localhost:3000/vagas/<id-da-vaga>/aceitar" \
  -H "Content-Type: application/json" \
  -d '{"operador_id": "operador-1"}'
```

Chamando de novo com o mesmo `id` e um `operador_id` diferente deve retornar
`409`; chamando de novo com o mesmo `operador_id` do primeiro sucesso deve
retornar `200` novamente (retry do vencedor).

## Encerrando

```powershell
npm run db:down
```

Remove o container do Postgres. Os dados ficam em um volume Docker nomeado;
para apagá-los também, rode `docker compose down -v`.
