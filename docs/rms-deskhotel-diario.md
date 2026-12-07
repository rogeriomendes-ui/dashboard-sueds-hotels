# Rotina diária DeskHotel

O administrador geral liga/desliga a rotina na janela **Atualizar DeskHotel geral**.
O padrão é desligado; a ativação vale a partir do dia seguinte em America/Sao_Paulo.
Não depende de navegador aberto. O callback autenticado `/api/integracoes/rms-mapa`
publica o cálculo e dispara o envio a cada captura válida publicada, inclusive fora dos horários agendados.

Reutiliza o motor RMS (flutuações/ofertas), os ajustes e bloqueios manuais e o envio
em lotes de até 31 noites. Abrange todas as noites futuras presentes no cálculo.
O envio existente compara preços com valores aceitos/confirmados e preserva os
campos do cadastro DeskHotel. Aceite da API não é confirmação de propagação no canal.

Configuração e resultado diário ficam no bucket privado já usado pelas capturas,
em `rms-deskhotel-diario/config.json` e `rms-deskhotel-diario/runs/AAAA-MM-DDTHHmmssSSS.json`.
Somente o servidor acessa esses objetos. Não é necessária migration nem credencial
nova. Antes de publicar, conferir que o bucket `sueds-captures-shadow` permanece
privado e que suas políticas não permitem escrita de usuários nos objetos da rotina.
A criação sem sobrescrita do registro por captura impede envios duplicados da mesma leitura.

Cada hotel compatível executa independentemente. Casas Sueds aparece como
`sem_integracao`, pois a integração atual não possui o regime somente hospedagem.
Hotéis sem publicação ou cadastros compatíveis são reportados como pendência.
Desligar interrompe novos lotes; não cancela uma requisição já enviada.

Falhas não são reenviadas automaticamente no mesmo dia para evitar reenvios de
resultado incerto. Completar pendências pelo envio manual existente, conferindo
os valores no canal. Resultado `executando` por mais de 15 minutos indica possível
interrupção; o painel avisa para conferir. A rotina seguinte ocorre no próximo dia.
O runtime existente tem limite de 800 segundos; novos lotes param após 650 segundos.

Validação local: `node --test tools/test-rms-deskhotel-diario.cjs tools/test-rms-ajustes-noite.cjs`.
Os testes usam armazenamento e API simulados e não alteram tarifas reais.
Publicação e teste integrado em produção dependem de autorização.
