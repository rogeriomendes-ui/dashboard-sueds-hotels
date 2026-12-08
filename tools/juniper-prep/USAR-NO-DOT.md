# Reservas Azul/Juniper na nuvem do Dot

Na rotina existente, entre na Juniper pelo navegador da nuvem com a sessão autorizada. Use Booking List → Options → Export to Excel. Selecione Cabrália, Plaza, Premium e Segundo Sol juntos e filtre pela data da reserva de 01/01/2026 até ontem em Brasília. Exporte uma vez com estado de linha OK e outra com Cancelada. Observe a confirmação, a nova aba e a conclusão dos downloads. Guarde os dois XLS originais, a contagem mostrada em cada consulta, o período consultado e o instante real da captura com fuso.

Baixe o preparador no ambiente do Dot. Ele usa Python 3.9+ com biblioteca padrão e gera uma pasta nova com cópias dos XLS de bytes idênticos e o manifesto. As datas consultadas e a quantidade de linhas devem corresponder à tela da Juniper. Se a consulta tiver incluído um dia adicional, informe o período efetivamente consultado. O preparador mantém as linhas extras no XLS e conta apenas as elegíveis.

    curl -fL https://portalsueds.com.br/juniper-preparador.pyz -o juniper-preparador.pyz
    python3 juniper-preparador.pyz --ok "$XLS_OK" --cancelada "$XLS_CANCELADA" --rows-ok "$LINHAS_OK" --rows-cancelada "$LINHAS_CANCELADA" --query-from "$INICIO_CONSULTADO" --query-to "$FIM_CONSULTADO" --captured-at "$INSTANTE_ORIGINAL_COM_FUSO" --output "$PASTA_NOVA"

Confira os totais e guarde o batchSha256 que o preparador imprimiu. Se um par hotel/estado não tiver linhas elegíveis, ou se uma exportação atingir 9.000 linhas, use o fluxo por hotel e as evidências oficiais de consultas vazias. Para esse fluxo, `prepare-dot.py --zip ARQUIVO --sha256 HASH_AUDITADO --output PASTA_NOVA` valida os originais e monta o transporte por hotel.

Abra o formulário oficial como administrador no navegador da nuvem. Confira a origem, o período e o horário do card de reservas. Pare se o status estiver indisponível, se o hash já constar no card, se a captura existente for igual ou mais recente ou se o lote reduzir a cobertura. Em especial, preserve o Notebook com captura igual ou mais recente.

https://portalsueds.com.br/capturas-nuvem.html#juniper-reservas

Selecione os dois XLS preparados e o manifest.json, e acione o envio uma única vez na execução autorizada. Guarde o ID do recibo. Releia o card e confira Nuvem, o horário original em Brasília, o período, quatro hotéis, as linhas elegíveis, as reservas distintas e o mesmo batchSha256 do preparador e do recibo. Se a resposta for incerta, consulte o card uma vez e relate a última etapa confirmada. Preserve o lote e evite um segundo envio.

A exportação, o preparo e o envio ocorrem na nuvem. O endereço localhost do notebook não participa do fluxo.
