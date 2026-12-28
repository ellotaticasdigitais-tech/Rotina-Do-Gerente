// Conteúdo inicial dos checklists, extraído do protótipo "Rotina do Gerente".
// Será revisado por Mel antes da implantação. Para mudar um item sem perder o
// histórico, encerre o item antigo (vigente_ate) e crie um novo com outro id:
// os registros antigos guardam o título e o bloco que estavam valendo na data.

// Conteúdo do documento "Somos Central · Abertura e Minuto Central" (folhas 1 a 3).
const CONDUTAS = [
  "Receber antes de ser abordado. Quem vê o cliente cumprimenta primeiro.",
  "Escutar até o fim. Deixar o cliente terminar antes de responder.",
  "Nunca apontar, sempre levar. “Vem comigo que eu te mostro.”",
  "Assumir, não repassar. Quem recebeu o pedido cuida dele até a resposta.",
  "Fechar bem. Os últimos segundos no caixa são o que o cliente leva."
];

const CONDUTAS_DETALHE = [
  { nome: "Receber antes de ser abordado", oque: "O cliente não precisa procurar nem chamar ninguém. Quem está perto cumprimenta primeiro.",
    porque: "O cliente decide nos primeiros segundos se é bem-vindo. Um cumprimento não custa nada e muda a visita inteira.",
    como: ["Cliente a uns três passos: levante os olhos do que está fazendo.", "Olhe no olho e cumprimente: “Bom dia!”, “Boa tarde, tudo bem?”.", "Leva dois segundos e não precisa parar a reposição."],
    ronda: "cliente passando por alguém da equipe sem ser cumprimentado.", sai: "Cabeça baixa. O cliente passa e ninguém olha para ele.", entra: "“Bom dia! Precisando de alguma coisa, é só me chamar.”" },
  { nome: "Escutar até o fim", oque: "Deixar o cliente terminar de falar antes de responder, prestando atenção nele, não na gôndola ou no celular.",
    porque: "Quem é cortado sente que não foi ouvido, mesmo quando a resposta está certa. E muitas vezes a pergunta era outra.",
    como: ["Pare o que está fazendo e olhe para o cliente.", "Ouça a frase inteira. Se não entendeu, pergunte de novo.", "Se não tiver o que ele quer, ofereça outra opção."],
    ronda: "resposta cortando o cliente; atender sem olhar para ele.", sai: "“Não tem.” Dito antes de o cliente terminar a frase.", entra: "“Esse acabou, mas tem esse outro que serve. Quer ver?”" },
  { nome: "Nunca apontar, sempre levar", oque: "Quando o cliente pergunta onde fica um produto, ir junto com ele até lá. É a conduta que o cliente mais percebe.",
    porque: "Apontar deixa o cliente sozinho. Levar mostra que ele importa e ainda abre espaço para oferecer outro produto.",
    como: ["Diga “vem comigo” e acompanhe até a gôndola.", "Mostre o produto ou entregue na mão.", "Se não pode sair do posto (caixa, balcão), chame um colega para levar."],
    ronda: "dedo apontando; cliente procurando sozinho depois de perguntar.", sai: "“É no corredor 7.” Com o dedo apontando.", entra: "“Vem comigo que eu te mostro.”" },
  { nome: "Assumir, não repassar", oque: "Quem recebeu o pedido ou a reclamação do cliente cuida dele até a resposta chegar, mesmo que outra pessoa resolva.",
    porque: "“Não é comigo” é a frase que mais destrói a confiança. Para o cliente, quem veste o uniforme é a loja.",
    como: ["Ouça e diga ao cliente o que você vai fazer.", "Leve o cliente, ou o problema, até quem resolve e apresente os dois.", "Se demorar, volte para dar notícia. Ninguém fica esperando sem saber."],
    ronda: "cliente mandado de um setor para outro; cliente esperando sem notícia.", sai: "“Não é comigo.” · “Foi o sistema.”", entra: "“Eu vou descobrir quem resolve e te trago a resposta.” · “Deixa comigo que eu resolvo agora.”" },
  { nome: "Fechar bem", oque: "Os últimos segundos no caixa são o que o cliente leva para casa. Uma compra boa pode acabar mal ali.",
    porque: "É a última lembrança da compra. Um caixa mal resolvido apaga todo o bom atendimento que veio antes.",
    como: ["Olhe para o cliente ao entregar o troco e a nota.", "Agradeça e se despeça.", "Fila grande ou problema no caixa: avise, peça um instante e resolva com calma, sem culpar o cliente nem o sistema."],
    ronda: "operador conversando com o colega enquanto passa as compras; troco entregue sem olhar.", sai: "“Já vai, já vai.” · Despedida sem olhar.", entra: "“Me dá dois minutos que eu já te atendo.” · “Obrigado, volte sempre!”" }
];

// Roteiro do Minuto Central: 5 minutos, em pé, no ponto fixo perto do caixa.
const ROTEIRO_MINUTO = [
  ["30 segundos", "Bom dia e quem está", "Cumprimentar pelo nome, quem chegou e quem está no turno."],
  ["1 min 30", "Combinado do dia", "Promoção, produto em falta, perecível que pede cuidado, área interditada."],
  ["1 minuto", "Recado do cliente", "Um elogio ou uma reclamação de ontem, sem apontar culpado."],
  ["2 minutos", "A conduta do dia", "Diga o número e o nome, explique em uma frase, conte um exemplo da loja com o nome de quem fez, fale a frase que sai e a que entra e combine: “hoje na ronda eu vou reparar nisso”."]
];
const MINUTO_NAO_VALE = "Não vale: bronca na frente de todos, lista comprida de avisos, virar reunião ou pular o dia. Ouvir a equipe e dar respostas fica para a daily dos setores.";

// Status do checklist (dez/2026): só Conforme ou Não conforme, com observação. Não conforme vira pendência.
// N/A, P e B foram retirados; registros antigos com esses status continuam no histórico.
const STATUS_ITEM = { ok: "Conforme", nok: "Não conforme" };
const NAO_CONFORMES = ["nok", "p", "b"];

const SETORES = [["acougue", "Açougue"], ["padaria", "Padaria"], ["hortifruti", "Hortifrúti"], ["caixa", "Frente de caixa"], ["reposicao", "Reposição"], ["deposito", "Depósito e recebimento"]];

// [id, título, orientação, ref, { de, ate }] — de/ate: vigência do item (ate = primeiro dia em que deixa de valer). ref aponta para outro item quando o mesmo
// registro aparece em dois blocos (Minuto Central do 1º turno).
const BLOCOS = [
  { freq: "dia", id: "abertura", titulo: "Abertura da loja", sub: "Todo dia, antes de abrir · 10 etapas", itens: [
    ["ab1", "Entrada segura", "Alarme desarmado conforme procedimento. Sem sinais de arrombamento, portas abertas ou vidros quebrados. Portas de emergência livres e acesso aos extintores. Se houver indício de ocorrência: registrar, não mexer no local e acionar o responsável."],
    ["ab2", "Inspeção geral", "Área externa, estacionamento, calçada e entrada. Disjuntores."],
    ["ab3", "Equipamentos", "Iluminação interna e externa. Freezers, refrigeradores e câmaras frias, sem ruído, vazamento, gelo excessivo ou alarme. PDV, computadores e servidores. Internet, vendas e integração fiscal. Nobreak, gerador ou contingência."],
    ["ab4", "Limpeza", "Entrada, calçada, pisos e corredores. Carrinhos e cestas higienizados. Gôndolas e pontos de contato. Banheiros com sabonete, papel e lixeira. Resíduos retirados. Sem fezes de animais ou odor anormal. Produtos químicos longe dos alimentos."],
    ["ab5", "Reposição e validade", "PVPS aplicado. Vencidos, avariados, sem identificação e embalagens violadas ou estufadas retirados. Estoque e pedido mínimo. Padaria, açougue e FLV prontos: limpeza, temperatura dos expositores, identificação e validade."],
    ["ab6", "Preços e comunicação", "Etiquetas nas gôndolas e nenhum produto sem preço. Preço da etiqueta igual ao do produto. Promoções vigentes, cartazes encerrados retirados e promocionais abastecidos. Preço por TRF. Instruções da Central."],
    ["ab7", "Preparação dos caixas", "Terminais abertos e fundo de troco conferido e registrado. Caixa, impressora e maquininhas testados. Consulta de preço. Bobinas. Escala dos operadores."],
    ["ab8", "Reunião · Minuto Central do 1º turno", "5 minutos, só o que importa para o dia, terminando com a conduta do dia. É o mesmo registro do bloco Minuto Central.", "mc1"],
    ["ab9", "Liberação", "A loja só abre depois de validadas as condições críticas. Anote a hora da liberação na observação."],
    ["ab10", "Pendências", "Todo item não conforme vira ação, com responsável e prazo."]
  ]},
  // Pedido do Central (dez/2026): o que afeta o faturamento todo dia.
  { freq: "dia", id: "faturamento", titulo: "Preço, oferta e faturamento", sub: "O que mais pesa no faturamento · conferir todo dia", faturamento: true, itens: [
    ["fa1", "Ofertas sinalizadas", "Toda a loja com cartazes, splashs e faixas de TODOS os itens da oferta corrente.", null, { de: "2026-12-15" }],
    ["fa2", "Oferta no preço certo no caixa e na balança", "Conferir se as ofertas estão passando no preço correto nos caixas e nas balanças.", null, { de: "2026-12-15" }],
    ["fa3", "Lote preso e preços alterados", "Verificar se há lote preso do dia anterior e trocar nas prateleiras os preços alterados. Preço errado vira desconto ao longo do dia.", null, { de: "2026-12-15" }],
    ["fa4", "Corredores precificados", "Passar todos os corredores conferindo se cada produto está com preço e se a etiqueta bate com o sistema.", null, { de: "2026-12-15" }],
    ["fa5", "Teste das balanças com 1 kg", "Testar TODAS as balanças com o peso padrão de 1 kg. Sem o teste, o erro só aparece quando o cliente reclama.", null, { de: "2026-12-15" }],
    ["fa6", "Temperatura de toda a refrigeração", "Câmaras frias, balcões, freezers e expositores dentro da faixa. Anote na observação o que estiver fora.", null, { de: "2026-12-15" }],
    ["fa7", "Limpeza e organização da loja inteira", "Frente da loja, banheiros, corredores e recebimento. Em resumo: a loja toda.", null, { de: "2026-12-15" }],
    ["fa8", "Caixas abertos conforme o movimento", "Quantidade de caixas abertos de acordo com o fluxo, principalmente no pico. Anote quantos estavam abertos.", null, { de: "2026-12-15" }]
  ]},
  { freq: "dia", id: "minuto", titulo: "Minuto Central", sub: "5 minutos, em pé, no ponto fixo perto do caixa, no começo de cada turno", conduta: true, itens: [
    ["mc1", "Minuto Central do 1º turno", "Bom dia e quem está, combinado do dia, recado do cliente e a conduta do dia. Anote quem conduziu e o exemplo usado."],
    ["mc2", "Minuto Central do 2º turno", "Mesmo roteiro. Pode ser conduzido pelo subgerente ou pelo fiscal."]
  ]},
  { freq: "dia", id: "durante", titulo: "Durante o dia", sub: "Na ronda, chegue para ajudar, não para corrigir", itens: [
    ["pico", "Ronda do pico", "Repare na conduta do dia. O que viu de errado se corrige em particular, nunca na frente do cliente ou da equipe."],
    ["bom", "Exemplos da nossa loja", "O que viu de bom e quem fez. Vira exemplo no Minuto Central do dia seguinte, com o nome de quem fez."]
  ]},
  { freq: "dia", id: "fechamento", titulo: "Fechamento", sub: "O fechamento segue o caminho reverso da abertura", itens: [
    ["fe1", "Operação conferida antes de encerrar", "Caixas, câmaras, equipamentos e portas."],
    ["fe2", "Ocorrências registradas", "O que aconteceu e precisa de acompanhamento no próximo ciclo."],
    ["fe3", "Ações e responsáveis definidos", "Cada ocorrência com dono e prazo."],
    ["fe4", "Próxima abertura preparada", "Usar o que apareceu no fechamento."]
  ]},
  // Documento "Itens básicos para o funcionamento de um açougue" e "Produtos básicos para formação do mix".
  { freq: "semana", id: "acougue", titulo: "Setor Açougue", sub: "Rotina semanal com o encarregado: estrutura, higiene e mix básico", setor: "Açougue", itens: [
    ["ac1", "Uniforme e higiene pessoal", "Calça, bota, camisa, boné e touca por baixo do boné durante a manipulação dos alimentos.", null, { de: "2026-12-14" }],
    ["ac2", "EPIs e utensílios", "Facas, chaira, pedra de amolar, luvas e avental de malha de aço para a desossa, avental plástico sobre o uniforme e ganchos das gancheiras.", null, { de: "2026-12-14" }],
    ["ac3", "Máquinas funcionando", "Moedor, máquina de amaciar bifes, serra-fita, embaladora a vácuo e balanças. Manutenção preventiva em dia.", null, { de: "2026-12-14" }],
    ["ac4", "Temperatura dos balcões registrada", "Medir com o termômetro e anotar a temperatura dos balcões refrigerados. Fora da faixa vira pendência.", null, { de: "2026-12-14" }],
    ["ac5", "Limpeza com os produtos Ecolab", "Sanclor na higienização, Fanclor nas mesas, detergente neutro na lavagem geral, Inodor contra odores e Multi Green no inox e alumínio, na diluição do fabricante.", null, { de: "2026-12-14" }],
    ["ac6", "Etiquetas e embalagens", "Etiquetas de identificação e preço com trocas diárias, filme plástico, bandejas, embalagens a vácuo e insumos da embaladora.", null, { de: "2026-12-14" }],
    ["ac7", "Mix básico abastecido", "Bovina: coxão mole, coxão duro, patinho, contra-filé, filé-mignon, picanha, picanha fatiada, ponta de peito e fraldinha. Suína: costelinha, panceta e pernil. Frango: inteiro e coxa com sobrecoxa (fim de semana: coxinha da asa, tulipinha e asa).", null, { de: "2026-12-14" }]
  ]},
  // Setores (dez/2026): cada setor com o que precisa ter e estar funcionando. Primeira versão para a Mel validar.
  { freq: "semana", id: "padaria", titulo: "Setor Padaria", sub: "Rotina semanal com o encarregado da padaria", setor: "Padaria", itens: [
    ["pd1", "Uniforme, touca e higiene", "Uniforme completo, touca, mãos e unhas limpas durante a manipulação.", null, { de: "2026-12-14" }],
    ["pd2", "Forno, masseira e equipamentos", "Forno, masseira, cilindro, modeladora, fatiadora e balança funcionando. Manutenção em dia.", null, { de: "2026-12-14" }],
    ["pd3", "Temperatura de câmaras e balcões", "Câmara de fermentação, freezers e balcões de frios dentro da faixa. Anote o que estiver fora.", null, { de: "2026-12-14" }],
    ["pd4", "Validade e etiquetas", "Produção do dia identificada com fabricação, validade e preço. PVPS nos insumos.", null, { de: "2026-12-14" }],
    ["pd5", "Mix e insumos abastecidos", "Pão francês nos horários de pico, linha básica de pães, bolos e salgados; farinha, fermento e embalagens acima do mínimo.", null, { de: "2026-12-14" }],
    ["pd6", "Limpeza do setor", "Bancadas, utensílios, forno e piso higienizados. Produtos químicos longe dos alimentos.", null, { de: "2026-12-14" }]
  ]},
  { freq: "semana", id: "hortifruti", titulo: "Setor Hortifrúti", sub: "Rotina semanal com o encarregado do FLV", setor: "Hortifrúti", itens: [
    ["hf1", "Seleção e descarte", "Retirada de itens murchos, machucados ou estragados, com a perda registrada.", null, { de: "2026-12-14" }],
    ["hf2", "Exposição e abastecimento", "Bancas cheias e organizadas, mais antigo na frente, itens básicos sempre expostos.", null, { de: "2026-12-14" }],
    ["hf3", "Preço e identificação", "Placa de preço em todos os itens, preço por quilo ou unidade igual ao do sistema.", null, { de: "2026-12-14" }],
    ["hf4", "Refrigeração e câmara", "Ilha refrigerada e câmara do FLV na temperatura certa.", null, { de: "2026-12-14" }],
    ["hf5", "Balança e embalagens", "Balança de pesagem testada; sacos e bandejas abastecidos.", null, { de: "2026-12-14" }],
    ["hf6", "Limpeza do setor", "Bancas, caixas plásticas e piso limpos, sem resíduos no chão.", null, { de: "2026-12-14" }]
  ]},
  { freq: "semana", id: "caixa", titulo: "Setor Frente de caixa", sub: "Rotina semanal com o fiscal de caixa", setor: "Frente de caixa", itens: [
    ["fc1", "Equipamentos dos caixas", "PDVs, impressoras, maquininhas, leitores e balanças dos checkouts funcionando.", null, { de: "2026-12-14" }],
    ["fc2", "Escala e cobertura do pico", "Escala da semana cobrindo os horários de maior movimento.", null, { de: "2026-12-14" }],
    ["fc3", "Troco, bobinas e sacolas", "Fundo de troco, bobinas e sacolas em estoque para a semana.", null, { de: "2026-12-14" }],
    ["fc4", "Fechar bem", "Operadores olham o cliente, agradecem e se despedem (conduta 5).", null, { de: "2026-12-14" }]
  ]},
  { freq: "semana", id: "reposicao", titulo: "Setor Reposição", sub: "Rotina semanal com o líder de reposição", setor: "Reposição", itens: [
    ["rp1", "Gôndolas abastecidas", "Sem ruptura visível; pontas e pontos extras abastecidos.", null, { de: "2026-12-14" }],
    ["rp2", "PVPS e validade", "Primeiro que vence, primeiro que sai. Vencidos e avariados retirados.", null, { de: "2026-12-14" }],
    ["rp3", "Etiquetas e precificação", "Todos os itens com etiqueta e preço igual ao do sistema.", null, { de: "2026-12-14" }],
    ["rp4", "Equipamentos de reposição", "Carrinhos, escadas, paleteiras e etiquetadoras funcionando.", null, { de: "2026-12-14" }]
  ]},
  { freq: "semana", id: "deposito", titulo: "Setor Depósito e recebimento", sub: "Rotina semanal com o responsável pelo recebimento", setor: "Depósito e recebimento", itens: [
    ["dp1", "Conferência no recebimento", "Nota, quantidade, validade e temperatura dos perecíveis conferidas na entrega.", null, { de: "2026-12-14" }],
    ["dp2", "Organização do depósito", "Paletes organizados, corredores livres e PVPS no estoque.", null, { de: "2026-12-14" }],
    ["dp3", "Equipamentos do depósito", "Paleteira, balança de recebimento e câmaras funcionando.", null, { de: "2026-12-14" }],
    ["dp4", "Limpeza e segurança", "Depósito limpo, sem sinal de pragas e com extintores livres.", null, { de: "2026-12-14" }]
  ]},
  { freq: "semana", id: "equipe", titulo: "Escuta da equipe", sub: "Ouvir, responder e reconhecer", itens: [
    ["eq1", "Equipe ouvida", "Cada líder trouxe o que o seu pessoal falou."],
    ["eq2", "Devolutivas à equipe", "Resposta ao que a equipe trouxe na semana anterior, mesmo que seja um não explicado."],
    ["eq3", "Reconhecimento da semana", "Uma pessoa reconhecida pelo nome e pelo que fez. Anote quem foi."]
  ]},
  // Retirados a partir da semana de 14/12/2026 (continuam aparecendo nas semanas anteriores).
  { freq: "semana", id: "daily", titulo: "Daily dos setores", sub: "20 minutos com o líder de cada setor", itens: [
    ["dl0", "Daily feita", "Mesmo dia e horário, em pé, com a folha preenchida.", null, { ate: "2026-12-14" }]
  ]},
  { freq: "semana", id: "setores", titulo: "Equipamentos e itens essenciais", sub: "Um por setor. Use a observação para o que está faltando.",
    itens: SETORES.map(([k, n]) => ["st_" + k, n, "Equipamentos e itens essenciais de trabalho conferidos.", null, { ate: "2026-12-14" }]) },
  { freq: "mes", id: "mensal", titulo: "Compromissos do mês", sub: "", itens: [
    ["m5", "Encontro mensal com a Ello e o Val", "Alinhamento do mês com a Ello e com o Val (dono): folhas validadas, resultados da loja e o que a loja não resolveu sozinha.", null, { de: "2026-12-01" }],
    ["m3", "Devolutiva aos setores", "Decisões contadas na daily para cada líder levar à equipe."],
    ["m4", "Roda mensal com a equipe", "O placar da loja e uma ideia da equipe posta em prática."],
    // Substituídos pelo Encontro mensal a partir de dezembro/2026 (continuam visíveis nos meses anteriores).
    ["m1", "Validação com a Ello", "Folhas levadas à validação na 3ª semana do mês.", null, { ate: "2026-12-01" }],
    ["m2", "Encontro com o dono", "Última semana: o que a loja não resolveu sozinha.", null, { ate: "2026-12-01" }]
  ]}
];

// Setores usados nas pendências e nos relatórios, e os fatores (causa) de cada pendência.
const SETORES_PEND = ["Açougue", "Padaria", "Hortifrúti", "Frente de caixa", "Reposição", "Depósito e recebimento", "Loja geral"];
const FATORES = ["Preço e oferta", "Balança", "Temperatura e refrigeração", "Equipamento e manutenção", "Limpeza e organização", "Validade e perdas", "Abastecimento e mix", "Equipe e escala", "Segurança", "Outros"];
// Setor e fator sugeridos para a pendência de cada item (o gerente pode trocar).
const SUGESTAO_ITEM = {
  ab1: ["Loja geral", "Segurança"], ab2: ["Loja geral", "Equipamento e manutenção"], ab3: ["Loja geral", "Equipamento e manutenção"], ab4: ["Loja geral", "Limpeza e organização"],
  ab5: ["Reposição", "Validade e perdas"], ab6: ["Reposição", "Preço e oferta"], ab7: ["Frente de caixa", "Equipamento e manutenção"],
  fa1: ["Reposição", "Preço e oferta"], fa2: ["Frente de caixa", "Preço e oferta"], fa3: ["Reposição", "Preço e oferta"], fa4: ["Reposição", "Preço e oferta"],
  fa5: ["Loja geral", "Balança"], fa6: ["Loja geral", "Temperatura e refrigeração"], fa7: ["Loja geral", "Limpeza e organização"], fa8: ["Frente de caixa", "Equipe e escala"],
  ac1: ["Açougue", "Equipe e escala"], ac2: ["Açougue", "Equipamento e manutenção"], ac3: ["Açougue", "Equipamento e manutenção"], ac4: ["Açougue", "Temperatura e refrigeração"],
  ac5: ["Açougue", "Limpeza e organização"], ac6: ["Açougue", "Abastecimento e mix"], ac7: ["Açougue", "Abastecimento e mix"],
  pd1: ["Padaria", "Equipe e escala"], pd2: ["Padaria", "Equipamento e manutenção"], pd3: ["Padaria", "Temperatura e refrigeração"], pd4: ["Padaria", "Validade e perdas"], pd5: ["Padaria", "Abastecimento e mix"], pd6: ["Padaria", "Limpeza e organização"],
  hf1: ["Hortifrúti", "Validade e perdas"], hf2: ["Hortifrúti", "Abastecimento e mix"], hf3: ["Hortifrúti", "Preço e oferta"], hf4: ["Hortifrúti", "Temperatura e refrigeração"], hf5: ["Hortifrúti", "Balança"], hf6: ["Hortifrúti", "Limpeza e organização"],
  fc1: ["Frente de caixa", "Equipamento e manutenção"], fc2: ["Frente de caixa", "Equipe e escala"], fc3: ["Frente de caixa", "Abastecimento e mix"], fc4: ["Frente de caixa", "Equipe e escala"],
  rp1: ["Reposição", "Abastecimento e mix"], rp2: ["Reposição", "Validade e perdas"], rp3: ["Reposição", "Preço e oferta"], rp4: ["Reposição", "Equipamento e manutenção"],
  dp1: ["Depósito e recebimento", "Validade e perdas"], dp2: ["Depósito e recebimento", "Limpeza e organização"], dp3: ["Depósito e recebimento", "Equipamento e manutenção"], dp4: ["Depósito e recebimento", "Segurança"],
  st_acougue: ["Açougue", "Equipamento e manutenção"], st_padaria: ["Padaria", "Equipamento e manutenção"], st_hortifruti: ["Hortifrúti", "Equipamento e manutenção"],
  st_caixa: ["Frente de caixa", "Equipamento e manutenção"], st_reposicao: ["Reposição", "Equipamento e manutenção"], st_deposito: ["Depósito e recebimento", "Equipamento e manutenção"]
};
const ITENS_FATURAMENTO = ["fa1", "fa2", "fa3", "fa4", "fa5", "fa6", "fa7", "fa8"];

// Guia da rotina: princípios básicos e padrões de setor (aba "Guia").
const GUIA = [
  { titulo: "Princípios básicos da rotina", itens: [
    "A rotina é a mesma todo dia: abrir bem, proteger o faturamento, conduzir o Minuto Central, estar no salão no pico e fechar preparando o dia seguinte.",
    "O que não está registrado não aconteceu. Todo item conferido é marcado como Conforme ou Não conforme, com observação quando precisar.",
    "Não basta marcar Não conforme: todo item não conforme vira pendência, com setor, responsável e prazo.",
    "Preço errado, oferta sem cartaz, balança desregulada e caixa fechado no pico custam dinheiro todos os dias. São as primeiras coisas a conferir.",
    "Na ronda, chegue para ajudar, não para corrigir. O que viu de bom vira exemplo no dia seguinte; o que viu de errado se corrige em particular."
  ]},
  { titulo: "Ordem do dia", itens: [
    "1. Abertura da loja: as 10 etapas antes de abrir a porta.",
    "2. Preço, oferta e faturamento: ofertas sinalizadas, preço certo no caixa e na balança, lote preso, corredores precificados, teste de 1 kg, refrigeração, limpeza e caixas abertos.",
    "3. Minuto Central nos dois turnos, terminando com a conduta do dia.",
    "4. Ronda do pico e registro dos bons exemplos.",
    "5. Fechamento: o caminho reverso da abertura, já preparando a próxima."
  ]},
  { titulo: "Semana e mês", itens: [
    "Semana: a conferência de cada setor com o encarregado (Açougue, Padaria, Hortifrúti, Frente de caixa, Reposição e Depósito e recebimento), a escuta da equipe, as devolutivas e um reconhecimento com nome.",
    "Mês: encontro mensal com a Ello e o Val, devolutiva aos setores e roda mensal com a equipe."
  ]},
  { titulo: "Açougue · itens básicos para funcionar", itens: [
    "Uniformes e higiene: calça, bota, camisa, boné e touca por baixo do boné.",
    "EPIs e utensílios: facas, chaira, pedra de amolar, luvas e avental de malha de aço para a desossa, avental plástico e ganchos menores e maiores.",
    "Máquinas: moedor de carne, máquina de amaciar bifes, serra-fita, embaladora a vácuo, balanças e termômetro para os balcões.",
    "Manutenção e temperatura: balanças calibradas, manutenção preventiva e corretiva e registro diário da temperatura dos balcões.",
    "Limpeza Ecolab: Sanclor (cloro concentrado), Fanclor (cloro diluído com detergente, nas mesas), detergente neutro, Inodor (odores) e Multi Green (inox e alumínio), sempre na diluição do fabricante.",
    "Consumo diário: etiquetas de identificação e preço, filme plástico, bandejas e embalagens a vácuo.",
    "Custos operacionais: manutenção, calibração, utensílios, uniformes, EPIs, limpeza, etiquetas, filme, bandejas e embalagens devem ser contabilizados, porque afetam o resultado do setor."
  ]},
  { titulo: "Açougue · mix e rentabilidade", itens: [
    "Bovina: dianteiro, traseiro e costela ponta de agulha (ou caixaria). Cortes essenciais: coxão mole, coxão duro, patinho, contra-filé, filé-mignon e picanha; para completar, picanha fatiada, ponta de peito e fraldinha.",
    "Suína: carcaça ou caixaria congelada. Costelinha, panceta e pernil; a partir deles, carré, bisteca da copa, toucinho, filé de pernil e filé de lombo.",
    "Frango: resfriado ou congelado. Semana: frango inteiro e coxa com sobrecoxa. Fim de semana: coxinha da asa, tulipinha e asa. Pode incluir coração e outros cortes.",
    "Mix complementar e margem: cortes especiais com código próprio, espetinhos, peças a vácuo, carnes temperadas, linguiças e calabresas, bacon, cortes salgados e linha de peixes.",
    "Estratégia: primeiro garantir o básico de bovina, suína e frango; depois ampliar autosserviço e novos cortes. O objetivo é rentabilidade, não só volume."
  ]}
];

// Referências para a futura nota de cultura (critérios e pesos em validação com Mel).
const CULTURA_REFERENCIAS = [
  "Minuto Central nos dois turnos",
  "Daily dos setores",
  "Escuta da equipe",
  "Devolutiva da daily anterior",
  "Reconhecimento da semana"
];

module.exports = { SETORES_PEND, FATORES, SUGESTAO_ITEM, ITENS_FATURAMENTO, GUIA, CONDUTAS, CONDUTAS_DETALHE, ROTEIRO_MINUTO, MINUTO_NAO_VALE, STATUS_ITEM, NAO_CONFORMES, SETORES, BLOCOS, CULTURA_REFERENCIAS };
