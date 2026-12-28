# Rotina do Gerente · Mercadão Central

Sistema web interno do programa **Somos Central**: checklist diário das seis lojas, pendências com prazo e notificação, painel da rede, relatórios básico e completo (com PDF), anotações e relatos reservados, e gestão de usuários. Funciona no celular e no computador e pode ser instalado como atalho na tela inicial ("Rotina do Gerente").

## Como rodar

Requisitos: **Node.js 22.13 ou superior** (usa o SQLite embutido do Node, sem compilação nativa).

```bash
npm install
npm start            # http://localhost:3000
```

Na primeira execução o banco é criado em `dados/rotina.db` com **11 contas fictícias** e cinco semanas de histórico de demonstração. A tela de login lista essas contas; a senha de todas é `Central@2026`.

| Perfil | E-mail | Entrar com |
|---|---|---|
| Gerente de loja | `gerente.loja1@central.demo` … `gerente.loja6@central.demo` | a própria loja |
| Gerente geral ADM (Hércules) | `hercules@central.demo` | Visão geral ou qualquer loja |
| Diretoria ADM | `diretoria1@central.demo` … `diretoria4@central.demo` | Visão geral ou qualquer loja |

### Variáveis de ambiente

| Variável | Uso |
|---|---|
| `PORT` | Porta do servidor (padrão 3000). |
| `ROTINA_DB` | Caminho do arquivo do banco (padrão `dados/rotina.db`). |
| `ROTINA_DEMO=0` | Esconde a lista de contas de demonstração no login. **Use na implantação.** |
| `ROTINA_SEM_HISTORICO_DEMO=1` | Cria as contas sem o histórico fictício. |
| `COOKIE_SECURE=1` | Cookie de sessão só em HTTPS. **Use na implantação.** |
| `ROTINA_HOJE=AAAA-MM-DD` | Fixa a data "de hoje" (somente para testes). |

## Estrutura

```
src/server.js     API, autenticação, permissões, rotinas automáticas
src/db.js         esquema do banco, senhas (scrypt), contas e dados de demonstração
src/datas.js      datas no fuso de São Paulo (dia, semana ISO, mês)
src/conteudo.js   itens dos checklists, status, roteiro e condutas (conforme o documento da Melenina)
documentos/       folhas impressas: Abertura e Minuto Central
public/           app (HTML, CSS, JS sem framework), manifest, service worker, ícones
testes/           cenários de validação (API) e fluxos de tela (Playwright)
```

## Regras implementadas

- **Permissões no servidor** em toda consulta e alteração. O gerente só lê e grava a própria loja; a loja escolhida no login precisa ser a da conta. Hércules e diretoria consultam tudo em modo leitura.
- **Edição só no período atual**: dia de hoje (horário de São Paulo), semana e mês correntes. Dias anteriores ficam em consulta; datas futuras, bloqueadas.
- **Status do item** (atualizado em 15/12/2026): só **Conforme** ou **Não conforme**, com observação. Não conforme abre a pendência. N/A, P e B foram retirados; registros antigos com esses status continuam no histórico.
- **Status anterior**, como na folha 1 do documento *Somos Central · Abertura e Minuto Central*: **OK** conforme, **NOK** não conforme, **N/A** não se aplica, **P** pendente, **B** bloqueado. Tocar de novo no status marcado volta para *a conferir*. O progresso conta os itens com qualquer status. **NOK, P ou B** abrem o formulário de pendência com loja, data e item já preenchidos. A **Liberação** não pode ser marcada OK enquanto houver etapa em B (regra validada no servidor).
- **Compromissos do mês**: a partir de dezembro/2026, *Validação com a Ello* e *Encontro com o dono* foram substituídos por um único **Encontro mensal com a Ello e o Val**. Os meses anteriores continuam mostrando os itens antigos.
- **Ranking das lojas**: no Painel geral e nos Relatórios (visão da rede), a comparação entre as lojas é um ranking em barras, com escolha do critério (rotina do dia, execução, compromissos, pendências). A tabela continua disponível em "Ver os números em tabela" e o PDF traz o ranking de execução.
- **Preço, oferta e faturamento** (desde 15/12/2026): bloco diário com ofertas sinalizadas, preço certo no caixa e na balança, lote preso, corredores precificados, teste das balanças com 1 kg, temperatura de toda a refrigeração, limpeza da loja inteira e caixas abertos conforme o movimento. O painel da gestão mostra a matriz desses itens por loja (alertas de faturamento).
- **Setores na aba Semana** (desde a semana de 14/12/2026): Daily dos setores e Equipamentos e itens essenciais saíram; no lugar, um bloco por setor com o que precisa ter: Açougue, Padaria, Hortifrúti, Frente de caixa, Reposição e Depósito e recebimento (os itens de Padaria a Depósito são uma primeira versão para validar). No Açougue: uniforme, EPIs, máquinas, temperatura dos balcões, limpeza Ecolab, etiquetas e embalagens e mix básico, a partir dos documentos do setor. O conteúdo completo está na aba **Guia**.
- **Setor e fator nas pendências**: cada pendência tem setor (Açougue, Padaria, Hortifrúti, Frente de caixa, Reposição, Depósito e recebimento, Loja geral) e fator (causa). Os relatórios mostram as pendências por setor e por fator.
- **Respostas do Hércules**: toda nova demanda avisa o Hércules, que registra a resposta por escrito (com data, hora e prazo combinado). O gerente é avisado, a diretoria acompanha e os relatórios mostram respondidas, aguardando e tempo médio de resposta. Só o perfil Gerente geral ADM responde.
- **Panorama geral** (só Hércules e diretoria): melhor loja do período e ranking pela nota da rotina: execução 40% + faturamento 25% + compromissos 20% + pendências em dia 15%.
- **Últimos acessos**: na área de relatos reservados, último acesso, última resposta, último relato e último relatório do Hércules, e o último acesso de todas as contas.
- **Minuto Central**: mostra a conduta do dia com o que é, por que importa, como fazer, frase que sai, frase que entra e o que reparar na ronda, além do roteiro de 5 minutos e das 5 condutas do anfitrião.
- **Minuto Central do 1º turno** é um único registro exibido na Abertura e no bloco Minuto Central.
- **Pendências**: histórico de cada atualização. Uma rotina automática, que roda a cada minuto e antes das consultas:
  - marca **Não resolvida no dia** e inclui a demanda no acompanhamento do mês quando ela passa do dia de origem sem solução;
  - avisa **Hércules e a diretoria** quando o prazo vence, com link para a demanda. É um aviso por demanda e por prazo, sem duplicar.
- A solução registra data, hora e autor. O checklist do dia de origem continua com o registro original.
- **Relatos reservados** e **anotações da Loja 6** só são acessíveis a Hércules e à diretoria (Hércules escreve; a diretoria lê). Eles não entram em relatórios nem em exportações.
- **Histórico de alterações**: cada mudança de item gera uma linha em `registros_hist`. A tabela `auditoria` guarda logins, leituras de relatos, relatórios gerados e mudanças de contas.
- **Itens versionados**: cada item tem `vigente_de` e `vigente_ate`, e os registros guardam o título e o bloco da época. Assim, revisar o checklist não altera dias anteriores.
- **Nota de cultura**: a estrutura existe (`cultura_config`, `cultura_notas`). Enquanto o status for `em_configuracao`, o sistema mostra **Indicador em configuração**. O percentual de execução do checklist aparece em um campo separado.

## Módulos de gestão integrada (dez/2026)

- **Agenda Viva**: reuniões, treinamentos, visitas e ações com participantes, confirmação de presença, lembretes (dia anterior e no tempo escolhido), visão de dia, semana e mês, filtros por loja, setor e tipo e aviso de alteração e cancelamento.
- **Chuva de Ideias**: ideias, boas práticas, ações comerciais e depoimentos com fotos, vídeos e documentos (até 5 arquivos de 8 MB), curtidas, comentários, autor e loja de origem, e destaque para o que a diretoria aprova para replicar.
- **Palavra do Presidente**: comunicados com público escolhido (perfis e lojas), pop-up obrigatório até o Estou ciente, histórico e acompanhamento de quem confirmou, quando e o percentual por unidade.
- **Central de RH**: colaboradores por loja, cargo e setor; treinamentos obrigatórios e opcionais; turmas com convocação individual ou em grupo, que entram na Agenda Viva do gerente; presença, conclusão, reagendamento, histórico individual e indicadores por unidade.
- **Central de notificações**: avisos de agenda, comunicados, treinamentos, pendências e publicações, com filtros e a lista do que aguarda sua confirmação; pop-up para novos compromissos.
- **Perfis**: Presidência (mesmas permissões da diretoria) e RH (Central de RH, agenda, ideias e comunicados).
- **Inteligência Comercial**: tela e estrutura de dados previstas (faturamento diário por loja, setor e categoria, e metas); a integração com o sistema de faturamento fica para a segunda etapa.

## Validação

```bash
bash testes/cenarios-api.sh      # 7 cenários do escopo + extras, com data simulada
node testes/fluxos-ui.js         # navegação no celular e no computador (servidor em :3000)
```

## Antes da implantação

1. **Conteúdo**: Mel aprova os itens diários, semanais e mensais (`src/conteudo.js`) e os critérios da nota de cultura. Para alterar o checklist depois de começar a usar, encerre o item antigo (`vigente_ate`) e crie outro com um novo id.
2. **Usuários reais**: inicie com `ROTINA_SEM_HISTORICO_DEMO=1`, crie as contas da diretoria e, em **Usuários e permissões**, cadastre as demais. Depois, desative ou remova as contas `@central.demo` e use `ROTINA_DEMO=0`.
3. **Definições do Central**: confirmar a visibilidade das anotações da Loja 6 para o gerente (constante `ANOTACOES_LOJAS` e rota de leitura em `server.js`) e o canal externo de notificação. Hoje os avisos ficam dentro do sistema, e convites e pedidos de nova senha geram um link que a diretoria copia e envia.
4. **Hospedagem**: um servidor Node com HTTPS (`COOKIE_SECURE=1`) e backup diário do arquivo do banco. O SQLite atende bem às 11 contas. Se for preciso mais de uma instância, migre para Postgres; as consultas são SQL padrão.
