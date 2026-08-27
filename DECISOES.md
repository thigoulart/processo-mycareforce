# Decisões técnicas — Desafio FieldPro

## Modelo de dados

Quatro tabelas: `vagas`, `dispatches`, `dispatch_ondas`, `notificacoes`.

`vagas` é a fonte de verdade de estado: `id`, `status` (aberta/confirmada/cancelada/expirada), `operador_id` (quem venceu a confirmação), `local_id`, `lat`, `lng`, `data_inicio`, `duracao`, `valor`, `especialidade`, `prazo_urgencia`. Esse campo é gravado na publicação, não recalculado a cada consulta, senão dispatch, busca e anti-spam podiam chegar a conclusões diferentes sobre a urgência.

`dispatches`: `id`, `vaga_id`, `onda_atual` (número da última onda, atualizado junto com a nova onda), `status` (rodando/parado), `motivo_parada` (preenchida/substituida_por_edicao/expirada). Sem esse motivo, "parado" não diz o que aconteceu de fato: não dá pra saber quantas urgentes expiraram sem tentativa, nem cruzar com a discussão de anti-spam.

`dispatch_ondas`: `id`, `dispatch_id`, `numero`, `criterio` (favoritos/histórico/raio, também a ordem usada pra consumir o limite de anti-spam), `agendada_para`, `disparada_em`.

`notificacoes`: `id`, `onda_id`, `operador_id`, `status`, `tentativas`.

Anti-spam ficou num componente separado (`notificacoes_por_operador_dia`), de propósito: se a resposta de Produto for que o limite vale pra plataforma inteira, a mudança fica restrita a escopo de dado.

Não criei tabela de confirmação separada. O estado de exclusividade mora em `vagas.status` + `operador_id`, permitindo o UPDATE condicional sem lock explícito. A desvantagem é perder o rastro das tentativas perdedoras, coberto por um registro leve, best-effort, fora do caminho crítico do UPDATE (não uma segunda tabela com garantia forte, isso reintroduziria a complexidade que essa solução evita). Serve só pra produto e suporte, não participa da decisão de concorrência.

## Garantia de exclusividade (requisito 2)

```sql
UPDATE vagas SET status='confirmada', operador_id=$1
WHERE id=$2 AND status='aberta';
```

Se `rowcount=1`, a mesma transação marca `dispatches.status='parado'` e `motivo_parada='preenchida'`. Se `rowcount=0`, a resposta é 409, com exceção: se o `operador_id` da requisição já é o gravado na vaga, é retry do próprio vencedor (comum em campo, com conexão instável), e a resposta vira sucesso. Sem autenticação no escopo, essa checagem confia no `operador_id` do corpo; produção fecharia isso com autenticação de verdade.

Assumo isolation level READ COMMITTED, padrão do Postgres: é isso que garante a segunda transação bloquear na linha, esperar a primeira terminar, e só então reavaliar o WHERE.

Descartei duas alternativas: lock explícito via SELECT FOR UPDATE (mesma garantia, mas deixa o lock aberto por mais tempo entre os passos) e lock distribuído no Redis (criaria um segundo sistema de verdade sem ganhar nada em troca).

## Agendamento e interrupção de ondas (requisitos 1 e 5)

A onda 1 dispara na publicação. As seguintes são jobs agendados com atraso, carregando `dispatch_id`, não `vaga_id`, porque pode existir mais de uma geração de dispatch pra mesma vaga (edição relevante cancela o atual e cria outro do zero).

Antes de disparar, o worker confere numa consulta: se o dispatch ainda está rodando, se a vaga ainda está aberta, e se a onda ainda não foi disparada. Falhando qualquer uma, a onda não sai, sem mecanismo ativo de cancelamento.

Essa checagem resolve edição e cancelamento de graça: editar ou cancelar muda o status da vaga ou do dispatch, e um job de geração antiga acaba falhando mesmo com a vaga ainda aberta. Conferir se a onda já disparou cobre reentrega de fila (comum em filas "pelo menos uma vez"), evitando duplicar a onda inteira.

Campos que considero edição relevante (cancelam e reiniciam o dispatch): valor, endereço, data e horário de início. Descrição e outros campos informativos não entram. Isso cria uma tensão que reconheço mas não resolvi: reiniciar do zero pode renotificar quem já recebeu a onda 1, esbarrando no limite de anti-spam (ver P2 do PERGUNTAS-E-PREMISSAS.md).

A elegibilidade de cada onda é consultada direto no Postgres, não no Redis GEO da busca, já que o volume por onda é pequeno e a vaga já é a fonte de verdade ali. Isso cria dois caminhos diferentes de cálculo geográfico, e a divergência entre eles é um risco registrado, não resolvido.

## Provider externo (requisito 6)

Rate limiter em token bucket segurando a saída em 600 req/s. Retry com backoff exponencial pra 429 e 5xx, com teto de tentativas e revalidação do dispatch/vaga antes de reenviar, senão um retry atrasado pode notificar sobre vaga já preenchida ou expirada. Idempotency key por notificação. Webhook atualiza status de forma assíncrona e é deduplicado na recepção, já que providers reentregam. Se a confirmação nunca chegar, a notificação trava em "enviada", coberto por consulta ativa após timeout.

## Latência de busca (requisito 4)

Uso Redis GEO como read model, sincronizado logo depois do commit no Postgres, não na mesma transação (exigiria outbox pattern, fora de escopo dado o tempo).

A janela de inconsistência não é simétrica. Se a remoção do Redis falhar (vaga confirmada continua aparecendo), o requisito 2 já cobre com o 409, é só incômodo temporário. Se a inserção falhar (vaga nova não entra no índice), é mais sério: ataca direto o problema que o desafio tenta resolver, uma urgente pode nunca aparecer a tempo.

A mitigação é um job de reconciliação, sem outbox completo. Um ciclo rápido, de segundos, lê de réplica e olha só pras urgentes ainda abertas, cobrindo a vida inteira delas nesse estado, não só os minutos após a publicação. Um ciclo lento, de minutos, cobre o resto. A correção só é aplicada depois de conferir no banco principal, restrita aos candidatos do ciclo rápido, senão corre o risco de reinserir no Redis uma vaga já confirmada por atraso de réplica.

Mediria: profundidade da fila de retry no pico (se crescer, come o tempo que a urgência tem), atraso da réplica na segunda de manhã (aumenta chance da reconciliação errar), e correções aplicadas por dia (hoje não sei a taxa real de falha de sincronização).

## Decisões de escopo por requisito

| Requisito | Status | Observação |
|---|---|---|
| 2 — Exclusividade | Resolvido | Código funcional, com o tratamento de retry do vencedor incluído |
| 1 — Ondas progressivas | Resolvido com ressalva | Intervalo entre ondas é fixo, não escala com o tempo restante até o início do trabalho |
| 5 — Edição/cancelamento | Resolvido com ressalva | A tensão com o requisito 3 está documentada, mas não eliminada |
| 4 — Latência de busca | Resolvido com ressalva | Consistência eventual mitigada, não eliminada, ver a assimetria acima |
| 6 — Provider externo | Resolvido com ressalva | Sem outbox, depende da revalidação pra não amplificar spam |
| 3 — Anti-spam | Provisório | Depende de resposta de Produto, ver P2 do PERGUNTAS-E-PREMISSAS.md |
| Fuso horário (urgência) | Provisório | Premissa assumida, ver P0 do PERGUNTAS-E-PREMISSAS.md |

## Fora de escopo

Outbox pattern completo, mitigado com a reconciliação assimétrica, não eliminado. Autenticação real, já que o `operador_id` no corpo é simplificação de teste e abre brecha de confiança no client. Particionamento do Redis, volume estimado não justifica, risco real é disponibilidade de nó único sem réplica. Guardar o pool completo de operadores avaliados por onda, útil pra calibrar parâmetros no futuro, não essencial agora.

## Diagrama

A construção do diagrama seguiu a lógica de publicação, disparo e revalidação das ondas, confirmação exclusiva do operador e reconciliação assíncrona entre Postgres e Redis, conforme representado abaixo:

![Fluxo de dispatch em ondas da FieldPro](fieldpro_dispatch_flow.svg)
