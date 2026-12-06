# Uso pelo Dot

## Preview privado com ETag forte

Use https://sueds-juniper-hml-20261129-9zjemanax-sueds1.vercel.app para os testes fictícios. O deployment `dpl_2DWYH7ZygCmVEKLRLYAcQT4k9HfN` lê o snapshot sem compressão e verifica o ETag forte antes da escrita condicional.

O ensaio de nove XLS e manifesto substituiu o recibo 2 pelo 3. O formulário confirmou o reenvio idêntico com recibo 3 e SHA-256 `5564792646b59ac380d2da0768a06c287a4349f5a42e4c88611ea249b895a2f4`. O card Nuvem mostrou quatro hotéis, 01/01 a 05/12/2026, nove linhas e cinco reservas, com horário de captura de 06/12/2026 às 03:10 de Brasília.

## Diagnóstico da conferência de 06/12/2026

Preview privado de diagnóstico: https://sueds-juniper-hml-20261129-59l1akni0-sueds1.vercel.app . A autenticação continua sendo a da equipe Vercel. O armazenamento de teste usa um prefixo próprio.

O evento do preview anterior às 12h38min35s de Brasília registrou somente `HML_REQUEST_FAILED Error`. Os metadados do lote arquivado cobriram os oito pares com nove arquivos e a lista de partes estava completa. Os hashes declarados no índice e no manifesto coincidiram. A conferência de metadados não abre os XLS. Plaza/OK já declarava 1.346 linhas originais e 1.345 elegíveis. Esses fatos não justificam regenerar o manifesto.

Para reproduzir a massa fictícia, execute `python tools/juniper-prep/preview/fixture.py caminho-novo.zip`, prepare o ZIP com `prepare-dot.py` e use os nove XLS preparados e o manifesto no formulário de uma homologação com card anterior ao horário da massa. A conferência positiva tem dez linhas brutas, nove elegíveis e cinco reservas distintas por hotel/localizador. O card exibe 06/12/2026, 03:05:00, horário de Brasília. O reenvio dos mesmos bytes deve devolver o mesmo ID e SHA-256. O recibo 2 deste ensaio só tem significado junto ao ambiente e ao hash do lote.

No teste negativo, somente na cópia fictícia do manifesto, declarar uma linha bruta a menos em Plaza/OK gera HTTP 422 com a etapa `XLS_NORMALIZATION` e o código `XLS_RAW_COUNT`. Os diagnósticos de XLS usam a posição da entrada no manifesto (começando em 1); os de integridade usam a posição no índice de transporte. O teste negativo não identifica a causa do incidente anterior.

## Preview isolado de 06/12/2026

Abra https://sueds-juniper-hml-20261129-d56zgiupp-sueds1.vercel.app com uma conta autorizada na equipe Vercel do projeto. Selecione os XLS preparados e o manifesto de transporte. Guarde o recibo, confira o card e repita a seleção dos mesmos arquivos para conferir a idempotência. O horário do card corresponde ao horário da captura no manifesto.

O projeto de homologação usa um armazenamento Blob privado próprio, vinculado apenas ao ambiente Preview. As partes do lote e o último snapshot persistem entre requisições. O importador usa o coletor Juniper, a composição da conferência e um KPI de teste. O acesso ao formulário exige a proteção de deployment da Vercel. O recibo do preview vale exclusivamente para homologação.

Para reproduzir o pacote de build, use `node tools/juniper-prep/preview/prepare-context.cjs PASTA_NOVA`. Os arquivos de reserva ficam fora do contexto de build.

## Histórico do fluxo operacional de novembro


**Estado:** Portal publicado pelo PR 96. O serviço de importação foi corrigido e testado com seu coletor real, mas ainda aguarda preview e aprovação da versão atual. Não iniciar envio operacional até a publicação do serviço. Consulte SERVICE-RELEASE.md.

Depois da instalação da versão revisada:

1. Abra o Portal autenticado como administrador e acesse Capturas na Nuvem. Confira Juniper / Reservas. Se o status estiver indisponível, interrompa o envio; não considere isso uma captura inexistente.
2. Prepare o ZIP auditado em um diretório novo:

       python prepare-dot.py --zip CAMINHO_DO_ZIP --sha256 SHA256_CONFERIDO --output PASTA_NOVA

   O comando verifica os hashes e tamanhos de todos os XLS, combinações de hotel/estado, período e contagens. Para cada combinação de hotel e estado, exige janelas consecutivas cobrindo todo o período. Produz cópias com nomes próprios para o importador e um manifesto de transporte. Não envia nada, não altera o ZIP e não sobrescreve diretórios existentes.
3. No formulário Juniper do Portal, selecione todos os XLS preparados e o manifesto e envie. O formulário verifica o card antes de transmitir e novamente antes de concluir; o servidor mantém a proteção transacional contra concorrência.
4. Só declare sucesso se aparecer “Carga conferida · ID …” e o card Juniper mostrar Nuvem, data, período, quatro hotéis e contagens correspondentes ao lote. O formulário também verifica o hash do lote retornado pelo servidor e o hash do card.
5. Se houver falha de rede, recibo divergente ou captura mais recente, preserve os arquivos e confira o estado atual. Não altere a data do manifesto nem produza um novo ID para forçar reenvio. A repetição do mesmo lote retorna o mesmo recibo enquanto ele ainda for a captura atual.

O ZIP juniper-captura-2026-11-28-originais.zip permanece autorizado **somente para homologação isolada**. Ele não deve ser enviado ao Portal de produção. Para uso operacional, obter uma captura atual autorizada para produção e verificar novamente o card.

Não alterar a agenda das 9h30 ou excluir os originais como parte da instalação.

## Instalação pendente

- Portal: publicado pelo PR 96, commit 1214c2d.
- Serviço: integrar src/dot-channel-reports.cjs, juniper-hotel-batch.cjs, juniper-conference.cjs e juniper-archive.cjs no diretório efetivamente usado. Copiar **public/juniper-import-guard.js** para **juniper-publication-guard.cjs** nesse diretório; o shim de tools é somente para testes locais.
- Manter os normalizadores inglês/espanhol já homologados e as dependências reais do coletor/reconciliador.
- Validar contra a imagem exata do serviço, sem remover autenticação, proteção de deployment ou restrição de ambiente.
- Solicitar preview, revisar a versão e obter aprovação explícita para produção, conforme AGENTS.md.
