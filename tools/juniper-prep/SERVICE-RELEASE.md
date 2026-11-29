# Serviço Juniper — candidato de 29/11/2026

O Portal foi publicado pelo PR 96, commit 1214c2d. Este candidato altera somente o serviço de importação; ainda não foi publicado.

## Origem comprovada

- Projeto Vercel: sueds1/sueds-capturas-piloto, prj_HoHDzfu1O4O7dbnP5nRng5cu40A1.
- Produção consultada: dpl_69Nr83sp2Sm9Cr6M6NkRG2Ct132a.
- Imagem: vcr.vercel.com/sueds1/sueds-capturas-piloto/capture@sha256:110adbcd3cfe395121a9202c6c9c72a957817f898da7316e5c0559a7c758753d.
- A CLI existente tem acesso. O login Docker precisa selecionar explicitamente o projeto: `vercel vcr login docker --project sueds-capturas-piloto --scope sueds1`. Não copiar tokens para arquivos de código.
- O código real foi recuperado da imagem parada, sem executar o servidor. Os hashes dos módulos substituídos são verificados no Dockerfile.service.

## Correção adicional comprovada

O coletor legado valida períodos por estado, sem distinguir hotéis, e a chave SQLite é período/estado/linha. Enviar os quatro hotéis juntos provoca sobreposição e colisões. O novo caminho juniper-hotel-v1 valida cada hotel com o coletor real em SQLite temporário separado, confere suas contagens e só então publica a captura completa. Evidências oficiais vazias recebem os metadados exigidos pelo coletor. O caminho legado e CVC permanecem inalterados.

## Evidência

Ensaio local sem rede, filesystem somente leitura e Postgres em tmpfs, com os oito XLS originais, coletor recuperado da produção, suas dependências e normalizadores corrigidos:

    receiptId=2; sourceRows=3375; reservations=3296
    replaySameReceipt=true; concurrentNewerPreserved=true; finalSnapshotId=3

O recibo é exclusivamente de homologação. O ZIP original mantém SHA-256 d3d8e824a9400046c69a9156cd6ccddb21cf467916b191c429151b93ddcd88a5. Nenhum XLS foi enviado à produção.

## Preview HTTPS validado

- Deployment isolado: dpl_J1f4vCQJFTNXZJ9AWNN8RqDyKH5W, target Preview, estado Ready.
- URL: https://sueds-juniper-hml-20261129-c839fqo42-sueds1.vercel.app.
- Imagem de homologação testada: sha256:3d29542dc86091e053bafd3e8fbca1afff892f32c871da1310fa7c2bb8a5597a.
- POST sem chave do teste: 401. POST autenticado com oito originais: 200.
- Recibo: 2; batchSha256: 8d9b43768694951f230abdbebf7a4c53cbd115c0f14a86623ecbfa342d3c31c8.
- Card relido: Nuvem, quatro hotéis, 3375 linhas, 3296 reservas, 01/01–27/11/2026, captura em 28/11/2026 23:46:26 de Brasília.
- Reenvio com mesmo recibo; captura concorrente mais recente preservada; outros canais preservados; limpeza das cópias temporárias confirmada.

A entrada isolada executa o cliente Dot e os módulos reais do candidato contra Postgres temporário por socket Unix. As partes do upload usam armazenamento em memória na homologação. Ela não inicia o servidor operacional, não recebe variáveis de produção e não confirma uma execução dentro da sessão do Dot nem uma carga em produção. O processo de teste recebe somente variáveis fixas de homologação. O wrapper preview-server.cjs nunca deve substituir o servidor operacional.

O build remoto inicial não podia ler o registro do outro projeto. A imagem local já testada foi enviada ao registro privado do projeto de homologação e publicada por digest, sem alterar permissões. Chave, hash de acesso, manifesto auditado e XLS não entram no Git.

## Pacote mínimo

Contexto de build com somente oito arquivos:

- Dockerfile.vercel: cópia de Dockerfile.service.
- src/: dot-channel-reports.cjs, juniper-archive.cjs, juniper-conference.cjs, juniper-hotel-batch.cjs desta pasta.
- src/juniper-publication-guard.cjs: cópia de public/juniper-import-guard.js do Portal, nunca o shim local.
- normalizers/: normalize_juniper_local.py e normalize_juniper_xls.py.

O build local `juniper-service-candidate:20261129` passou, incluindo hashes da base, sintaxe e carregamento da integração existente. Nenhum arquivo de captura, credencial ou alteração de agenda faz parte do pacote.

Antes de publicar, consultar novamente o deployment de produção. Se a imagem mudou, comparar e reconstruir sobre a versão atual; não reverter mudanças de outras tarefas. Preservar configuração, autenticação e cron do deployment atual. Seguir o fluxo de preview e aprovação da versão revisada de AGENTS.md. Não iniciar o servidor operacional em ambiente de teste com credenciais de produção.
