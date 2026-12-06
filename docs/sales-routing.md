# Destino das vendas desde setembro de 2026

## Afiliados DeskHotel — autorizado em 29/10/2026

Na linha Afiliado de “Por canal” do painel de Vendas, incluir também ingressos confirmados de afiliados desde setembro de 2026, respeitando mês, dia, hotel e canal selecionados. Contar cada reserva uma vez. Manter os ingressos no relatório próprio e fora do ranking/comissões dos vendedores; essa inclusão na linha não altera os totais de hospedagem.

O marcador explícito `Afiliado: nome` na coluna ORIGEM identifica a modalidade `AFILIADO`, não um vendedor humano. Desde setembro, gravar na aba `teste lancamento_vendas`, Canal `AFILIADO`, Vendedor vazio e Fonte `DESKHOTEL`. Incluir no painel de Vendas e em seus totais/filtro por canal, excluindo do ranking de vendedores e de Outros Canais, como o Robo. Não atribuir ao afiliado metas, comissões ou atendimentos de vendedor. Não inferir a modalidade pelo hóspede.

Preservar o marcador visível na evidência da captura. Se o XLSX omitir esse marcador, aceitar somente quando sua origem-base corresponder à origem-base visível; se ambos mostrarem afiliado, exigir o mesmo nome. Divergências reais continuam bloqueantes. `Depto_Reservas - Loja online` com afiliado mantém Hotel `SUEDS EXPERIENCIAS`. Pagamento e recebimento seguem os valores operacionais capturados; não aplicar as regras de pagamento do Robo. Exemplo confirmado: `CR29070365391`, `Depto_Reservas - Loja online / Afiliado: Rogerio Mendes`.

Manter deduplicação nas duas abas, validação obrigatória e histórico até agosto. Registros existentes não são movidos nem reclassificados automaticamente por esta mudança.

No relatório de ingressos, exibir o nome em coluna `Afiliado`, separado do Vendedor. Preservar nas Observacoes (T) o marcador `Afiliado: nome` observado no DeskHotel, em linha própria, sem apagar outras observações. `normalizeDeskhotel` acrescenta esse marcador às novas capturas. Não inferir nomes pelo hóspede. Para completar o nome em uma venda existente, usar `affiliate-name-update`, leitura atual das duas abas, origem e evidência verificadas, e request limitado a T; validar antes de gravar. Sem nome preservado, o relatório indica `Não informado`.

## Exclusões persistentes — 16/10/2026

Nas duas planilhas, Z contém a ação `Excluir lançamento`, AC guarda o ID permanente protegido no espelho e AD mostra `Ativo`, `Exclusão pendente` ou `Excluído`. Não apagar linhas fisicamente. AA e AB continuam reservadas às funções existentes de ordenação.

A rotina arquiva primeiro a intenção e os dados completos das duas cópias em `Exclusoes_Lancamentos` na principal. Somente após confirmar esse arquivo limpa A:Z das linhas identificadas pelo ID; preserva AA/AB e as demais linhas. Uma falha parcial é retomada na execução seguinte. A exclusão não altera o status comercial para Cancelada. O histórico permanece protegido e permite recuperação administrativa; não apagar seus registros para liberar uma venda sem conferir as cópias e a origem.

Toda captura/importação deve consultar o histórico antes de inserir: Código Reserva + Hotel excluído não pode ser recriado. `tools/validate_sales_write.cjs` faz a leitura atual automaticamente e falha se ela estiver indisponível. `lib/sales-exclusions-client.cjs` e `guardRecord`/`isExcluded` são usados pelos importadores. Atualizações de registros ativos distintos com a mesma chave não são exclusões; uma duplicata selecionada é removida pelo ID, preservando os outros IDs existentes.

A identidade acompanha a venda ao ordenar as linhas. Nunca sobrescrever A:T de um mês inteiro mantendo IDs antigos: `sync_lancamentos_month_google.js` bloqueia esse modo quando existem IDs. Usar o importador incremental. Durante exclusões, o plano `seller-exclusion-control` contém leituras atuais das três abas relevantes, arquivo, requests reais e snapshots recuperáveis; validar pelo CLI antes de executar manualmente.

Para ativar em outro ambiente, executar `tools/setup_sales_exclusions.cjs` (simulação), depois `--apply`, antes da primeira sincronização com a nova versão. O setup exige colunas livres ou os cabeçalhos esperados. Não publicar a versão antiga sobre esta: ela não consulta as exclusões.

Planilha: `1Tcy3kerwSt8yrYTmQorAsHM4mUBQUKFGKcl1BLi4LW0`.
Data de corte: Data Venda >= 01/09/2026. Agosto e meses anteriores mantêm localização e histórico.

## Captura DeskHotel / dash.chatbooking.com.br

Para Expedia e WebBeds (também grafada Web Beds), ignore a cobrança quando a origem visível for Link Pagamento e o campo Cliente identificar a operadora. Uma menção a essas operadoras apenas na descrição mantém a venda no fluxo normal.

Antes de normalizar cada reserva, use `isDeskhotelOtaCollection` com a origem visível, cliente e tipo de apartamento. Ignore links de pagamento de Booking e Decolar referentes a cobranças de reservas já contabilizadas e prossiga com as outras reservas do lote. Essas cobranças ficam fora das duas abas de vendas, dos rankings e dos relatórios. A regra prevalece mesmo quando a origem do link identifica a vendedora que executou o pagamento.

Telefone e Email do hóspede devem ser capturados junto com o código e a origem visível. Gravar como texto em V (Telefone) e W (Email) nas duas abas de vendas. `normalizeDeskhotel` preserva esses campos. Após inserir vendas novas ou reconciliar reservas existentes, executar `node tools/fill_deskhotel_contacts.cjs <captura.json>` para simular e `--apply` para completar somente células vazias. O JSON contém `records` com `codigo`, `hotel`, `origin`, `telefone`, `email` e `evidence` observados no DeskHotel. A rotina consulta as duas abas, valida os requests `contact-fill`, relê antes de gravar e confere depois. Nunca substituir contato já preenchido ou fórmula, nem completar por nome de hóspede. Contato ausente/inválido permanece vazio e gera pendência; chave ausente ou duplicada também gera pendência. Não incluir arquivos de captura com dados pessoais nos commits.

Leia a coluna ORIGEM da reserva, incluindo todas as unidades e os status solicitados. Não use apenas o nome do vendedor. Sem origem verificável, não grave a reserva com canal vazio; registre pendência para conferência.

| Origem | Aba | Canal | Vendedor | Fonte S |
|---|---|---|---|---|
| Depto_Reservas - nome | Lancamento_Vendas | CENTRAL DE RESERVAS | Nome do vendedor | DESKHOTEL |
| Alice ou Alice (Assistente Virtual) | teste lancamento_vendas | Robo | Alice (Robo) | DESKHOTEL |
| Depto_Reservas - Loja online | teste lancamento_vendas | SITE | vazio | DESKHOTEL |
| Depto_Reservas sem nome de vendedor | teste lancamento_vendas | CENTRAL DE RESERVAS | vazio | DESKHOTEL |
| Site do Hotel / Site_Estabelecimento | teste lancamento_vendas | SITE | vazio | DESKHOTEL |
| AirBNB | teste lancamento_vendas | Airbnb | vazio | DESKHOTEL |
| BookingCom / Booking / Booking.com | teste lancamento_vendas | Booking | vazio | DESKHOTEL |
| Decolar | teste lancamento_vendas | Decolar | vazio | DESKHOTEL |
| Expedia | teste lancamento_vendas | Expedia | vazio | DESKHOTEL |
| Qualquer outra origem | teste lancamento_vendas | Origem identificada | vazio | DESKHOTEL |

BE MOBILE, BE MOBILLE, BOOKING ENGINE e SITE ficam somente em teste lancamento_vendas desde setembro. Na Omnibees, Fonte continua OMNIBEES.

Juniper/Azul Viagens também fica exclusivamente em `teste lancamento_vendas`: Canal `Azul Viagens`, Vendedor vazio, Fonte `JUNIPER` e Status `Confirmada` somente para linhas exportadas com `Estado línea reserva = OK`. Prefixe o localizador no Código Reserva como `JUNIPER-<localizador>` para manter as duas origens independentes e permitir que Omnibees e Juniper sejam somadas sem colisão. A Fonte diferencia as linhas: o portal exibe `Azul Viagens`, `Azul Viagens (Via Juniper)` e a linha-resumo `Azul Viagens Total`. Agosto de 2026 permanece nos totais manuais existentes; linhas detalhadas Juniper substituem o fallback manual quando existirem para evitar soma dupla.

Exceção expressa do usuário: `CR29070361669` (Kissyla Brandão, SUEDS PLAZA), com origem observada `Site_Estabelecimento - Amanda Sales Melgaço`, fica em `Lancamento_Vendas` com Canal `SITE` e Vendedor `Amanda Melgaco`, contando para Amanda. Não generalizar essa exceção a outras vendas do Site. O nome visível `Amanda Sales Melgaço` corresponde à opção `Amanda Melgaco` do combo de vendedores.

Para origem `Depto_Reservas - Loja online`, selecionar Hotel `SUEDS EXPERIENCIAS` no combo, independentemente do passeio/transfer descrito na acomodação. Essa origem não identifica vendedor humano.

Robo: Forma Pagto = Cartao credito. Para confirmadas do Site/Robo, Recebido = Valor Total e A Receber = 0. Para Airbnb e demais OTAs, preserve o pagamento constatado; não invente forma de pagamento.

## Status da aba dos vendedores — correção de 11/09/2026

Em `Lancamento_Vendas`, automações só podem gravar `Confirmada`, `Pendente` ou `Cancelada` em R. `Alterada` na origem não define a situação comercial: não grave esse valor nem o converta automaticamente em outro status; mantenha o valor existente e registre pendência. Preserve outros valores históricos/manuais fora do escopo da execução.

No DeskHotel, `Bloqueada`/`Bloqueado` entra como `Pendente` na planilha; depois, só atualize R quando o vendedor alterar o status na origem e a nova situação for verificada. Não transforme esse bloqueio em venda confirmada por passagem de tempo.

A rotina Omnibees consulta ambas as abas para deduplicação, mas não modifica R de `Lancamento_Vendas`, inclusive linhas de vendedores com Fonte vazia e histórico de julho/agosto. Sua reconciliação permanece em `teste lancamento_vendas`, somente no mês vigente e nas origens elegíveis. Isso não autoriza mudar os status brutos já existentes nessa segunda aba.

Restaurações solicitadas pelo usuário devem usar o histórico de cada célula/chave e plano auditável, sem restauração integral de versão. Para `operation: "status-update"`, valide a linha existente e preserve sua aba e classificação; não aplique regras de inserção/migração a uma correção isolada de R. Use `rowNumber`, `previousStatus`, `status`, `evidence` e os campos de identidade/classificação da leitura atual. Células diferentes de uma chave histórica duplicada são validadas separadamente.

Deduplicar por Codigo Reserva + Hotel em ambas as abas. Releia antes de escrever e verifique depois. Não regrave a linha inteira com campos vazios sobre classificações existentes. Não mova registros sem confirmar a cópia na aba correta. Preserve observações, dados de hóspedes, datas, fórmulas e colunas adicionais.

## Validação obrigatória antes da escrita

Antes de qualquer escrita por Codex, prepare JSON com `records` (todas as inclusões e atualizações, incluindo status; cada venda com codigo, hotel, dataVenda, canal, vendedor, fonte, formaPagamento, status e targetSheet; novas capturas DeskHotel também com origin observada), `existingSellers` e `existingChannels` (registros atuais das duas abas com rowNumber e status). Execute `node tools/validate_sales_write.cjs <plano.json>` neste projeto. Para correções de status, inclua também os `requests` updateCells reais, limitados a R e `fields: userEnteredValue`; a validação confere correspondência exata entre células, plano e valores. Valide inclusões e status em lotes separados. Se falhar, não grave. Um lote de inclusões validado não autoriza status fora desse plano. Guarde cada plano antes da escrita em arquivo com timestamp; a conferência posterior usa outro arquivo e nunca sobrescreve a evidência anterior.

Consulte as duas abas, mesmo quando o pedido citar só Lancamento_Vendas. Se uma chave já existir em teste lancamento_vendas, atualize a linha existente ali. Ausência na aba dos vendedores não significa reserva nova. Desde setembro, uma venda sem vendedor humano identificado não pode ser inserida na aba dos vendedores. Preserve Fonte, Canal, Vendedor e pagamento existentes durante atualização de status; reconcilie o status na aba que contém a reserva. Nunca use status de uma captura anterior para reativar uma reserva.

## Portal

No painel de Vendas e no BI, o Site consolida o KPI Full (incluindo Omnibees) com vendas de Fonte DESKHOTEL e Canal SITE desde setembro de 2026. Deduplicar por ano, Código Reserva e Hotel, mantendo o valor do KPI Full quando a reserva existir nas duas fontes. Não somar novamente a cópia operacional da Omnibees. Preservar o histórico até agosto, as regras de status e a separação de Robô/Afiliado. Essa consolidação é de leitura e não move nem reclassifica linhas nas planilhas.

O canal (D) escolhido pelo vendedor no espelho é editável e sincronizado com a linha existente em `Lancamento_Vendas`, sem reclassificar a origem nem mover a reserva. Na primeira sincronização dessa coluna, preserve a seleção atual do vendedor; depois use o histórico de sincronização para detectar alterações simultâneas. GRUPOS em vendas DeskHotel permanece nos relatórios de vendedores. Atualizações manuais de canal usam `mirror-field-update` e requests limitados à célula D.

A localização física não define a categoria contábil. `dashboardSources` combina Site/Robo de teste lancamento_vendas com vendedores. Robo continua fora da Equipe; Site permanece no canal Site. OTAs como Airbnb ficam em Outros Canais. Deduplicação entre abas evita soma dupla durante migração. Asksuite permanece histórico até agosto.

Nas linhas de Fonte `OMNIBEES`, os status `Confirmada` e `Alterada` compõem vendas na Data Venda original. `Alterada` continua com seu status bruto e não é convertida em `Confirmada`. `Cancelada` não compõe vendas. Essa regra não autoriza qualquer alteração na aba `Lancamento_Vendas`.
## Regra autorizada em 17/09/2026 — prevalece sobre as restrições anteriores

Se a origem DeskHotel identificar um vendedor humano pelo nome, considerar venda desse vendedor em `Lancamento_Vendas`, inclusive `Motor - nome` e `Site_Estabelecimento - nome`. Motor humano usa Canal `CENTRAL DE RESERVAS`; Site humano mantém `SITE`. Normalizar Amanda Sales Melgaço para Amanda Melgaco. Alice continua Robo, e Loja online/nomes de canais não são vendedores humanos. Não inferir vendedor a partir do hóspede. Histórico até agosto permanece preservado.

O usuário autorizou corrigir os registros de setembro já roteados para canais. Migrar a chave existente: copiar com campos manuais, validar e confirmar o destino antes de limpar somente os valores da linha de origem; nunca deixar duplicata. Status e recebimentos permanecem os existentes. A automação permanece pausada.

`Link Pagamento - nome` na coluna ORIGEM do DeskHotel identifica uma venda do vendedor humano nomeado, mesmo quando o texto quebra em duas linhas. `Link Pagamento` descreve a forma de cobrança e não deve substituir o nome do vendedor nem o canal da venda; nesse caso use `CENTRAL DE RESERVAS` e normalize Amanda Sales Melgaço para `Amanda Melgaco`. Exija o nome visível após o hífen para aplicar essa regra a outras reservas. Sem nome visível, não atribua vendedor por hóspede, código ou forma de pagamento. A reserva `CR29070364293` foi confirmada pelo usuário como venda da Amanda em 14/10/2026 e migrada para `Lancamento_Vendas`.
