# Reservas Juniper com dois XLS

O formato `juniper-consolidated-v1` recebe os XLS originais de OK e Cancelada dos quatro hotéis e um manifesto. Cada hotel precisa ter linhas elegíveis nos dois estados. O modo `juniper-hotel-v1` atende as consultas vazias com evidência e os períodos divididos. Os dois modos usam o mesmo publicador, a mesma proteção transacional do snapshot mais recente e a mesma releitura por hash.

O manifesto identifica período elegível, instante original com fuso, período consultado, estado de linha, nome, SHA-256, contagens bruta e elegível de cada XLS e totais do lote. O serviço normaliza os arquivos originais, confere os oito pares e valida em SQLite. A contagem distinta considera hotel e localizador. O PostgreSQL rejeita alterações concorrentes da versão de origem.

## Reprodução do pacote

Execute `python tools/juniper-prep/package-preparer.py` para reconstruir o preparador portátil que o Portal serve ao Dot. O arquivo contém o preparador e os dois normalizadores Python. As instruções de operação estão em USAR-NO-DOT.md.

Para montar o serviço, copie Dockerfile.service para Dockerfile.vercel em uma pasta nova. Em src/ inclua dot-channel-reports.cjs desta pasta e a cópia de public/juniper-import-guard.js com o nome juniper-publication-guard.cjs. A imagem usa o digest da base operacional validada e herda seus demais módulos. O Portal utiliza o mesmo código da guarda.

A suíte localizada cobre o formulário, cliente Dot, receptor dedicado e o caminho anterior por hotel (`node --test tools/juniper-prep/test/consolidated.test.cjs tools/juniper-prep/ensaio.test.cjs tools/test_juniper_portal_upload.cjs tools/test_juniper_receipt.cjs`). O ensaio em nuvem usa exclusivamente arquivos inventados em homologação, verificação do hash ponta a ponta e uma escrita de Notebook intercalada entre leitura e inserção.
