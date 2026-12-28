const path = require("path");
const express = require("express");
const { db, tx, hashSenha, confereSenha, novoToken, hashToken, semearDemo, registrarAuditoria } = require("./db");
const { SETORES_PEND, FATORES, SUGESTAO_ITEM, ITENS_FATURAMENTO, GUIA, CONDUTAS, CONDUTAS_DETALHE, ROTEIRO_MINUTO, MINUTO_NAO_VALE, STATUS_ITEM, NAO_CONFORMES, CULTURA_REFERENCIAS } = require("./conteudo");
const D = require("./datas");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);
// Corpo JSON pequeno em geral; maior só onde há anexos (ideias e comunicados).
const jsonPequeno = express.json({ limit: "64kb" }), jsonGrande = express.json({ limit: "30mb" });
app.use((req, res, next) => (/^\/api\/(ideias|comunicados)/.test(req.path) ? jsonGrande : jsonPequeno)(req, res, next));

const LOJAS = [1, 2, 3, 4, 5, 6];
const ADMIN = ["geral", "diretoria", "presidencia"];
const DIRETORIA = ["diretoria", "presidencia"]; // Presidência tem as mesmas permissões da diretoria
const ANOTACOES_LOJAS = [6]; // anotações de Hércules: por enquanto só na Loja 6
const COOKIE = "rg_sessao";
const SESSAO_DIAS = 30;

/* ---------- erros e utilidades ---------- */
class Erro extends Error { constructor(status, msg, codigo) { super(msg); this.status = status; this.codigo = codigo; } }
const proibido = (m = "Seu perfil não tem acesso a este conteúdo.") => new Erro(403, m, "proibido");
const invalido = m => new Erro(400, m, "invalido");
const naoEncontrado = (m = "Registro não encontrado.") => new Erro(404, m, "nao_encontrado");
const rota = fn => (req, res, next) => { try { const r = fn(req, res); if (r !== undefined) res.json(r); } catch (e) { next(e); } };
const txt = (v, max = 2000) => String(v ?? "").trim().slice(0, max);
const lojaNum = v => { const n = Number(v); if (!LOJAS.includes(n)) throw invalido("Loja inválida."); return n; };
const ehAdmin = u => ADMIN.includes(u.perfil);
function podeVerLoja(u, loja) { if (u.perfil === "gerente" ? u.loja !== loja : !ehAdmin(u)) throw proibido("Você só pode acessar os dados da sua loja."); }
const nomes = () => Object.fromEntries(db.prepare("SELECT id, nome FROM usuarios").all().map(r => [r.id, r.nome]));

/* ---------- segurança básica ---------- */
app.use((req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY",
    "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'" });
  next();
});
// Toda alteração exige o cabeçalho enviado pelo app (proteção simples contra CSRF, junto com SameSite).
app.use("/api", (req, res, next) => {
  if (req.method !== "GET" && req.get("X-Rotina") !== "1") return res.status(403).json({ erro: "Requisição recusada." });
  next();
});

function lerCookie(req, nome) {
  const c = req.headers.cookie || ""; const m = c.split(/;\s*/).find(p => p.startsWith(nome + "="));
  return m ? decodeURIComponent(m.slice(nome.length + 1)) : null;
}
app.use("/api", (req, res, next) => {
  const t = lerCookie(req, COOKIE);
  if (t) {
    const s = db.prepare(`SELECT s.escopo, u.id, u.nome, u.email, u.perfil, u.loja FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.token_hash = ? AND s.expira_em > ? AND u.ativo = 1`).get(hashToken(t), D.agora());
    if (s) req.usuario = s;
  }
  next();
});
const logado = (req, res, next) => req.usuario ? next() : res.status(401).json({ erro: "Sua sessão expirou. Entre novamente.", codigo: "sessao" });
const perfis = (...p) => (req, res, next) => p.includes(req.usuario.perfil) ? next() : res.status(403).json({ erro: "Seu perfil não tem acesso a este conteúdo.", codigo: "proibido" });

const publico = u => ({ id: u.id, nome: u.nome, email: u.email, perfil: u.perfil, loja: u.loja, escopo: u.escopo });

/* ---------- login ---------- */
const tentativas = new Map();
function limitarTentativas(chave) {
  const agora = Date.now(), lista = (tentativas.get(chave) || []).filter(t => agora - t < 15 * 60000);
  if (lista.length >= 8) throw new Erro(429, "Muitas tentativas. Aguarde 15 minutos e tente de novo.");
  lista.push(agora); tentativas.set(chave, lista);
}

app.post("/api/login", rota((req, res) => {
  const email = txt(req.body.email, 200).toLowerCase(), senha = String(req.body.senha || ""), escopo = String(req.body.escopo || "");
  if (!email || !senha || !escopo) throw invalido("Preencha a loja, o e-mail e a senha.");
  if (escopo !== "geral" && !LOJAS.map(String).includes(escopo)) throw invalido("Escolha uma loja ou a visão geral.");
  limitarTentativas(req.ip + "|" + email);
  const u = db.prepare("SELECT * FROM usuarios WHERE email = ? AND ativo = 1").get(email);
  if (!u || !confereSenha(senha, u.senha_hash)) { registrarAuditoria(u?.id, "login_falhou", { email }); throw new Erro(401, "E-mail ou senha incorretos."); }
  if (u.perfil === "gerente" && escopo !== String(u.loja)) {
    registrarAuditoria(u.id, "login_loja_recusada", { escopo });
    throw new Erro(403, `Esta conta está vinculada à Loja ${u.loja}. Selecione Loja ${u.loja} para entrar.`, "escopo");
  }
  tentativas.delete(req.ip + "|" + email);
  const token = novoToken(), exp = new Date(Date.now() + SESSAO_DIAS * 864e5).toISOString();
  db.prepare("INSERT INTO sessoes (token_hash,usuario_id,escopo,criado_em,expira_em) VALUES (?,?,?,?,?)").run(hashToken(token), u.id, escopo, D.agora(), exp);
  db.prepare("DELETE FROM sessoes WHERE expira_em < ?").run(D.agora());
  registrarAuditoria(u.id, "login", { escopo });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.COOKIE_SECURE === "1", maxAge: SESSAO_DIAS * 864e5, path: "/" });
  return { usuario: publico({ ...u, escopo }) };
}));

app.post("/api/logout", rota((req, res) => {
  const t = lerCookie(req, COOKIE); if (t) db.prepare("DELETE FROM sessoes WHERE token_hash = ?").run(hashToken(t));
  res.clearCookie(COOKIE, { path: "/" }); return { ok: true };
}));

/* ---------- convites e senha ---------- */
function criarConvite(usuarioId, tipo, porId) {
  const token = novoToken();
  db.prepare("UPDATE convites SET usado_em = ? WHERE usuario_id = ? AND usado_em IS NULL").run(D.agora(), usuarioId);
  db.prepare("INSERT INTO convites (token_hash,usuario_id,tipo,expira_em,criado_por,criado_em) VALUES (?,?,?,?,?,?)")
    .run(hashToken(token), usuarioId, tipo, new Date(Date.now() + 72 * 3600e3).toISOString(), porId ?? null, D.agora());
  return { token, link: `/#/convite/${token}`, expira: "72 horas" };
}
function lerConvite(token) {
  const c = db.prepare(`SELECT c.*, u.nome, u.email, u.ativo FROM convites c JOIN usuarios u ON u.id = c.usuario_id WHERE c.token_hash = ?`).get(hashToken(token));
  if (!c || c.usado_em || c.expira_em < D.agora() || !c.ativo) throw new Erro(410, "Este link expirou ou já foi usado. Peça um novo convite à diretoria.");
  return c;
}
app.get("/api/convites/:token", rota(req => { const c = lerConvite(req.params.token); return { nome: c.nome, email: c.email, tipo: c.tipo }; }));
app.post("/api/convites/:token", rota(req => {
  const c = lerConvite(req.params.token), senha = String(req.body.senha || "");
  if (senha.length < 8 || !/[A-Za-z]/.test(senha) || !/\d/.test(senha)) throw invalido("A senha precisa ter ao menos 8 caracteres, com letras e números.");
  tx(() => {
    db.prepare("UPDATE usuarios SET senha_hash = ?, atualizado_em = ? WHERE id = ?").run(hashSenha(senha), D.agora(), c.usuario_id);
    db.prepare("UPDATE convites SET usado_em = ? WHERE token_hash = ?").run(D.agora(), c.token_hash);
    db.prepare("DELETE FROM sessoes WHERE usuario_id = ?").run(c.usuario_id);
  });
  registrarAuditoria(c.usuario_id, "senha_definida", { tipo: c.tipo });
  return { ok: true };
}));
// Sem canal de e-mail na 1ª versão: o pedido vira notificação para a diretoria, que reenvia o link.
app.post("/api/senha/esqueci", rota(req => {
  const email = txt(req.body.email, 200).toLowerCase();
  const u = email && db.prepare("SELECT id, nome, email FROM usuarios WHERE email = ? AND ativo = 1").get(email);
  if (u) {
    const t = D.agora();
    db.prepare("SELECT id FROM usuarios WHERE perfil IN ('diretoria','presidencia') AND ativo = 1").all().forEach(d =>
      db.prepare(`INSERT OR IGNORE INTO notificacoes (usuario_id,chave,tipo,titulo,texto,link,criado_em) VALUES (?,?,?,?,?,?,?)`)
        .run(d.id, `senha:${u.id}:${D.hoje()}`, "senha", "Pedido de nova senha", `${u.nome} (${u.email}) pediu para redefinir a senha.`, `#/usuarios?u=${u.id}`, t));
    registrarAuditoria(u.id, "senha_pedido", null);
  }
  return { ok: true, mensagem: "Pedido registrado. A diretoria vai enviar um link para você definir uma nova senha." };
}));

// Em demonstração, a tela de login lista as contas fictícias. Desligue com ROTINA_DEMO=0 na implantação.
app.get("/api/publico", rota(() => {
  if (process.env.ROTINA_DEMO === "0") return { demo: false };
  const { CONTAS_DEMO, SENHA_DEMO } = require("./db");
  return { demo: true, senha: SENHA_DEMO, contas: CONTAS_DEMO.map(([nome, email, perfil, loja]) => ({ nome, email, perfil, loja })) };
}));

/* ---------- sessão e configuração ---------- */
app.use("/api", (req, res, next) => (["/login", "/logout", "/senha/esqueci", "/publico"].includes(req.path) || req.path.startsWith("/convites/")) ? next() : logado(req, res, next));

app.get("/api/me", rota(req => ({ usuario: publico(req.usuario), hoje: D.hoje(), naoLidas: db.prepare("SELECT COUNT(*) n FROM notificacoes WHERE usuario_id = ? AND lida_em IS NULL").get(req.usuario.id).n })));
app.get("/api/config", rota(() => ({ hoje: D.hoje(), condutas: CONDUTAS, lojas: LOJAS, anotacoesLojas: ANOTACOES_LOJAS, cultura: culturaConfig(), culturaReferencias: CULTURA_REFERENCIAS, condutasDetalhe: CONDUTAS_DETALHE, roteiroMinuto: ROTEIRO_MINUTO, minutoNaoVale: MINUTO_NAO_VALE, statusItem: STATUS_ITEM, naoConformes: NAO_CONFORMES, setores: SETORES_PEND, fatores: FATORES, sugestaoItem: SUGESTAO_ITEM, itensFaturamento: ITENS_FATURAMENTO, guia: GUIA })));

/* ---------- itens e checklists ---------- */
function itensDoPeriodo(freq, periodo) {
  const ref = D.inicioPeriodo(freq, periodo);
  return db.prepare(`SELECT * FROM itens WHERE freq = ? AND vigente_de <= ? AND (vigente_ate IS NULL OR vigente_ate > ?) ORDER BY bloco_ordem, ordem`).all(freq, ref, ref);
}
const cacheItens = new Map();
function estruturaDia(dia) { // itens contáveis e mapa de blocos de um dia (com cache por data)
  if (cacheItens.has(dia)) return cacheItens.get(dia);
  const itens = itensDoPeriodo("dia", dia), blocos = {};
  itens.forEach(i => { (blocos[i.bloco_id] = blocos[i.bloco_id] || { titulo: i.bloco_titulo, ids: [] }).ids.push(i.ref || i.id); });
  const r = { contaveis: itens.filter(i => !i.ref).map(i => i.id), blocos };
  if (cacheItens.size > 2000) cacheItens.clear();
  cacheItens.set(dia, r); return r;
}
function editabilidade(u, loja, freq, periodo) {
  const atual = D.periodoDe(freq, D.hoje());
  if (u.perfil !== "gerente") return { editavel: false, motivo: "Modo de consulta: apenas o gerente da loja preenche o checklist." };
  if (u.loja !== loja) return { editavel: false, motivo: "Você só pode preencher o checklist da sua loja." };
  if (periodo > atual) return { editavel: false, motivo: freq === "dia" ? "Esta data ainda não chegou. O checklist abre para preenchimento no próprio dia." : "Este período ainda não começou." };
  if (periodo < atual) return { editavel: false, motivo: freq === "dia" ? "Dia anterior em modo de consulta. Para resolver uma pendência, use a aba Pendências." : "Período encerrado, em modo de consulta." };
  return { editavel: true, motivo: "" };
}

app.get("/api/checklist", rota(req => {
  const u = req.usuario, loja = lojaNum(req.query.loja), freq = String(req.query.freq || "dia");
  const periodo = String(req.query.periodo || D.periodoDe(freq, D.hoje()));
  if (!D.periodoValido(freq, periodo)) throw invalido("Período inválido.");
  podeVerLoja(u, loja);
  const itens = itensDoPeriodo(freq, periodo);
  const regs = db.prepare("SELECT * FROM registros WHERE loja = ? AND freq = ? AND periodo = ?").all(loja, freq, periodo);
  const nm = nomes(), registros = {};
  regs.forEach(r => registros[r.item_id] = { situacao: r.situacao, obs: r.obs, por: nm[r.atualizado_por] || "—", em: r.atualizado_em, item_titulo: r.item_titulo, bloco_titulo: r.bloco_titulo });
  const blocos = [];
  itens.forEach(i => {
    let b = blocos.find(x => x.id === i.bloco_id);
    if (!b) blocos.push(b = { id: i.bloco_id, titulo: i.bloco_titulo, sub: i.bloco_sub, conduta: !!i.bloco_conduta, itens: [] });
    b.itens.push({ id: i.id, reg: i.ref || i.id, titulo: i.titulo, dica: i.dica, compartilhado: !!i.ref || itens.some(o => o.ref === i.id) });
  });
  // Itens que saíram do checklist depois do registro continuam visíveis com o texto da época.
  const ativos = new Set(itens.map(i => i.id)), antigos = regs.filter(r => !ativos.has(r.item_id));
  if (antigos.length) blocos.push({ id: "_antigos", titulo: "Itens que não estão mais no checklist", sub: "Texto preservado como estava na data do registro", itens: antigos.map(r => ({ id: r.item_id, reg: r.item_id, titulo: r.item_titulo, dica: r.bloco_titulo, antigo: true })) });
  const contaveis = itens.filter(i => !i.ref).map(i => i.id);
  const feitos = contaveis.filter(k => registros[k] && registros[k].situacao !== "conferir").length;
  const pend = db.prepare("SELECT * FROM pendencias WHERE loja = ? AND freq = ? AND periodo = ? ORDER BY id").all(loja, freq, periodo).map(p => pendenciaPublica(p, nm));
  return { loja, freq, periodo, hoje: D.hoje(), ...editabilidade(u, loja, freq, periodo), blocos, registros, total: contaveis.length, feitos,
    fora: contaveis.filter(k => registros[k] && NAO_CONFORMES.includes(registros[k].situacao)).length, pendencias: pend };
}));

app.put("/api/registros", rota(req => {
  const u = req.usuario, loja = lojaNum(req.body.loja), freq = String(req.body.freq || ""), periodo = String(req.body.periodo || "");
  if (!["dia", "semana", "mes"].includes(freq) || !D.periodoValido(freq, periodo)) throw invalido("Período inválido.");
  const ed = editabilidade(u, loja, freq, periodo); if (!ed.editavel) throw proibido(ed.motivo);
  const item = itensDoPeriodo(freq, periodo).find(i => i.id === req.body.item_id); if (!item) throw invalido("Item não encontrado neste checklist.");
  const alvo = item.ref ? db.prepare("SELECT * FROM itens WHERE id = ?").get(item.ref) : item;
  const atual = db.prepare("SELECT * FROM registros WHERE loja = ? AND freq = ? AND periodo = ? AND item_id = ?").get(loja, freq, periodo, alvo.id);
  const situacao = req.body.situacao !== undefined ? String(req.body.situacao) : (atual?.situacao || "conferir");
  if (!["conferir", ...Object.keys(STATUS_ITEM)].includes(situacao)) throw invalido("Situação inválida.");
  if (alvo.id === "ab9" && situacao === "ok" && freq === "dia") { // Liberação: nenhuma etapa marcada como B
    const bloq = db.prepare("SELECT item_titulo FROM registros WHERE loja = ? AND freq = 'dia' AND periodo = ? AND situacao = 'b'").all(loja, periodo);
    if (bloq.length) throw invalido(`A loja não pode ser liberada: etapa bloqueada (B) em ${bloq.map(b => b.item_titulo).join(", ")}.`);
  }
  const obs = req.body.obs !== undefined ? txt(req.body.obs, 1000) : (atual?.obs || "");
  const t = D.agora();
  tx(() => {
    db.prepare(`INSERT INTO registros (loja,freq,periodo,item_id,situacao,obs,item_titulo,bloco_titulo,atualizado_por,atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT (loja,freq,periodo,item_id) DO UPDATE SET situacao = excluded.situacao, obs = excluded.obs, atualizado_por = excluded.atualizado_por, atualizado_em = excluded.atualizado_em`)
      .run(loja, freq, periodo, alvo.id, situacao, obs, alvo.titulo, alvo.bloco_titulo, u.id, t);
    const r = db.prepare("SELECT id FROM registros WHERE loja = ? AND freq = ? AND periodo = ? AND item_id = ?").get(loja, freq, periodo, alvo.id);
    db.prepare("INSERT INTO registros_hist (registro_id,situacao,obs,por,em) VALUES (?,?,?,?,?)").run(r.id, situacao, obs, u.id, t);
  });
  return { ok: true, item_id: alvo.id, registro: { situacao, obs, por: u.nome, em: t } };
}));

/* ---------- progresso por dia (faixa da semana, calendário, painel, relatórios) ---------- */
function progressoDias(lojas, inicio, fim) {
  const hj = D.hoje(), out = {};
  const regs = db.prepare(`SELECT loja, periodo, item_id, situacao, obs FROM registros WHERE freq = 'dia' AND periodo BETWEEN ? AND ? AND loja IN (${lojas.map(() => "?").join(",")})`).all(inicio, fim, ...lojas);
  const por = {}; regs.forEach(r => ((por[r.loja + "|" + r.periodo] = por[r.loja + "|" + r.periodo] || {})[r.item_id] = r));
  for (const loja of lojas) {
    out[loja] = [];
    for (let d = inicio; d <= fim; d = D.addDias(d, 1)) {
      const e = estruturaDia(d), m = por[loja + "|" + d] || {};
      const feito = k => m[k] && m[k].situacao !== "conferir";
      const feitos = e.contaveis.filter(feito).length, total = e.contaveis.length;
      const blocos = {}; for (const [id, b] of Object.entries(e.blocos)) blocos[id] = { feitos: b.ids.filter(feito).length, total: b.ids.length };
      const status = d > hj ? "futuro" : !Object.keys(m).length ? "sem" : feitos >= total ? "concluido" : "incompleto";
      out[loja].push({ dia: d, feitos, total, pct: total ? Math.round(feitos / total * 100) : 0, status, hoje: d === hj, blocos,
        fora: e.contaveis.filter(k => m[k] && NAO_CONFORMES.includes(m[k].situacao)).length, obs: Object.values(m).filter(r => r.obs).length });
    }
  }
  return out;
}
app.get("/api/dias", rota(req => {
  const loja = lojaNum(req.query.loja), inicio = String(req.query.inicio || ""), fim = String(req.query.fim || "");
  if (!D.reDia.test(inicio) || !D.reDia.test(fim) || fim < inicio || D.addDias(inicio, 400) < fim) throw invalido("Intervalo inválido.");
  podeVerLoja(req.usuario, loja);
  return { hoje: D.hoje(), dias: progressoDias([loja], inicio, fim)[loja] };
}));

/* ---------- pendências ---------- */
const situacaoEfetiva = p => p.situacao === "resolvida" ? "resolvida" : p.prazo < D.hoje() ? "atrasada" : "aberta";
function respostasMap(ids) {
  const m = {}; if (ids && !ids.length) return m;
  db.prepare(`SELECT pendencia_id, COUNT(*) n, MIN(em) primeira, MAX(em) ultima FROM pendencias_hist WHERE tipo = 'resposta_hercules' ${ids ? `AND pendencia_id IN (${ids.map(() => "?").join(",")})` : ""} GROUP BY pendencia_id`)
    .all(...(ids || [])).forEach(r => m[r.pendencia_id] = r);
  return m;
}
function pendenciaPublica(p, nm = nomes(), rmap) {
  const r = (rmap || respostasMap([p.id]))[p.id] || { n: 0 };
  const horas = r.primeira ? Math.max(0, Math.round((new Date(r.primeira) - new Date(p.criado_em)) / 36e5)) : null;
  return { ...p, respostas_hercules: r.n, primeira_resposta: r.primeira || null, ultima_resposta: r.ultima || null, horas_ate_resposta: horas,
    aguardando_hercules: !r.n && p.situacao === "aberta", situacao_efetiva: situacaoEfetiva(p), nao_resolvida_no_dia: !!p.nao_resolvida_no_dia, criado_por_nome: nm[p.criado_por] || "—", resolvida_por_nome: p.resolvida_por ? nm[p.resolvida_por] : null,
    resolvida_dia: p.resolvida_em ? D.diaSP(p.resolvida_em) : null, resolvida_hora: p.resolvida_em ? D.horaSP(p.resolvida_em) : null };
}
function lerPendencia(u, id) {
  const p = db.prepare("SELECT * FROM pendencias WHERE id = ?").get(Number(id)); if (!p) throw naoEncontrado("Pendência não encontrada.");
  podeVerLoja(u, p.loja); return p;
}
function histPend(id, tipo, texto, por, em = D.agora()) { db.prepare("INSERT INTO pendencias_hist (pendencia_id,tipo,texto,por,em) VALUES (?,?,?,?,?)").run(id, tipo, texto, por ?? null, em); }
const dataBR = k => k ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : "";

// Rotinas automáticas: encerramento do dia e vencimento de prazo. Rodam a cada minuto e antes das consultas.
function rodarRotinas() {
  const hj = D.hoje(), t = D.agora();
  const candidatas = db.prepare("SELECT * FROM pendencias WHERE nao_resolvida_no_dia = 0 AND data_origem < ?").all(hj);
  for (const p of candidatas) {
    if (p.situacao === "resolvida" && D.diaSP(p.resolvida_em) <= p.data_origem) continue;
    tx(() => {
      db.prepare("UPDATE pendencias SET nao_resolvida_no_dia = 1, mes_acompanhamento = ? WHERE id = ?").run(D.chaveMes(p.data_origem), p.id);
      histPend(p.id, "nao_resolvida_no_dia", `Não resolvida no dia de origem (${dataBR(p.data_origem)}). Incluída no acompanhamento do mês.`, null, p.situacao === "resolvida" ? p.resolvida_em : t);
    });
  }
  try { lembretesAgenda(); } catch (e) { console.error("lembretes", e); }
  const vencidas = db.prepare("SELECT * FROM pendencias WHERE situacao = 'aberta' AND prazo < ?").all(hj);
  if (!vencidas.length) return;
  const gestores = db.prepare("SELECT id FROM usuarios WHERE perfil IN ('geral','diretoria','presidencia') AND ativo = 1").all();
  const ins = db.prepare(`INSERT OR IGNORE INTO notificacoes (usuario_id,chave,tipo,titulo,texto,link,pendencia_id,criado_em) VALUES (?,?,?,?,?,?,?,?)`);
  for (const p of vencidas) {
    const chave = `vencida:${p.id}:${p.prazo}`; // um aviso por pendência e por prazo
    tx(() => {
      let novas = 0;
      gestores.forEach(g => { novas += Number(ins.run(g.id, chave, "vencida", `Loja ${p.loja}: prazo vencido`, `${p.descricao} — prazo ${dataBR(p.prazo)}.`, `#/pendencia/${p.id}`, p.id, t).changes); });
      if (novas && !db.prepare("SELECT 1 FROM pendencias_hist WHERE pendencia_id = ? AND tipo = 'vencida' AND texto LIKE ?").get(p.id, `%${dataBR(p.prazo)}%`))
        histPend(p.id, "vencida", `Prazo de ${dataBR(p.prazo)} vencido. Hércules e diretoria notificados.`, null, t);
    });
  }
}
setInterval(() => { try { rodarRotinas(); } catch (e) { console.error("rotinas", e); } }, 60000).unref();
let lembretesAgenda = () => {}; // definido pelos módulos; roda junto das rotinas

app.get("/api/pendencias", rota(req => {
  rodarRotinas();
  const u = req.usuario, w = [], a = [];
  if (u.perfil === "gerente") { w.push("loja = ?"); a.push(u.loja); if (req.query.loja && Number(req.query.loja) !== u.loja) throw proibido("Você só pode acessar os dados da sua loja."); }
  else if (req.query.loja) { w.push("loja = ?"); a.push(lojaNum(req.query.loja)); }
  if (req.query.inicio && D.reDia.test(req.query.inicio)) { w.push("data_origem >= ?"); a.push(req.query.inicio); }
  if (req.query.fim && D.reDia.test(req.query.fim)) { w.push("data_origem <= ?"); a.push(req.query.fim); }
  if (req.query.responsavel) { w.push("responsavel LIKE ?"); a.push(`%${txt(req.query.responsavel, 80)}%`); }
  if (req.query.mes && D.reMes.test(req.query.mes)) { // acompanhamento do mês: criadas no mês, abertas que atravessam o mês ou resolvidas nele
    const ini = req.query.mes + "-01", fim = D.diasDoMes(req.query.mes).at(-1);
    w.push("((data_origem BETWEEN ? AND ?) OR (situacao = 'aberta' AND data_origem <= ?) OR (situacao = 'resolvida' AND substr(resolvida_em,1,7) = ?))"); a.push(ini, fim, fim, req.query.mes);
  }
  if (req.query.mensal === "1") w.push("nao_resolvida_no_dia = 1");
  if (req.query.setor && SETORES_PEND.includes(req.query.setor)) { w.push("setor = ?"); a.push(req.query.setor); }
  if (req.query.fator && FATORES.includes(req.query.fator)) { w.push("fator = ?"); a.push(req.query.fator); }
  const nm = nomes(), rmap = respostasMap();
  let lista = db.prepare(`SELECT * FROM pendencias ${w.length ? "WHERE " + w.join(" AND ") : ""} ORDER BY (situacao = 'resolvida'), prazo, id DESC`).all(...a).map(p => pendenciaPublica(p, nm, rmap));
  const semResposta = lista.filter(p => p.aguardando_hercules).length;
  if (req.query.semResposta === "1") lista = lista.filter(p => p.aguardando_hercules);
  const contagem = { aberta: 0, atrasada: 0, resolvida: 0 }; lista.forEach(p => contagem[p.situacao_efetiva]++);
  const s = req.query.situacao;
  if (s === "aberta") lista = lista.filter(p => p.situacao === "aberta"); // "Em aberto" inclui as atrasadas
  else if (["atrasada", "resolvida"].includes(s)) lista = lista.filter(p => p.situacao_efetiva === s);
  return { hoje: D.hoje(), contagem, semResposta, pendencias: lista };
}));

app.get("/api/pendencias/:id", rota(req => {
  rodarRotinas();
  const p = lerPendencia(req.usuario, req.params.id), nm = nomes();
  const hist = db.prepare("SELECT * FROM pendencias_hist WHERE pendencia_id = ? ORDER BY em, id").all(p.id).map(h => ({ ...h, por_nome: h.por ? nm[h.por] : "Sistema" }));
  return { pendencia: pendenciaPublica(p, nm), historico: hist, podeEditar: req.usuario.perfil === "gerente" && req.usuario.loja === p.loja,
    podeResponder: req.usuario.perfil === "geral", setores: SETORES_PEND, fatores: FATORES };
}));

app.post("/api/pendencias", rota(req => {
  const u = req.usuario, loja = lojaNum(req.body.loja), freq = String(req.body.freq || "dia"), periodo = String(req.body.periodo || "");
  if (u.perfil !== "gerente" || u.loja !== loja) throw proibido("Somente o gerente da loja registra pendências.");
  if (!D.periodoValido(freq, periodo)) throw invalido("Período inválido.");
  const ed = editabilidade(u, loja, freq, periodo); if (!ed.editavel) throw proibido("Pendências são registradas no checklist do período atual.");
  const item = itensDoPeriodo(freq, periodo).find(i => i.id === req.body.item_id); if (!item) throw invalido("Item não encontrado.");
  const alvo = item.ref ? db.prepare("SELECT * FROM itens WHERE id = ?").get(item.ref) : item;
  const descricao = txt(req.body.descricao), acao = txt(req.body.acao), responsavel = txt(req.body.responsavel, 120), prazo = String(req.body.prazo || "");
  if (!descricao || !acao || !responsavel) throw invalido("Preencha o problema, a ação necessária e o responsável.");
  if (!D.reDia.test(prazo) || prazo < D.hoje()) throw invalido("Informe um prazo a partir de hoje.");
  const sug = SUGESTAO_ITEM[alvo.id] || ["Loja geral", "Outros"];
  const setor = SETORES_PEND.includes(req.body.setor) ? req.body.setor : sug[0], fator = FATORES.includes(req.body.fator) ? req.body.fator : sug[1];
  const t = D.agora();
  const id = tx(() => {
    const r = db.prepare(`INSERT INTO pendencias (loja,freq,periodo,data_origem,item_id,item_titulo,bloco_titulo,descricao,acao,responsavel,prazo,criado_por,criado_em,setor,fator) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(loja, freq, periodo, D.hoje(), alvo.id, alvo.titulo, item.bloco_titulo, descricao, acao, responsavel, prazo, u.id, t, setor, fator);
    const id = Number(r.lastInsertRowid);
    histPend(id, "criada", `Pendência registrada no item “${alvo.titulo}”. Setor: ${setor}. Fator: ${fator}. Responsável: ${responsavel}. Prazo: ${dataBR(prazo)}.`, u.id, t);
    db.prepare("SELECT id FROM usuarios WHERE perfil = 'geral' AND ativo = 1").all().forEach(g => db.prepare(`INSERT OR IGNORE INTO notificacoes (usuario_id,chave,tipo,titulo,texto,link,pendencia_id,criado_em) VALUES (?,?,?,?,?,?,?,?)`)
      .run(g.id, `nova:${id}`, "nova", `Loja ${loja}: nova demanda para responder`, `${setor} · ${descricao}`, `#/pendencia/${id}`, id, t));
    const reg = db.prepare("SELECT id, situacao FROM registros WHERE loja = ? AND freq = ? AND periodo = ? AND item_id = ?").get(loja, freq, periodo, alvo.id);
    if (!reg || !NAO_CONFORMES.includes(reg.situacao)) {
      db.prepare(`INSERT INTO registros (loja,freq,periodo,item_id,situacao,obs,item_titulo,bloco_titulo,atualizado_por,atualizado_em) VALUES (?,?,?,?,'nok','',?,?,?,?)
        ON CONFLICT (loja,freq,periodo,item_id) DO UPDATE SET situacao = 'nok', atualizado_por = excluded.atualizado_por, atualizado_em = excluded.atualizado_em`).run(loja, freq, periodo, alvo.id, alvo.titulo, alvo.bloco_titulo, u.id, t);
    }
    return id;
  });
  return { ok: true, id };
}));

// Resposta do Hércules: direcionamento escrito, com data, hora e prazo combinado. Fica no histórico para a diretoria.
app.post("/api/pendencias/:id/resposta", perfis("geral"), rota(req => {
  const u = req.usuario, p = lerPendencia(u, req.params.id), texto = txt(req.body.texto, 3000);
  if (!texto) throw invalido("Escreva a resposta ou o direcionamento.");
  const partes = [texto];
  if (req.body.prazo && req.body.prazo !== p.prazo) {
    if (p.situacao === "resolvida") throw invalido("A pendência já foi resolvida; não é possível alterar o prazo.");
    if (!D.reDia.test(req.body.prazo) || req.body.prazo < D.hoje()) throw invalido("O prazo combinado precisa ser a partir de hoje.");
    db.prepare("UPDATE pendencias SET prazo = ? WHERE id = ?").run(req.body.prazo, p.id); partes.push(`Prazo combinado: ${dataBR(req.body.prazo)} (antes ${dataBR(p.prazo)}).`);
  }
  const t = D.agora();
  histPend(p.id, "resposta_hercules", partes.join(" "), u.id, t);
  db.prepare("SELECT id FROM usuarios WHERE perfil = 'gerente' AND loja = ? AND ativo = 1").all(p.loja).forEach(g => db.prepare(`INSERT INTO notificacoes (usuario_id,chave,tipo,titulo,texto,link,pendencia_id,criado_em) VALUES (?,?,?,?,?,?,?,?)`)
    .run(g.id, `resp:${p.id}:${t}`, "resposta", `Hércules respondeu a pendência #${p.id}`, texto.slice(0, 160), `#/pendencia/${p.id}`, p.id, t));
  db.prepare("UPDATE notificacoes SET lida_em = ? WHERE usuario_id = ? AND chave = ? AND lida_em IS NULL").run(t, u.id, `nova:${p.id}`);
  registrarAuditoria(u.id, "resposta_pendencia", { id: p.id });
  return { ok: true };
}));

app.post("/api/pendencias/:id/atualizar", rota(req => {
  const u = req.usuario, p = lerPendencia(u, req.params.id);
  if (u.perfil !== "gerente" || u.loja !== p.loja) throw proibido("Somente o gerente da loja atualiza a pendência.");
  if (p.situacao === "resolvida") throw invalido("Esta pendência já foi resolvida.");
  const texto = txt(req.body.texto), partes = [];
  if (req.body.prazo && req.body.prazo !== p.prazo) {
    if (!D.reDia.test(req.body.prazo) || req.body.prazo < D.hoje()) throw invalido("O novo prazo precisa ser a partir de hoje.");
    db.prepare("UPDATE pendencias SET prazo = ? WHERE id = ?").run(req.body.prazo, p.id); partes.push(`Prazo alterado de ${dataBR(p.prazo)} para ${dataBR(req.body.prazo)}.`);
  }
  const resp = txt(req.body.responsavel, 120);
  if (resp && resp !== p.responsavel) { db.prepare("UPDATE pendencias SET responsavel = ? WHERE id = ?").run(resp, p.id); partes.push(`Responsável alterado para ${resp}.`); }
  if (texto) partes.push(texto);
  if (!partes.length) throw invalido("Escreva uma atualização ou altere o prazo ou o responsável.");
  histPend(p.id, "atualizacao", partes.join(" "), u.id);
  return { ok: true };
}));

app.post("/api/pendencias/:id/resolver", rota(req => {
  const u = req.usuario, p = lerPendencia(u, req.params.id);
  if (u.perfil !== "gerente" || u.loja !== p.loja) throw proibido("Somente o gerente da loja registra a solução.");
  if (p.situacao === "resolvida") throw invalido("Esta pendência já foi resolvida.");
  const solucao = txt(req.body.solucao); if (!solucao) throw invalido("Descreva a solução.");
  const t = D.agora();
  tx(() => {
    db.prepare("UPDATE pendencias SET situacao = 'resolvida', solucao = ?, resolvida_em = ?, resolvida_por = ? WHERE id = ?").run(solucao, t, u.id, p.id);
    histPend(p.id, "resolvida", `Resolvida em ${dataBR(D.diaSP(t))} às ${D.horaSP(t)}: ${solucao}`, u.id, t);
  });
  rodarRotinas(); // marca "não resolvida no dia" quando a solução veio depois do dia de origem
  return { ok: true };
}));

/* ---------- notificações ---------- */
app.get("/api/notificacoes", rota(req => {
  rodarRotinas();
  return { notificacoes: db.prepare("SELECT * FROM notificacoes WHERE usuario_id = ? ORDER BY criado_em DESC, id DESC LIMIT 100").all(req.usuario.id) };
}));
app.post("/api/notificacoes/:id/lida", rota(req => { db.prepare("UPDATE notificacoes SET lida_em = ? WHERE id = ? AND usuario_id = ? AND lida_em IS NULL").run(D.agora(), Number(req.params.id), req.usuario.id); return { ok: true }; }));
app.post("/api/notificacoes/lidas", rota(req => { db.prepare("UPDATE notificacoes SET lida_em = ? WHERE usuario_id = ? AND lida_em IS NULL").run(D.agora(), req.usuario.id); return { ok: true }; }));

/* ---------- cultura ---------- */
function culturaConfig() { const c = db.prepare("SELECT * FROM cultura_config WHERE id = 1").get(); return { status: c.status, criterios: JSON.parse(c.criterios || "[]") }; }
function culturaDe(loja, periodo) {
  const c = culturaConfig();
  if (c.status !== "ativo") return { status: c.status, rotulo: "Indicador em configuração", nota: null };
  const n = db.prepare("SELECT nota FROM cultura_notas WHERE loja = ? AND periodo = ?").get(loja, periodo);
  return { status: c.status, rotulo: n ? `${n.nota}/100` : "Sem nota no período", nota: n ? n.nota : null };
}

/* ---------- painel geral ---------- */
function resumoPendencias(lojas, inicio, fim) {
  const hj = D.hoje(), r = Object.fromEntries(lojas.map(l => [l, { abertas: 0, atrasadas: 0, resolvidas: 0, criadas: 0, mensais: 0 }]));
  db.prepare(`SELECT * FROM pendencias WHERE loja IN (${lojas.map(() => "?").join(",")}) AND (data_origem <= ?)`).all(...lojas, fim).forEach(p => {
    const x = r[p.loja];
    if (p.data_origem >= inicio) x.criadas++;
    if (p.situacao === "aberta") { x.abertas++; if (p.prazo < hj) x.atrasadas++; }
    else if (D.diaSP(p.resolvida_em) >= inicio && D.diaSP(p.resolvida_em) <= fim) x.resolvidas++;
    if (p.nao_resolvida_no_dia && (p.situacao === "aberta" || D.diaSP(p.resolvida_em) >= inicio) && p.data_origem <= fim) x.mensais++;
  });
  return r;
}
app.get("/api/painel", perfis(...ADMIN), rota(req => {
  rodarRotinas();
  const hj = D.hoje(), data = D.reDia.test(req.query.data || "") ? req.query.data : hj;
  const mes = D.chaveMes(data), ini = mes + "-01", fimMes = D.diasDoMes(mes).at(-1);
  const sem = D.diasDaSemana(data), prog = progressoDias(LOJAS, sem[0] < ini ? sem[0] : ini, sem[6] > fimMes ? sem[6] : fimMes);
  const pend = resumoPendencias(LOJAS, ini, fimMes < hj ? fimMes : hj);
  const lojas = LOJAS.map(l => {
    const dias = prog[l], dDia = dias.find(x => x.dia === data), semana = dias.filter(x => sem.includes(x.dia));
    const doMes = dias.filter(x => x.dia.startsWith(mes) && x.status !== "futuro");
    return { loja: l, dia: dDia, semana, mediaMes: doMes.length ? Math.round(doMes.reduce((s, x) => s + x.pct, 0) / doMes.length) : null,
      pendencias: pend[l], cultura: culturaDe(l, mes),
      abertura: dDia.blocos.abertura || { feitos: 0, total: 0 }, fechamento: dDia.blocos.fechamento || { feitos: 0, total: 0 } };
  });
  const comp = b => lojas.filter(x => x[b].total && x[b].feitos >= x[b].total).length;
  const tot = k => lojas.reduce((s, x) => s + x.pendencias[k], 0);
  // Alertas de faturamento do dia: status de cada item de preço/oferta/balança/refrigeração/caixas por loja.
  const fatItens = itensDoPeriodo("dia", data).filter(i => ITENS_FATURAMENTO.includes(i.id)).map(i => ({ id: i.id, titulo: i.titulo }));
  const fatRegs = {}; if (fatItens.length) db.prepare(`SELECT loja, item_id, situacao, obs FROM registros WHERE freq = 'dia' AND periodo = ? AND item_id IN (${fatItens.map(() => "?").join(",")})`).all(data, ...fatItens.map(i => i.id))
    .forEach(r => ((fatRegs[r.loja] = fatRegs[r.loja] || {})[r.item_id] = { situacao: r.situacao, obs: r.obs }));
  const rmap = respostasMap(), semResp = {};
  db.prepare("SELECT id, loja FROM pendencias WHERE situacao = 'aberta'").all().forEach(p => { if (!rmap[p.id]) semResp[p.loja] = (semResp[p.loja] || 0) + 1; });
  lojas.forEach(x => { x.pendencias.semResposta = semResp[x.loja] || 0; x.faturamento = fatRegs[x.loja] || {}; x.alertasFaturamento = Object.values(x.faturamento).filter(r => NAO_CONFORMES.includes(r.situacao)).length; });
  return { hoje: hj, data, mes, aberturas: comp("abertura"), fechamentos: comp("fechamento"),
    mediaDia: Math.round(lojas.reduce((s, x) => s + x.dia.pct, 0) / lojas.length),
    pendencias: { abertas: tot("abertas"), atrasadas: tot("atrasadas"), resolvidas: tot("resolvidas"), mensais: tot("mensais"), semResposta: tot("semResposta") },
    faturamento: { itens: fatItens, alertas: lojas.reduce((s, x) => s + x.alertasFaturamento, 0) }, lojas };
}));

/* ---------- relatórios ---------- */
app.get("/api/relatorios", rota(req => {
  rodarRotinas();
  const u = req.usuario, tipo = req.query.tipo === "completo" ? "completo" : "basico";
  if (tipo === "completo" && !ehAdmin(u)) throw proibido("O relatório completo é exclusivo de Hércules e da diretoria.");
  const escopo = String(req.query.escopo || (u.perfil === "gerente" ? u.loja : "rede"));
  if (escopo === "rede" && !ehAdmin(u)) throw proibido("A visão da rede é exclusiva de Hércules e da diretoria.");
  const lojas = escopo === "rede" ? LOJAS : [lojaNum(escopo)];
  lojas.forEach(l => podeVerLoja(u, l));
  const hj = D.hoje(), ano = Number(req.query.ano) || Number(hj.slice(0, 4)), mesN = Number(req.query.mes) || Number(hj.slice(5, 7));
  const mes = `${ano}-${D.pad(mesN)}`; if (!D.reMes.test(mes) || mesN < 1 || mesN > 12) throw invalido("Mês inválido.");
  const visao = req.query.visao === "semanal" ? "semanal" : "mensal";
  const diasMes = D.diasDoMes(mes);
  const semanasDoMes = [...new Set(diasMes.map(D.chaveSemana))].map(s => { const seg = D.segundaDaSemanaISO(s); return { chave: s, inicio: seg, fim: D.addDias(seg, 6) }; });
  let semana = null, inicio = diasMes[0], fim = diasMes.at(-1);
  if (visao === "semanal") {
    semana = semanasDoMes.find(s => s.chave === req.query.semana) || semanasDoMes.find(s => hj >= s.inicio && hj <= s.fim) || semanasDoMes[0];
    inicio = semana.inicio; fim = semana.fim;
  }
  const calc = ehAdmin(u) ? LOJAS : lojas; // a gestão sempre calcula as 6 lojas para o panorama
  const prog = progressoDias(calc, inicio, fim), fimCorrido = fim < hj ? fim : hj;
  const pendRes = resumoPendencias(calc, inicio, fimCorrido);
  const nm = nomes(), rmap = respostasMap();
  const fatDia = itensDoPeriodo("dia", fimCorrido).filter(i => ITENS_FATURAMENTO.includes(i.id));
  const fatRegs = db.prepare(`SELECT loja, periodo, item_id, item_titulo, situacao, obs FROM registros WHERE freq = 'dia' AND periodo BETWEEN ? AND ? AND item_id IN (${ITENS_FATURAMENTO.map(() => "?").join(",")})`).all(inicio, fimCorrido, ...ITENS_FATURAMENTO);
  const compromissos = (loja) => {
    const out = [];
    const semanas = visao === "semanal" ? [semana] : semanasDoMes;
    semanas.forEach(s => {
      const its = itensDoPeriodo("semana", s.chave), regs = Object.fromEntries(db.prepare("SELECT item_id, situacao, obs FROM registros WHERE loja = ? AND freq = 'semana' AND periodo = ?").all(loja, s.chave).map(r => [r.item_id, r]));
      out.push({ freq: "semana", periodo: s.chave, rotulo: `Semana de ${dataBR(s.inicio).slice(0, 5)} a ${dataBR(s.fim).slice(0, 5)}`, futuro: s.inicio > hj,
        itens: its.map(i => ({ titulo: i.bloco_id === "setores" ? `Setor ${i.titulo}: equipamentos e itens essenciais` : i.bloco_titulo.startsWith("Setor ") ? `${i.bloco_titulo.slice(6)} · ${i.titulo}` : i.titulo, situacao: regs[i.id]?.situacao || "conferir", obs: regs[i.id]?.obs || "" })) });
    });
    if (visao === "mensal") {
      const its = itensDoPeriodo("mes", mes), regs = Object.fromEntries(db.prepare("SELECT item_id, situacao, obs FROM registros WHERE loja = ? AND freq = 'mes' AND periodo = ?").all(loja, mes).map(r => [r.item_id, r]));
      out.push({ freq: "mes", periodo: mes, rotulo: "Compromissos do mês", futuro: mes > D.chaveMes(hj), itens: its.map(i => ({ titulo: i.titulo, situacao: regs[i.id]?.situacao || "conferir", obs: regs[i.id]?.obs || "" })) });
    }
    return out;
  };
  const porLojaTodas = calc.map(l => {
    const dias = prog[l], corridos = dias.filter(d => d.status !== "futuro");
    // Pendências do período, por setor e por fator
    const pend = db.prepare(`SELECT * FROM pendencias WHERE loja = ? AND ((data_origem BETWEEN ? AND ?) OR (situacao = 'aberta' AND data_origem <= ?) OR (situacao = 'resolvida' AND substr(resolvida_em,1,10) BETWEEN ? AND ?)) ORDER BY data_origem, id`)
      .all(l, inicio, fim, fim, inicio, D.addDias(fim, 1)).map(p => pendenciaPublica(p, nm, rmap)).filter(p => p.data_origem <= fim);
    const setores = {};
    pend.forEach(p => { const x = setores[p.setor] = setores[p.setor] || { setor: p.setor, total: 0, abertas: 0, atrasadas: 0, resolvidas: 0, fatores: {} };
      x.total++; x[{ aberta: "abertas", atrasada: "atrasadas", resolvida: "resolvidas" }[p.situacao_efetiva]]++; if (p.situacao_efetiva === "atrasada") x.abertas++; x.fatores[p.fator] = (x.fatores[p.fator] || 0) + 1; });
    const porSetor = Object.values(setores).sort((a, b) => b.total - a.total || SETORES_PEND.indexOf(a.setor) - SETORES_PEND.indexOf(b.setor));
    const porFator = {}; pend.forEach(p => porFator[p.fator] = (porFator[p.fator] || 0) + 1);
    // Faturamento: itens de preço/oferta conferidos no período
    const fr = fatRegs.filter(r => r.loja === l), diasFat = corridos.filter(d => fatDia.length && d.dia >= (db.prepare("SELECT MIN(vigente_de) d FROM itens WHERE id = 'fa1'").get()?.d || "9999")).length;
    const esperado = diasFat * fatDia.length, conformes = fr.filter(r => ["ok", "na"].includes(r.situacao)).length, alertas = fr.filter(r => NAO_CONFORMES.includes(r.situacao));
    const fatItens = fatDia.map(i => ({ id: i.id, titulo: i.titulo, alertas: alertas.filter(r => r.item_id === i.id).length, conformes: fr.filter(r => r.item_id === i.id && ["ok", "na"].includes(r.situacao)).length, dias: diasFat }));
    const faturamento = { esperado, conformes, alertas: alertas.length, semRegistro: Math.max(0, esperado - fr.length), pct: esperado ? Math.round(conformes / esperado * 100) : null, itens: fatItens,
      ocorrencias: alertas.map(r => ({ dia: r.periodo, item: r.item_titulo, situacao: r.situacao, obs: r.obs })) };
    // Respostas do Hércules
    const comResp = pend.filter(p => p.respostas_hercules), tempos = comResp.map(p => p.horas_ate_resposta).filter(x => x != null);
    const hercules = { respondidas: comResp.length, aguardando: pend.filter(p => p.aguardando_hercules).length, mediaHoras: tempos.length ? Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length) : null };
    const cont = s => corridos.filter(d => d.status === s).length;
    const comp = compromissos(l), compItens = comp.filter(c => !c.futuro).flatMap(c => c.itens);
    const base = { loja: l, execucao: corridos.length ? Math.round(corridos.reduce((s, d) => s + d.pct, 0) / corridos.length) : null,
      diasCorridos: corridos.length, concluidos: cont("concluido"), incompletos: cont("incompleto"), semRegistro: cont("sem"), futuros: dias.length - corridos.length,
      compromissos: comp, compromissosFeitos: compItens.filter(i => i.situacao !== "conferir").length, compromissosTotal: compItens.length,
      pendencias: pendRes[l], cultura: culturaDe(l, mes), porSetor, porFator, faturamento, hercules };
    // Nota da rotina (0 a 100) para o panorama: execução 40%, faturamento 25%, compromissos 20%, pendências em dia 15%.
    const totP = pendRes[l].abertas + pendRes[l].resolvidas;
    const comps = [[base.execucao, .4], [faturamento.pct, .25], [base.compromissosTotal ? Math.round(base.compromissosFeitos / base.compromissosTotal * 100) : null, .2], [totP ? Math.round(100 - pendRes[l].atrasadas / totP * 100) : 100, .15]].filter(([v]) => v != null);
    const peso = comps.reduce((s, [, w]) => s + w, 0);
    base.nota = corridos.length && peso ? Math.round(comps.reduce((s, [v, w]) => s + v * w, 0) / peso) : null;
    base.notaPartes = { execucao: base.execucao, faturamento: faturamento.pct, compromissos: comps.length && base.compromissosTotal ? Math.round(base.compromissosFeitos / base.compromissosTotal * 100) : null, pendenciasEmDia: totP ? Math.round(100 - pendRes[l].atrasadas / totP * 100) : 100 };
    if (tipo === "basico" || !lojas.includes(l)) return base;
    const obs = db.prepare(`SELECT * FROM registros WHERE loja = ? AND obs <> '' AND ((freq = 'dia' AND periodo BETWEEN ? AND ?) OR (freq = 'semana' AND periodo IN (${comp.filter(c => c.freq === "semana").map(() => "?").join(",") || "''"})) OR (freq = 'mes' AND periodo = ?)) ORDER BY periodo, freq`)
      .all(l, inicio, fim, ...comp.filter(c => c.freq === "semana").map(c => c.periodo), visao === "mensal" ? mes : "-")
      .map(r => ({ freq: r.freq, periodo: r.periodo, item: r.item_titulo, bloco: r.bloco_titulo, situacao: r.situacao, obs: r.obs, por: nm[r.atualizado_por] || "—", hora: D.horaSP(r.atualizado_em) }));
    const atencao = [];
    const semReg = corridos.filter(d => d.status === "sem"); if (semReg.length) atencao.push(`Dias sem registro: ${semReg.map(d => dataBR(d.dia).slice(0, 5)).join(", ")}.`);
    const abInc = corridos.filter(d => d.status !== "sem" && d.blocos.abertura && d.blocos.abertura.feitos < d.blocos.abertura.total); if (abInc.length) atencao.push(`Abertura incompleta em ${abInc.length} dia(s): ${abInc.slice(0, 10).map(d => dataBR(d.dia).slice(0, 5)).join(", ")}${abInc.length > 10 ? "…" : ""}.`);
    const feInc = corridos.filter(d => d.status !== "sem" && !d.hoje && d.blocos.fechamento && d.blocos.fechamento.feitos < d.blocos.fechamento.total); if (feInc.length) atencao.push(`Fechamento incompleto em ${feInc.length} dia(s).`);
    const foraTot = corridos.reduce((s, d) => s + d.fora, 0); if (foraTot) atencao.push(`${foraTot} item(ns) não conformes no período.`);
    const atr = pend.filter(p => p.situacao_efetiva === "atrasada"); if (atr.length) atencao.push(`${atr.length} pendência(s) com prazo vencido.`);
    const compPend = compItens.filter(i => i.situacao === "conferir").length; if (compPend) atencao.push(`${compPend} compromisso(s) semanais ou mensais sem registro.`);
    if (faturamento.alertas) atencao.push(`${faturamento.alertas} alerta(s) de faturamento (preço, oferta, balança, refrigeração ou caixas) no período.`);
    if (hercules.aguardando) atencao.push(`${hercules.aguardando} pendência(s) aguardando resposta do Hércules.`);
    return { ...base, dias, observacoes: obs, pendenciasLista: pend, atencao };
  });
  registrarAuditoria(u.id, "relatorio", { tipo, escopo, mes, visao, semana: semana?.chave });
  const porLoja = porLojaTodas.filter(x => lojas.includes(x.loja));
  // Panorama (só Hércules e diretoria): ranking das 6 lojas pela nota da rotina no período.
  const panorama = ehAdmin(u) ? porLojaTodas.map(x => ({ loja: x.loja, nota: x.nota, partes: x.notaPartes, execucao: x.execucao, alertasFaturamento: x.faturamento.alertas, atrasadas: x.pendencias.atrasadas }))
    .sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1) || a.loja - b.loja) : null;
  return { tipo, escopo, ano, mes: mesN, visao, semana, semanasDoMes, inicio, fim, hoje: hj, lojas: porLoja, panorama,
    pesosNota: { execucao: 40, faturamento: 25, compromissos: 20, pendenciasEmDia: 15 } };
}));

/* ---------- anotações de Hércules (Loja 6) ---------- */
app.get("/api/lojas/:loja/anotacoes", perfis(...ADMIN), rota(req => {
  const loja = lojaNum(req.params.loja); if (!ANOTACOES_LOJAS.includes(loja)) throw naoEncontrado("Esta loja não tem área de anotações.");
  const nm = nomes();
  return { anotacoes: db.prepare("SELECT * FROM anotacoes WHERE loja = ? ORDER BY em DESC").all(loja).map(a => ({ ...a, autor: nm[a.autor_id] })), podeEscrever: req.usuario.perfil === "geral" };
}));
app.post("/api/lojas/:loja/anotacoes", perfis("geral"), rota(req => {
  const loja = lojaNum(req.params.loja); if (!ANOTACOES_LOJAS.includes(loja)) throw naoEncontrado("Esta loja não tem área de anotações.");
  const texto = txt(req.body.texto, 4000); if (!texto) throw invalido("Escreva a anotação.");
  db.prepare("INSERT INTO anotacoes (loja,texto,autor_id,em) VALUES (?,?,?,?)").run(loja, texto, req.usuario.id, D.agora());
  registrarAuditoria(req.usuario.id, "anotacao", { loja }); return { ok: true };
}));

/* ---------- relatos reservados ---------- */
app.get("/api/acessos", perfis(...ADMIN), rota(() => {
  const ult = acao => Object.fromEntries(db.prepare(`SELECT usuario_id, MAX(em) em FROM auditoria WHERE acao = ? GROUP BY usuario_id`).all(acao).map(r => [r.usuario_id, r.em]));
  const login = ult("login"), relato = ult("relato_criado"), resp = ult("resposta_pendencia"), rel = ult("relatorio");
  const usuarios = db.prepare("SELECT id, nome, perfil, loja FROM usuarios WHERE ativo = 1 ORDER BY perfil IN ('diretoria','presidencia'), perfil = 'rh', perfil = 'gerente', loja, nome").all()
    .map(x => ({ ...x, ultimoAcesso: login[x.id] || null, ultimoRelato: relato[x.id] || null, ultimaResposta: resp[x.id] || null, ultimoRelatorio: rel[x.id] || null }));
  return { usuarios };
}));

app.get("/api/relatos", perfis(...ADMIN), rota(req => {
  const nm = nomes();
  return { relatos: db.prepare("SELECT * FROM relatos ORDER BY data DESC, id DESC").all().map(r => ({ ...r, autor: nm[r.autor_id] })), podeEscrever: req.usuario.perfil === "geral" };
}));
app.get("/api/relatos/:id", perfis(...ADMIN), rota(req => {
  const r = db.prepare("SELECT * FROM relatos WHERE id = ?").get(Number(req.params.id)); if (!r) throw naoEncontrado();
  registrarAuditoria(req.usuario.id, "relato_lido", { id: r.id }); return { relato: { ...r, autor: nomes()[r.autor_id] } };
}));
app.post("/api/relatos", perfis("geral"), rota(req => {
  const titulo = txt(req.body.titulo, 200), texto = txt(req.body.texto, 8000), data = String(req.body.data || D.hoje());
  const loja = req.body.loja ? lojaNum(req.body.loja) : null;
  if (!titulo || !texto) throw invalido("Preencha o título e o texto."); if (!D.reDia.test(data)) throw invalido("Data inválida.");
  const r = db.prepare("INSERT INTO relatos (titulo,texto,data,loja,autor_id,criado_em) VALUES (?,?,?,?,?,?)").run(titulo, texto, data, loja, req.usuario.id, D.agora());
  registrarAuditoria(req.usuario.id, "relato_criado", { id: Number(r.lastInsertRowid) }); return { ok: true, id: Number(r.lastInsertRowid) };
}));

/* ---------- usuários e permissões (diretoria) ---------- */
function validarConta(b) {
  const nome = txt(b.nome, 120), email = txt(b.email, 200).toLowerCase(), perfil = String(b.perfil || "");
  if (!nome) throw invalido("Informe o nome."); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalido("E-mail inválido.");
  if (!["gerente", "geral", "diretoria", "presidencia", "rh"].includes(perfil)) throw invalido("Perfil inválido.");
  const loja = perfil === "gerente" ? lojaNum(b.loja) : null;
  return { nome, email, perfil, loja };
}
app.get("/api/usuarios", perfis(...DIRETORIA), rota(() => ({
  usuarios: db.prepare(`SELECT u.id, u.nome, u.email, u.perfil, u.loja, u.ativo, u.criado_em, (u.senha_hash IS NOT NULL) tem_senha,
    (SELECT MAX(em) FROM auditoria a WHERE a.usuario_id = u.id AND a.acao = 'login') ultimo_acesso FROM usuarios u ORDER BY u.perfil IN ('diretoria','presidencia'), u.perfil = 'rh', u.perfil = 'geral', u.loja, u.nome`).all()
})));
app.post("/api/usuarios", perfis(...DIRETORIA), rota(req => {
  const c = validarConta(req.body);
  if (db.prepare("SELECT 1 FROM usuarios WHERE email = ?").get(c.email)) throw invalido("Já existe uma conta com este e-mail.");
  const t = D.agora();
  const id = Number(db.prepare("INSERT INTO usuarios (nome,email,perfil,loja,ativo,criado_em,atualizado_em) VALUES (?,?,?,?,1,?,?)").run(c.nome, c.email, c.perfil, c.loja, t, t).lastInsertRowid);
  registrarAuditoria(req.usuario.id, "usuario_criado", { id, ...c });
  return { ok: true, id, convite: criarConvite(id, "convite", req.usuario.id) };
}));
app.patch("/api/usuarios/:id", perfis(...DIRETORIA), rota(req => {
  const id = Number(req.params.id), atual = db.prepare("SELECT * FROM usuarios WHERE id = ?").get(id); if (!atual) throw naoEncontrado();
  const c = validarConta({ ...atual, ...req.body });
  const ativo = req.body.ativo === undefined ? atual.ativo : (req.body.ativo ? 1 : 0);
  if (id === req.usuario.id && (!ativo || !DIRETORIA.includes(c.perfil))) throw invalido("Você não pode desativar ou rebaixar a própria conta.");
  if (db.prepare("SELECT 1 FROM usuarios WHERE email = ? AND id <> ?").get(c.email, id)) throw invalido("Já existe uma conta com este e-mail.");
  tx(() => {
    db.prepare("UPDATE usuarios SET nome = ?, email = ?, perfil = ?, loja = ?, ativo = ?, atualizado_em = ? WHERE id = ?").run(c.nome, c.email, c.perfil, c.loja, ativo, D.agora(), id);
    if (!ativo || c.perfil !== atual.perfil || c.loja !== atual.loja) db.prepare("DELETE FROM sessoes WHERE usuario_id = ?").run(id);
  });
  registrarAuditoria(req.usuario.id, "usuario_alterado", { id, antes: { perfil: atual.perfil, loja: atual.loja, ativo: atual.ativo }, depois: { ...c, ativo } });
  return { ok: true };
}));
app.post("/api/usuarios/:id/convite", perfis(...DIRETORIA), rota(req => {
  const u = db.prepare("SELECT * FROM usuarios WHERE id = ? AND ativo = 1").get(Number(req.params.id)); if (!u) throw naoEncontrado("Conta não encontrada ou desativada.");
  registrarAuditoria(req.usuario.id, "convite_enviado", { id: u.id });
  return { ok: true, convite: criarConvite(u.id, u.senha_hash ? "recuperacao" : "convite", req.usuario.id) };
}));

/* ---------- arquivos do app ---------- */
// Módulos novos (dez/2026): Agenda Viva, Chuva de Ideias, Palavra do Presidente, Central de RH, notificações e Comercial.
const modulos = require("./modulos")({ app, db, tx, D, rota, perfis, invalido, proibido, naoEncontrado, txt, lojaNum, nomes, registrarAuditoria, ADMIN, DIRETORIA, LOJAS });

lembretesAgenda = modulos.lembretes;
app.use("/api", (req, res) => res.status(404).json({ erro: "Rota não encontrada." }));
const PUB = path.join(__dirname, "..", "public");
app.use(express.static(PUB, { index: "index.html", setHeaders: (res, p) => { if (/sw\.js$|index\.html$/.test(p)) res.set("Cache-Control", "no-cache"); } }));
app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(PUB, "index.html")));

app.use((e, req, res, next) => {
  if (!(e instanceof Erro)) { if (e.type === "entity.parse.failed") return res.status(400).json({ erro: "Dados inválidos." }); console.error(e); return res.status(500).json({ erro: "Erro inesperado. Tente de novo em instantes." }); }
  res.status(e.status).json({ erro: e.message, codigo: e.codigo });
});

if (require.main === module) {
  if (semearDemo()) console.log("Contas de demonstração criadas.");
  modulos.semear();
  rodarRotinas();
  const porta = Number(process.env.PORT) || 3000;
  app.listen(porta, () => console.log(`Rotina do Gerente em http://localhost:${porta} — hoje em São Paulo: ${D.hoje()}`));
}
module.exports = { app, rodarRotinas, modulos };
