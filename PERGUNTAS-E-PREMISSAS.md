# Perguntas e Premissas — Desafio Técnico FieldPro

## Pergunta crítica

**P0.** O prazo de 24h que define uma vaga como "urgente" é contado a partir de qual fuso horário: o do local onde o trabalho será executado, o do operador notificado, ou UTC?

> **Premissa:** fuso do local onde o trabalho será executado.
> **Se diferente:** muda a classificação de urgência para vagas que cruzam fuso entre local e operador, afetando quais vagas entram no dispatch em ondas e quando — exige revalidar vagas já processadas sob a premissa errada.

## Perguntas ao time de Produto/Tech Lead

**P1.** Qual o tempo mínimo de exposição considerado razoável para um operador decidir sobre uma vaga antes dela escalar para o próximo grupo (onda)?

**P2.** O limite de notificações do anti-spam (3/dia) vale apenas para o fluxo de vagas urgentes, ou é compartilhado com toda a plataforma?

**P3.** Quando o local edita uma vaga com o dispatch em andamento, ele reinicia do zero, continua de onde parou, ou é cancelado?

**P4.** O raio de alcance de cada onda é um valor fixo de negócio, ou varia conforme a densidade de operadores da região?

**P5.** Além do raio geográfico, existe um tamanho-alvo de onda em número de operadores (ex: "onda 1 = os 10 mais próximos"), independente do raio?

**P6.** O que caracteriza uma vaga como "preenchida" para efeito de parar o dispatch: confirmação/aceite do operador é suficiente, ou existe etapa intermediária (operador aceita → local confirma)?

## Premissas assumidas

**1. Intervalo entre ondas:** fixo em 5 minutos, independente da antecedência da vaga. Limitação conhecida: desproporcional para vagas com poucas dezenas de minutos até o início — simplificação consciente da v1. Se o valor real for muito menor (ex: 30s), a fila de delay precisa de granularidade mais fina e a revalidação de estado por onda precisa ser mais barata.

**2. Escopo do anti-spam:** limite vale só para o fluxo de urgência. Mitigação: contador de notificações isolado como componente próprio desde o início, mesmo cobrindo só este fluxo — se o limite for global, a mudança fica restrita a escopo de dados, não de arquitetura.

**3. Edição de vaga com dispatch em andamento:** cancela e reinicia do zero se a edição for relevante. Campos relevantes: valor, endereço, data e horário de início. Não relevantes: descrição e demais campos informativos. Tensão reconhecida: reiniciar do zero pode renotificar operadores da onda 1 original, colidindo com o limite de anti-spam — tratado no requisito 3, sem solução definitiva nesta entrega.

**4. Raio de alcance:** fixo (ex: 15km), configurável futuramente, sem variação por densidade na v1. Risco conhecido: pool vazio em regiões de baixa densidade, justamente onde a urgência mais precisa de alcance. Fallback de expansão automática de raio avaliado e deixado fora de escopo por decisão de prazo — registrado como evolução futura. Se precisar variar por densidade desde já, afeta diretamente a query geoespacial do requisito de latência de busca.