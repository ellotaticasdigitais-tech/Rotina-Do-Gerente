const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");
const { BLOCOS } = require("./conteudo");
const D = require("./datas");

const ARQ = process.env.ROTINA_DB || path.join(__dirname, "..", "dados", "rotina.db");
fs.mkdirSync(path.dirname(ARQ), { recursive: true });
const db = new DatabaseSync(ARQ);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

db.exec(`
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  senha_hash TEXT, perfil TEXT NOT NULL CHECK (perfil IN ('gerente','geral','diretoria','presidencia','rh')),
  loja INTEGER CHECK (loja BETWEEN 1 AND 6), ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL,
  CHECK ((perfil = 'gerente' AND loja IS NOT NULL) OR (perfil <> 'gerente' AND loja IS NULL))
);
CREATE TABLE IF NOT EXISTS convites (
  token_hash TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  tipo TEXT NOT NULL, expira_em TEXT NOT NULL, usado_em TEXT, criado_por INTEGER, criado_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessoes (
  token_hash TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  escopo TEXT NOT NULL, criado_em TEXT NOT NULL, expira_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS itens (
  id TEXT PRIMARY KEY, freq TEXT NOT NULL, bloco_id TEXT NOT NULL, bloco_titulo TEXT NOT NULL, bloco_sub TEXT,
  bloco_ordem INTEGER NOT NULL, bloco_conduta INTEGER NOT NULL DEFAULT 0, ordem INTEGER NOT NULL,
  titulo TEXT NOT NULL, dica TEXT, ref TEXT, vigente_de TEXT NOT NULL, vigente_ate TEXT
);
CREATE TABLE IF NOT EXISTS registros (
  id INTEGER PRIMARY KEY, loja INTEGER NOT NULL, freq TEXT NOT NULL, periodo TEXT NOT NULL, item_id TEXT NOT NULL,
  situacao TEXT NOT NULL CHECK (situacao IN ('conferir','ok','nok','na','p','b')), obs TEXT NOT NULL DEFAULT '',
  item_titulo TEXT NOT NULL, bloco_titulo TEXT NOT NULL, atualizado_por INTEGER, atualizado_em TEXT NOT NULL,
  UNIQUE (loja, freq, periodo, item_id)
);
CREATE INDEX IF NOT EXISTS ix_reg_periodo ON registros (freq, periodo);
CREATE TABLE IF NOT EXISTS registros_hist (
  id INTEGER PRIMARY KEY, registro_id INTEGER NOT NULL, situacao TEXT, obs TEXT, por INTEGER, em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pendencias (
  id INTEGER PRIMARY KEY, loja INTEGER NOT NULL, freq TEXT NOT NULL, periodo TEXT NOT NULL, data_origem TEXT NOT NULL,
  item_id TEXT NOT NULL, item_titulo TEXT NOT NULL, bloco_titulo TEXT NOT NULL,
  descricao TEXT NOT NULL, acao TEXT NOT NULL, responsavel TEXT NOT NULL, prazo TEXT NOT NULL,
  situacao TEXT NOT NULL DEFAULT 'aberta' CHECK (situacao IN ('aberta','resolvida')),
  nao_resolvida_no_dia INTEGER NOT NULL DEFAULT 0, mes_acompanhamento TEXT,
  solucao TEXT, resolvida_em TEXT, resolvida_por INTEGER, criado_por INTEGER NOT NULL, criado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_pend_loja ON pendencias (loja, situacao);
CREATE TABLE IF NOT EXISTS pendencias_hist (
  id INTEGER PRIMARY KEY, pendencia_id INTEGER NOT NULL REFERENCES pendencias(id), tipo TEXT NOT NULL,
  texto TEXT NOT NULL, por INTEGER, em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notificacoes (
  id INTEGER PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), chave TEXT NOT NULL,
  tipo TEXT NOT NULL, titulo TEXT NOT NULL, texto TEXT NOT NULL, link TEXT, pendencia_id INTEGER,
  lida_em TEXT, criado_em TEXT NOT NULL, UNIQUE (usuario_id, chave)
);
CREATE TABLE IF NOT EXISTS anotacoes (
  id INTEGER PRIMARY KEY, loja INTEGER NOT NULL, texto TEXT NOT NULL, autor_id INTEGER NOT NULL, em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS relatos (
  id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, texto TEXT NOT NULL, data TEXT NOT NULL, loja INTEGER,
  autor_id INTEGER NOT NULL, criado_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cultura_config (
  id INTEGER PRIMARY KEY CHECK (id = 1), status TEXT NOT NULL, criterios TEXT NOT NULL DEFAULT '[]', atualizado_em TEXT
);
CREATE TABLE IF NOT EXISTS cultura_notas (
  loja INTEGER NOT NULL, periodo TEXT NOT NULL, nota INTEGER NOT NULL CHECK (nota BETWEEN 0 AND 100),
  detalhe TEXT, por INTEGER, em TEXT NOT NULL, PRIMARY KEY (loja, periodo)
);
CREATE TABLE IF NOT EXISTS auditoria (
  id INTEGER PRIMARY KEY, usuario_id INTEGER, acao TEXT NOT NULL, detalhe TEXT, em TEXT NOT NULL
);
`);

// Migração: bancos criados na versão anterior usavam o status "fora" (agora NOK).
{
  const t = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'registros'").get();
  if (t && t.sql.includes("'fora'")) {
    db.exec(`BEGIN; ALTER TABLE registros RENAME TO registros_v1;
      CREATE TABLE registros (id INTEGER PRIMARY KEY, loja INTEGER NOT NULL, freq TEXT NOT NULL, periodo TEXT NOT NULL, item_id TEXT NOT NULL,
        situacao TEXT NOT NULL CHECK (situacao IN ('conferir','ok','nok','na','p','b')), obs TEXT NOT NULL DEFAULT '',
        item_titulo TEXT NOT NULL, bloco_titulo TEXT NOT NULL, atualizado_por INTEGER, atualizado_em TEXT NOT NULL, UNIQUE (loja, freq, periodo, item_id));
      INSERT INTO registros SELECT id, loja, freq, periodo, item_id, CASE situacao WHEN 'fora' THEN 'nok' ELSE situacao END, obs, item_titulo, bloco_titulo, atualizado_por, atualizado_em FROM registros_v1;
      UPDATE registros_hist SET situacao = 'nok' WHERE situacao = 'fora';
      DROP TABLE registros_v1; CREATE INDEX IF NOT EXISTS ix_reg_periodo ON registros (freq, periodo); COMMIT;`);
  }
}

// Migração: perfis Presidência e RH (dez/2026).
{
  const t = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'usuarios'").get();
  if (t && !t.sql.includes("'rh'")) {
    db.exec(`PRAGMA foreign_keys = OFF; BEGIN;
      CREATE TABLE usuarios_novo (
        id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        senha_hash TEXT, perfil TEXT NOT NULL CHECK (perfil IN ('gerente','geral','diretoria','presidencia','rh')),
        loja INTEGER CHECK (loja BETWEEN 1 AND 6), ativo INTEGER NOT NULL DEFAULT 1,
        criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL,
        CHECK ((perfil = 'gerente' AND loja IS NOT NULL) OR (perfil <> 'gerente' AND loja IS NULL)));
      INSERT INTO usuarios_novo SELECT id, nome, email, senha_hash, perfil, loja, ativo, criado_em, atualizado_em FROM usuarios;
      DROP TABLE usuarios; ALTER TABLE usuarios_novo RENAME TO usuarios; COMMIT; PRAGMA foreign_keys = ON;`);
  }
  const cn = db.prepare("PRAGMA table_info(notificacoes)").all().map(c => c.name);
  if (!cn.includes("popup")) db.exec("ALTER TABLE notificacoes ADD COLUMN popup INTEGER NOT NULL DEFAULT 0");
  if (!cn.includes("popup_visto_em")) db.exec("ALTER TABLE notificacoes ADD COLUMN popup_visto_em TEXT");
}

// Migração: setor e fator das pendências (dez/2026).
{
  const cols = db.prepare("PRAGMA table_info(pendencias)").all().map(c => c.name);
  if (!cols.includes("setor")) db.exec("ALTER TABLE pendencias ADD COLUMN setor TEXT NOT NULL DEFAULT 'Loja geral'");
  if (!cols.includes("fator")) db.exec("ALTER TABLE pendencias ADD COLUMN fator TEXT NOT NULL DEFAULT 'Outros'");
}

/* ---------- senhas e tokens ---------- */
function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const h = crypto.scryptSync(senha, sal, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${sal.toString("hex")}$${h.toString("hex")}`;
}
function confereSenha(senha, guardado) {
  if (!guardado) return false;
  const [, salHex, hHex] = guardado.split("$");
  const h = crypto.scryptSync(senha, Buffer.from(salHex, "hex"), 64, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(h, Buffer.from(hHex, "hex"));
}
const novoToken = () => crypto.randomBytes(32).toString("base64url");
const hashToken = t => crypto.createHash("sha256").update(String(t)).digest("hex");

function tx(fn) {
  db.exec("BEGIN IMMEDIATE");
  try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; }
}

/* ---------- conteúdo inicial ---------- */
function semearItens() {
  // Sincroniza os itens com src/conteudo.js a cada início. Registros antigos guardam o texto da época.
  const ins = db.prepare(`INSERT OR IGNORE INTO itens (id,freq,bloco_id,bloco_titulo,bloco_sub,bloco_ordem,bloco_conduta,ordem,titulo,dica,ref,vigente_de,vigente_ate)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const up = db.prepare(`UPDATE itens SET freq = ?, bloco_id = ?, bloco_conduta = ?, bloco_titulo = ?, bloco_sub = ?, bloco_ordem = ?, ordem = ?, titulo = ?, dica = ?, vigente_de = ?, vigente_ate = ? WHERE id = ?`);
  tx(() => BLOCOS.forEach((b, bi) => b.itens.forEach(([id, t, dica, ref, v = {}], i) => {
    const de = v.de || "2026-01-01", ate = v.ate || null;
    ins.run(id, b.freq, b.id, b.titulo, b.sub || "", bi, b.conduta ? 1 : 0, i, t, dica || "", ref || null, de, ate);
    up.run(b.freq, b.id, b.conduta ? 1 : 0, b.titulo, b.sub || "", bi, i, t, dica || "", de, ate, id);
  })));
  if (!db.prepare("SELECT 1 FROM cultura_config").get())
    db.prepare("INSERT INTO cultura_config (id,status,atualizado_em) VALUES (1,'em_configuracao',?)").run(D.agora());
}

/* ---------- contas e dados de demonstração ---------- */
const SENHA_DEMO = process.env.ROTINA_SENHA_DEMO || "Central@2026";
const CONTAS_DEMO = [
  ...[1, 2, 3, 4, 5, 6].map(n => [`Gerente Loja ${n} (demo)`, `gerente.loja${n}@central.demo`, "gerente", n]),
  ["Hércules (demo)", "hercules@central.demo", "geral", null],
  ...[1, 2, 3, 4].map(n => [`Diretoria ${n} (demo)`, `diretoria${n}@central.demo`, "diretoria", null]),
  ["Presidência (demo)", "presidente@central.demo", "presidencia", null],
  ["RH (demo)", "rh@central.demo", "rh", null]
];

function semearDemo() {
  if (db.prepare("SELECT COUNT(*) n FROM usuarios").get().n) return false;
  const t = D.agora();
  const insU = db.prepare("INSERT INTO usuarios (nome,email,senha_hash,perfil,loja,ativo,criado_em,atualizado_em) VALUES (?,?,?,?,?,1,?,?)");
  const hash = hashSenha(SENHA_DEMO);
  tx(() => CONTAS_DEMO.forEach(([n, e, p, l]) => insU.run(n, e, hash, p, l, t, t)));
  if (process.env.ROTINA_SEM_HISTORICO_DEMO) return true;

  // Histórico fictício das últimas 5 semanas, para os painéis e relatórios terem o que mostrar.
  let s = 20261127; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const itens = db.prepare("SELECT * FROM itens WHERE ref IS NULL").all();
  const ger = Object.fromEntries(db.prepare("SELECT loja,id FROM usuarios WHERE perfil='gerente'").all().map(r => [r.loja, r.id]));
  const insR = db.prepare(`INSERT INTO registros (loja,freq,periodo,item_id,situacao,obs,item_titulo,bloco_titulo,atualizado_por,atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?)`);
  const hj = D.hoje();
  const disciplina = { 1: .95, 2: .88, 3: .7, 4: .9, 5: .55, 6: .8 };
  const obsExemplo = ["Câmara do açougue com temperatura acima do padrão no início do turno.", "Faltou bobina no caixa 3, reposta às 8h10.", "Cartazes da promoção de fim de semana ainda não chegaram.", "Equipe da padaria elogiada por cliente.", "Carrinhos da entrada precisavam de limpeza."];
  tx(() => {
    // Hoje: as Lojas 1, 4 e 6 já fizeram a abertura (para o painel do dia não começar vazio).
    for (const loja of [1, 4, 6]) itens.filter(i => i.bloco_id === "abertura" || i.id === "mc1").forEach(i =>
      insR.run(loja, "dia", hj, i.id, "ok", "", i.titulo, i.bloco_titulo, ger[loja], new Date(Date.now() - 3600e3).toISOString()));
    // Hoje: conferência de preço e faturamento em algumas lojas, com alertas para o painel.
    const fat = { 1: { fa5: ["nok", "Balança 2 da padaria marcou 1,040 kg."] }, 4: { fa2: ["nok", "Oferta do contra-filé passando sem desconto no caixa 3."], fa8: ["nok", "Só 3 caixas abertos às 9h."] },
                  6: { fa1: ["nok", "Faltam splashs de 6 itens da oferta no corredor 4."], fa6: ["nok", "Balcão de frios com 9 °C, técnico acionado."] }, 2: {} };
    for (const [loja, ex] of Object.entries(fat)) itens.filter(i => i.bloco_id === "faturamento").forEach(i => {
      if (Number(loja) === 2 && i.ordem > 3) return;
      const [st, obs] = ex[i.id] || ["ok", i.id === "fa8" ? "5 caixas abertos no pico." : ""];
      insR.run(Number(loja), "dia", hj, i.id, st, obs, i.titulo, i.bloco_titulo, ger[loja], new Date(Date.now() - 2400e3).toISOString());
    });
    for (let back = 35; back >= 1; back--) {
      const dia = D.addDias(hj, -back);
      for (let loja = 1; loja <= 6; loja++) {
        const p = disciplina[loja];
        if (rnd() > p + .08) continue; // dia sem registro
        const quando = `${dia}T${D.pad(10 + Math.floor(rnd() * 10))}:${D.pad(Math.floor(rnd() * 60))}:00.000Z`;
        itens.filter(i => i.freq === "dia" && i.vigente_de <= dia).forEach(i => {
          if (rnd() > p + .1) return;
          const fora = rnd() < .04;
          insR.run(loja, "dia", dia, i.id, fora ? "nok" : "ok", fora || rnd() < .03 ? obsExemplo[Math.floor(rnd() * obsExemplo.length)] : "", i.titulo, i.bloco_titulo, ger[loja], quando);
        });
      }
    }
    // Compromissos de semanas e meses anteriores
    const semanas = new Set(); for (let b = 7; b <= 35; b += 7) semanas.add(D.chaveSemana(D.addDias(hj, -b)));
    for (const sem of semanas) for (let loja = 1; loja <= 6; loja++) itens.filter(i => i.freq === "semana" && i.vigente_de <= D.segundaDaSemanaISO(sem) && (!i.vigente_ate || i.vigente_ate > D.segundaDaSemanaISO(sem))).forEach(i => {
      if (rnd() < disciplina[loja]) insR.run(loja, "semana", sem, i.id, "ok", "", i.titulo, i.bloco_titulo, ger[loja], D.segundaDaSemanaISO(sem) + "T14:00:00.000Z");
    });
    const mesAnt = D.chaveMes(D.addDias(D.chaveMes(hj) + "-01", -1));
    for (let loja = 1; loja <= 6; loja++) itens.filter(i => i.freq === "mes" && i.vigente_de <= mesAnt + "-01" && (!i.vigente_ate || i.vigente_ate > mesAnt + "-01")).forEach(i => {
      if (rnd() < disciplina[loja]) insR.run(loja, "mes", mesAnt, i.id, "ok", "", i.titulo, i.bloco_titulo, ger[loja], mesAnt + "-20T14:00:00.000Z");
    });
  });

  // Pendências de exemplo, incluindo o caso do prompt: falha de equipamento na segunda, resolvida na quarta.
  const seg = D.segunda(hj) === hj ? D.addDias(hj, -7) : D.segunda(hj);
  const qua = D.addDias(seg, 2);
  const insP = db.prepare(`INSERT INTO pendencias (loja,freq,periodo,data_origem,item_id,item_titulo,bloco_titulo,descricao,acao,responsavel,prazo,situacao,solucao,resolvida_em,resolvida_por,criado_por,criado_em,setor,fator)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const herc = db.prepare("SELECT id FROM usuarios WHERE perfil = 'geral'").get()?.id;
  const insH = db.prepare("INSERT INTO pendencias_hist (pendencia_id,tipo,texto,por,em) VALUES (?,?,?,?,?)");
  const reg = db.prepare("INSERT OR REPLACE INTO registros (loja,freq,periodo,item_id,situacao,obs,item_titulo,bloco_titulo,atualizado_por,atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?)");
  const exemplos = [
    [1, seg, "ab3", "Equipamentos", "Abertura da loja", "Balcão refrigerado da padaria não ligou na abertura.", "Chamar a assistência técnica e transferir os produtos para a câmara.", "Fiscal da padaria", D.addDias(seg, 2), qua + "T16:40:00.000Z", "Técnico trocou o relé do compressor. Balcão funcionando e temperatura conferida.", "Padaria", "Temperatura e refrigeração", "Prioridade: transferir os produtos já. Autorizo o chamado da assistência; me avise o horário da visita."],
    [2, D.addDias(hj, -1), "ab6", "Preços e comunicação", "Abertura da loja", "Etiquetas de hortifrúti divergentes do sistema em 12 produtos.", "Reimprimir etiquetas e conferir com o sistema.", "Líder de reposição", D.addDias(hj, 1), null, null, "Hortifrúti", "Preço e oferta", null],
    [3, D.addDias(hj, -5), "ab1", "Entrada segura", "Abertura da loja", "Extintor do depósito com a validade vencida.", "Solicitar recarga ao fornecedor e colocar extintor reserva.", "Gerente da loja", D.addDias(hj, -2), null, null, "Depósito e recebimento", "Segurança", "Pegar o extintor reserva da Loja 1 hoje e mandar recarregar o vencido."],
    [5, D.addDias(hj, -3), "fe1", "Operação conferida antes de encerrar", "Fechamento", "Porta da câmara fria do açougue não veda completamente.", "Abrir chamado de manutenção e registrar temperatura a cada 2 horas.", "Líder do açougue", D.addDias(hj, -1), null, null, "Açougue", "Temperatura e refrigeração", null],
    [6, D.addDias(hj, -2), "ab4", "Limpeza", "Abertura da loja", "Banheiro de clientes sem reposição de papel.", "Ajustar escala da limpeza para o primeiro horário.", "Encarregada da limpeza", D.addDias(hj, 3), null, null, "Loja geral", "Limpeza e organização", null]
  ];
  tx(() => exemplos.forEach(([loja, origem, item, it, bl, desc, acao, resp, prazo, resolvida, sol, setor, fator, resposta]) => {
    const criado = origem + "T11:20:00.000Z";
    const r = insP.run(loja, "dia", origem, origem, item, it, bl, desc, acao, resp, prazo, resolvida ? "resolvida" : "aberta", sol, resolvida, resolvida ? ger[loja] : null, ger[loja], criado, setor, fator);
    const id = Number(r.lastInsertRowid);
    insH.run(id, "criada", "Pendência registrada no checklist.", ger[loja], criado);
    if (resposta && herc) insH.run(id, "resposta_hercules", resposta, herc, origem + "T13:05:00.000Z");
    if (resolvida) insH.run(id, "resolvida", `Resolvida: ${sol}`, ger[loja], resolvida);
    reg.run(loja, "dia", origem, item, "nok", desc, it, bl, ger[loja], criado);
  }));
  return true;
}

function registrarAuditoria(usuarioId, acao, detalhe) {
  db.prepare("INSERT INTO auditoria (usuario_id,acao,detalhe,em) VALUES (?,?,?,?)").run(usuarioId ?? null, acao, detalhe ? JSON.stringify(detalhe) : null, D.agora());
}

semearItens();

module.exports = { db, tx, hashSenha, confereSenha, novoToken, hashToken, semearDemo, registrarAuditoria, SENHA_DEMO, CONTAS_DEMO };
