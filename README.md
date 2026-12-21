# Pulso 0.2.0 • pacote de teste para umbrelOS

A coleta começa desligada. Uma nova abertura pelo ícone inicia a coleta a cada segundo. Outra abertura pelo ícone interrompe a coleta para todos. Fechar a aba não desliga a coleta. Reiniciar o serviço a deixa desligada. O serviço web fica disponível em espera. Abra o ícone Pulso no painel do Umbrel. O navegador exibe o gráfico. A coleta, o cálculo e o armazenamento acontecem no servidor. Não há programa de desktop, chave SSH, dependência de Windows ou serviço externo de telemetria.

## Janela compacta

O ícone inicia a coleta e pede ao navegador uma janela móvel. Se necessário, clique em Abrir janela flutuante ou permita pop-ups para o endereço do app. Clique com o botão direito no gráfico para ajustar a exibição. As preferências ficam no navegador. O navegador controla a moldura e a sobreposição. A opacidade afeta o gráfico interno. O aplicativo não modifica o dock do sistema.

## Instalação por loja comunitária

1. Copie a URL da loja **https://github.com/pdelegado-coder/pulso-umbrel**.
2. Na App Store do Umbrel, abra o menu de lojas comunitárias e adicione a URL do repositório. Instale Pulso e abra seu ícone na tela inicial. O ZIP sozinho não é um instalador clicável.
3. Confirme que o acesso sem sessão exige entrar no Umbrel, que a interface corresponde à rota padrão e que os totais sobrevivem ao reinício do app. Valide no seu modelo de Umbrel antes de distribuir.

## Escopo e limites

O proxy do Umbrel é o único ponto de entrada previsto. Não há porta Docker publicada, acesso ao socket Docker ou modo privilegiado. O acesso direto pela URL do proxy ainda pode ser possível com sessão válida. O ícone abre /acionar e a interface troca o endereço por / para evitar que a atualização da aba alterne a coleta. O endereço /acionar também pode ser aberto manualmente por um usuário autenticado.

O contêiner usa a imagem node:24-alpine. É necessário acesso para baixar a imagem. O coletor compartilha a rede do host, sem escutar portas. Ele copia /proc/net/route e /proc/net/dev para a pasta local de dados enquanto a coleta está ligada. A interface web usa rede isolada. A pasta data deve aceitar escrita pelo UID 1000. O código de server.js também está incorporado no Compose. Mantenha as cópias sincronizadas.

Usa a rota IPv4 padrão de menor métrica. Os contadores incluem rede local e internet, sem distinguir aplicativos. Os períodos são UTC. Os totais iniciam em zero e são salvos a cada 15 segundos. Não importa histórico do Windows. Os dados ficam em data/consumo.json. Sem cota. Testado com amostras sintéticas em Node.js. A versão 0.1.3 foi verificada em umbrelOS com tráfego real.






