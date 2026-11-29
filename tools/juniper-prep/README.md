# Preparação Juniper — 29/11/2026

**Atualização:** Portal publicado pelo PR 96. A imagem real do serviço foi recuperada com autenticação CLI no projeto correto; o bloqueio de acesso descrito abaixo foi resolvido. O ensaio dos oito XLS agora passou também com o coletor real, após corrigir a validação separada por hotel. O candidato do serviço ainda aguarda preview e aprovação. Evidências e pacote atual em [SERVICE-RELEASE.md](SERVICE-RELEASE.md); o diagnóstico abaixo registra a preparação anterior.

Branch local: codex/juniper-dot-guard-20261129, atualizada por fast-forward para origin/main ab0a228 antes do preview.
Preview autorizado pelo usuário. Sem alteração de agenda ou importação em produção.
O ZIP e os XLS privados não fazem parte desta pasta.

## Diagnóstico

Consulta somente leitura no Supabase de produção:
- Snapshot de conferência 1127: Juniper capturado em 24/11/2026 19:26:19.646 UTC, período 01/01–23/11/2026, available=true, origin ausente. Não há evidência de perda da captura.
- EXPLAIN ANALYZE da projeção JSON com ordenação mostrou avaliação de 290 snapshots antes do LIMIT. A consulta pontual por ID usou a chave primária; duas projeções levaram 20,543 ms. Esse resultado não equivale a uma medição HTTP do endpoint.
- A coluna conference_parent, o índice dashboard_conference_one_successor e o trigger conference_parent_before_insert existem. A função recusa pai diferente do último ID e created_at não crescente. Nenhuma migration foi aplicada.

O Portal agora seleciona primeiro o ID e depois projeta somente os metadados dessa versão. Falhas continuam indisponíveis, com códigos fixos de diagnóstico; não viram “aguardando”. A consulta de disponibilidade conserva o filtro por canal.

## Arquivos

- lib/channel-capture-cards.js: leitura em duas etapas e hash do lote nos cards.
- api/portal/captures.js: complete Juniper exige archiveSha256 igual ao ID enviado e devolve batchSha256.
- dot-client.cjs: cliente reutilizável para a sessão autenticada do Dot. Recebe manifesto de importação (juniper-hotel-v1), oito buffers originais, contagens esperadas já normalizadas e adaptadores readCard/send. Confere hashes, lê antes do envio e antes de complete, exige recibo do lote e relê o card. Não tem credenciais, destino padrão, repetição automática nem exclusão dos originais.
- src/: cópia direcionada do importador preparado anteriormente em tmp/juniper-deploy-inspecao. A mudança nova está na guarda: origem ausente em captura antiga não impede comparação segura pela data e não é rotulada como Notebook/Nuvem. Origem inválida, data inválida e captura igual/mais recente continuam bloqueadas.

Os adaptadores do Dot devem usar GET /api/portal/captures?view=channels e POST /api/portal/captures?view=reports na mesma sessão administrativa. readCard devolve apenas o card juniper/reservas; send devolve JSON somente após HTTP bem-sucedido. O manifesto original de auditoria deve continuar preservado separadamente; não é o manifesto de transporte.

## Validação local

Node 24:

    node --test tools/test_channel_capture_cards.cjs tools/test_juniper_receipt.cjs tools/test_portal_captures.cjs tools/juniper-prep/ensaio.test.cjs

O ensaio privado opcional exige TEST_LOCAL_PRIVATE_XLS apontando para a cópia restrita dos originais e JUNIPER_NORMALIZERS apontando para os normalizadores já homologados em tmp/juniper-deploy-inspecao/normalizers. PYTHON pode selecionar o executável Python. Não colocar esses dados no Git.

Cobertura: IDs fixos na leitura, falha segura do card, autenticação/origem do Portal, recibo vinculado ao lote, repetição idempotente, replay conflitante, captura mais recente, período menor, corrida após leitura, mudança antes de complete e mudança após recibo.
Originais: 3.375 linhas válidas, 3.296 reservas distintas por hotel/localizador, 33 localizadores com ambos os estados, nove linhas fora do corte preservadas nos arquivos.

Além dos testes unitários, postgres-hml.cjs passou com os oito XLS em um contêiner local sem rede, filesystem somente leitura e banco temporário em tmpfs. Usou Postgres 17, PostgREST, a guarda SQL, normalizador e reconciliador reais da homologação anterior. O cliente leu o card pelo mesmo módulo do Portal. Resultado: recibo 2, replay com o mesmo recibo, captura concorrente Notebook preservada no snapshot 3. Nenhum dado foi enviado a produção.

Limites: o resumo intermediário de collector.publish foi adaptado no ensaio; a imagem exata de produção ainda não foi comparada. O download do digest e8204ceb7ae6e0175e8ff532c7ee7ae1cb8a0733f7cc76132167fe3be84eef31 retornou HTTP 403. Portanto o teste local não atesta a instalação no serviço remoto.

O formulário real do Portal agora usa public/juniper-import-guard.js antes do envio, antes de complete e na releitura. O mesmo módulo é usado pelo cliente Node e pelo importador (via shim local). prepare-dot.py transforma um ZIP auditado em arquivos de transporte sem alterar os originais. Instruções operacionais em USAR-NO-DOT.md.

## Antes de solicitar preview e produção

1. Instalar a integração já preparada do formulário e os módulos no checkout que gera a imagem do serviço, seguindo USAR-NO-DOT.md. Esta pasta não é uma aplicação Vercel completa.
2. Comparar o código do serviço com a imagem real. O deployment observado usa uma imagem base por digest; o wrapper visível não prova a versão interna do importador.
3. Homologar o conjunto Portal + serviço + coletor + reconciliador + CAS Postgres isolados. Exercitar o mesmo lote duas vezes e uma captura concorrente mais recente; conferir recibo e card. Não usar os XLS privados em produção.
4. Manter os originais e a agenda das 9h30. Para produção, conferir novamente o card atual e obter uma captura autorizada; não usar o lote de 28/11 se ele tiver sido superado.
5. Pedir preview conforme AGENTS.md; somente depois da revisão e aprovação explícita publicar a versão revisada.

Nenhum sucesso local ou recibo anterior de homologação deve ser apresentado como importação no Portal de produção.
