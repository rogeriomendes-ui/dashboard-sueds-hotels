# Card de capturas: correção do timeout

Diagnóstico em 29/11/2026, projeto SUEDS: a projeção de 36 campos JSON do
snapshot 1130 gerou erro 57014 (statement timeout). EXPLAIN ANALYZE da leitura
antiga levou 5814.733 ms, com 3595 buffers compartilhados. A extração única por
jsonb_to_recordset levou aproximadamente 11 ms, com 130 buffers. São medições
pontuais em produção, somente leitura; não constituem garantia de latência.

## Publicação

1. Validar a migration e os testes em ambiente isolado.
2. Aplicar `20261129123016_channel_capture_metadata.sql` antes de ativar o novo
   leitor. Ela adiciona uma função somente leitura, SECURITY INVOKER, com acesso
   apenas para service_role. Não muda tabelas, reservas, RLS ou usuários.
3. Gerar o preview autorizado e conferir os quatro cards com sessão autenticada.
   Não importar o ZIP privado de 28/11 em produção.
4. Após aprovação do preview, publicar o leitor. Conferir recibo e card de uma
   captura nova autorizada via Dot antes de liberar a limpeza de arquivos.

O leitor fixa ID e origem antes da consulta. Não busca silenciosamente outro
snapshot nem transforma falha em captura ausente. O RPC retorna somente os nove
campos já usados pelo card, sem records/cancelledRecords ou payload completo.

## Validação local

- `node --test tools/test_channel_capture_cards.cjs tools/test_juniper_receipt.cjs tools/test_juniper_portal_upload.cjs`
- `node --test tools/juniper-prep/ensaio.test.cjs`
- `psql -v ON_ERROR_STOP=1 -f tools/test_channel_capture_metadata.sql` em banco
  PostgreSQL **vazio e descartável**. O teste cria fixtures e roles locais.

Em caso de rollback do Portal, a função aditiva pode permanecer sem uso. Não
remover a função enquanto qualquer deployment ainda usar o novo leitor.
