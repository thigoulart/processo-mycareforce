## Ferramentas usadas e em que etapa entrou cada uma

Usei duas ferramentas ao longo do desafio, em etapas diferentes.

A primeira foi o Claude (chat, claude.ai). Usei do início ao fim de toda a etapa de raciocínio e desenho da solução, antes de qualquer linha de código.

A segunda foi o Claude Code. Usei na etapa de implementação, a partir do prompt que fechei com o Claude no final da conversa anterior.

## Registro completo

O registro completo da conversa com o Claude está neste link: https://claude.ai/share/94c82eb7-5010-4967-aa16-cb9c23edb951

Não estou anexando o export bruto (ou log completo) da sessão do Claude Code, porque esse log expõe informações do meu ambiente local, como o caminho completo de pastas na minha máquina, nome de usuário do sistema e outros detalhes que não fazem sentido ficar públicos num repositório de avaliação. O prompt principal que dei ao Claude Code, com toda a lógica e as decisões que embasam ele, já está registrado por completo na conversa com o Claude linkada acima, então não estou duplicando esse conteúdo aqui. O que faço abaixo é listar, de forma genérica e na ordem em que usei, os prompts que passei para o Claude Code depois desse prompt principal, sem colar o log literal da sessão:

1. Prompt principal, pedindo a implementação da estrutura do projeto (docker-compose, migration da tabela vagas, endpoint de aceitar a vaga e o teste de concorrência), com o DECISOES.md anexado como contexto. Esse prompt está documentado por extenso na conversa com o Claude linkada acima.
2. Prompt pedindo para ajustar o README considerando que o projeto seria clonado como repositório por outra pessoa, corrigindo o caminho de acesso à pasta (em vez de um caminho fixo da minha máquina, um caminho relativo a partir da raiz do repositório clonado) e removendo a seção que explicava como rodar o servidor manualmente.
3. Prompt pedindo para documentar o endpoint com Swagger e incluir no README como executar e testar essa chamada.

## O que a IA propôs e eu rejeitei

Expansão automática de raio. Na revisão do requisito de latência de busca, o Claude sugeriu implementar desde já um mecanismo automático de expansão de raio para quando o número de operadores elegíveis dentro do raio fixo ficasse abaixo de um piso mínimo. Rejeitei porque isso é construção de solução, não definição de premissa, e não valia comprometer o design atual com lógica extra que não tinha sido pedida nos requisitos originais. Registrei a ideia como sugestão de evolução futura na seção de fora de escopo do DECISOES.md.

Persistir o pool completo de operadores avaliados por onda. O Claude sugeriu guardar não só quem foi notificado em cada onda, mas todo o conjunto de operadores elegíveis avaliados, para dar rastreabilidade e dado de calibração futura. Classifiquei como melhoria futura, não essencial para esta entrega, e deixei registrado no fora de escopo em vez de incluir no modelo principal.

Por fim, minhas validações e dúvidas e outras rejeições estão apresentadas no chat linkado acima.

## O que deixei passar sem revisar a fundo

Isso se refere só à etapa do Claude Code, já que na conversa com o Claude eu revisei e questionei praticamente toda decisão antes de aceitar.

Não questionei a escolha da biblioteca swagger-ui-express para servir a documentação da API, nem avaliei alternativas (por exemplo gerar a spec de outra forma ou usar outra biblioteca de UI). Aceitei porque é uma dependência de documentação, sem impacto na lógica de negócio ou na exclusividade que é o núcleo do que estou entregando.

Também não revisei a fundo o layout de alguns arquivos que o Claude Code gerou sozinho, como o docker-compose.yml (escolha da imagem postgres:16-alpine, nome e forma do volume nomeado, política de restart) e o script de migration (a forma como ele lê e aplica os arquivos .sql da pasta migrations, sem uma tabela de controle de quais migrations já rodaram). Aceitei essas estruturas porque são convenções comuns e o risco de erro nelas é baixo dado o escopo mínimo do projeto, mas não fiz uma comparação com outras formas possíveis de organizar isso.