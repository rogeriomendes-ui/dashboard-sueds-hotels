# Reservas Azul/Juniper · candidata de 06/12/2026

## Componentes para aprovação

Portal baseado em `37d8a1084a8837a2735dd2328e17285573a43a96`. O formulário e a guarda de importação aceitam a divisão de janelas e exigem cobertura dos quatro hotéis nos dois estados. O fluxo usa o receptor dedicado e confere o recibo, o hash e a releitura do card.

Serviço baseado na imagem do deployment `dpl_AzbZpmBnUxqFSBR63dMHAUX4NvZE`, fixada por digest no Dockerfile. O teste na imagem revelou a ausência de `python3`, usado pelo normalizador. A candidata inclui esse runtime e mantém o publicador transacional da base. A homologação de referência usava armazenamento próprio. Na produção a proteção concorrente usa o identificador do snapshot pai no Postgres.

## Contexto de build do serviço

Em um diretório vazio, copie `Dockerfile.service` como `Dockerfile.vercel`, os arquivos desta pasta `src/dot-channel-reports.cjs` e `src/juniper-hotel-batch.cjs` nos mesmos caminhos e `public/juniper-import-guard.js` da raiz do Portal como `src/juniper-publication-guard.cjs`. Monte com `docker build -f Dockerfile.vercel -t juniper-reservas-rc:20261206 .`. O serviço herda a entrada operacional da imagem de base.

## Evidências

- Homologação real informada pelo operador: recibo 2, hash conferido e 3.446 reservas na releitura. Essa carga não foi repetida.
- Ensaio local com nove XLS gerados por `fixture-nine.py` e um manifesto de transporte: Cabrália/OK dividido em duas janelas, quatro hotéis, dez linhas brutas, nove elegíveis e cinco reservas distintas. O formulário enviou o lote pelo protocolo em etapas e o coletor da imagem processou os arquivos.
- Banco Postgres descartável, sem rede: recibo 2, hash `095131148002d341e623ca0f5be7ae265f961dc686e782b8666da0b71c18a263` igual no recibo e na releitura. O reenvio manteve o mesmo recibo. A gravação do Notebook entre leitura e inserção foi preservada. Card Nuvem de 01/01 a 05/12/2026, capturado às 03h05 de Brasília (massa fictícia).
- Suíte local do formulário, cliente e receptor: 20 testes aprovados. O teste opcional que exige os originais históricos foi omitido.

Após aprovação, reconfira o digest do serviço ativo. Se a base avançar, reconcilie e teste a candidata sobre a nova imagem antes da publicação. A ordem prevista é serviço e depois formulário. A conferência do card oficial e o envio único pela nuvem cabem ao operador.
