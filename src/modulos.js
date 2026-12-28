// Módulos de gestão integrada (dez/2026), conforme "Novas funcionalidades | Sistema Rede Mercadão Central":
// 1. Agenda Viva · 2. Chuva de Ideias · 3. Palavra do Presidente · 4. Central de RH
// 5. Central de notificações (pop-ups e pendências de confirmação) · 7. Inteligência Comercial (estrutura prevista)
module.exports = function modulos(c) {
  const { app, db, tx, D, rota, perfis, invalido, proibido, naoEncontrado, txt, lojaNum, nomes, registrarAuditoria, ADMIN, DIRETORIA, LOJAS } = c;

  db.exec(`
  CREATE TABLE IF NOT EXISTS compromissos (
    id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, tipo TEXT NOT NULL, descricao TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL, hora_inicio TEXT NOT NULL, hora_fim TEXT, local TEXT NOT NULL DEFAULT '',
    loja INTEGER, setor TEXT, lembrete_min INTEGER NOT NULL DEFAULT 60, origem TEXT NOT NULL DEFAULT 'agenda', turma_id INTEGER,
    criado_por INTEGER NOT NULL, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL, cancelado_em TEXT, motivo_cancelamento TEXT
  );
  CREATE TABLE IF NOT EXISTS compromisso_participantes (
    compromisso_id INTEGER NOT NULL REFERENCES compromissos(id), usuario_id INTEGER NOT NULL,
    resposta TEXT NOT NULL DEFAULT 'pendente' CHECK (resposta IN ('pendente','confirmado','recusado')), respondido_em TEXT,
    PRIMARY KEY (compromisso_id, usuario_id)
  );
  CREATE TABLE IF NOT EXISTS anexos (
    id INTEGER PRIMARY KEY, dono_tipo TEXT NOT NULL, dono_id INTEGER NOT NULL, nome TEXT NOT NULL, mime TEXT NOT NULL,
    tamanho INTEGER NOT NULL, dados TEXT NOT NULL, criado_em TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ideias (
    id INTEGER PRIMARY KEY, tipo TEXT NOT NULL, titulo TEXT NOT NULL, texto TEXT NOT NULL, setor TEXT, loja INTEGER,
    autor_id INTEGER NOT NULL, criado_em TEXT NOT NULL, aprovada INTEGER NOT NULL DEFAULT 0, aprovada_por INTEGER, aprovada_em TEXT, removida_em TEXT
  );
  CREATE TABLE IF NOT EXISTS ideia_curtidas (ideia_id INTEGER NOT NULL, usuario_id INTEGER NOT NULL, em TEXT NOT NULL, PRIMARY KEY (ideia_id, usuario_id));
  CREATE TABLE IF NOT EXISTS ideia_comentarios (id INTEGER PRIMARY KEY, ideia_id INTEGER NOT NULL, usuario_id INTEGER NOT NULL, texto TEXT NOT NULL, em TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS comunicados (
    id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, texto TEXT NOT NULL, publico TEXT NOT NULL, autor_id INTEGER NOT NULL, criado_em TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS comunicado_destinatarios (
    comunicado_id INTEGER NOT NULL, usuario_id INTEGER NOT NULL, ciente_em TEXT, PRIMARY KEY (comunicado_id, usuario_id)
  );
  CREATE TABLE IF NOT EXISTS colaboradores (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL, loja INTEGER CHECK (loja BETWEEN 1 AND 6), cargo TEXT NOT NULL, setor TEXT NOT NULL,
    admissao TEXT, ativo INTEGER NOT NULL DEFAULT 1, criado_em TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS treinamentos (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL, descricao TEXT NOT NULL DEFAULT '', obrigatorio INTEGER NOT NULL DEFAULT 0,
    setores TEXT NOT NULL DEFAULT '[]', carga_horas REAL, ativo INTEGER NOT NULL DEFAULT 1, criado_em TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS turmas (
    id INTEGER PRIMARY KEY, treinamento_id INTEGER NOT NULL, data TEXT NOT NULL, hora_inicio TEXT NOT NULL, hora_fim TEXT,
    local TEXT NOT NULL DEFAULT '', vagas INTEGER, criado_por INTEGER NOT NULL, criado_em TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS inscricoes (
    id INTEGER PRIMARY KEY, turma_id INTEGER NOT NULL, colaborador_id INTEGER NOT NULL,
    situacao TEXT NOT NULL DEFAULT 'convocado' CHECK (situacao IN ('convocado','presente','ausente','concluido','reagendado')),
    atualizado_em TEXT NOT NULL, atualizado_por INTEGER, UNIQUE (turma_id, colaborador_id)
  );
  -- Inteligência Comercial (2ª etapa): estrutura prevista para a integração com o sistema de faturamento da rede.
  CREATE TABLE IF NOT EXISTS faturamento_diario (
    loja INTEGER NOT NULL, data TEXT NOT NULL, setor TEXT NOT NULL DEFAULT 'Total', categoria TEXT NOT NULL DEFAULT 'Total',
    valor REAL NOT NULL, tickets INTEGER, itens INTEGER, origem TEXT, importado_em TEXT, PRIMARY KEY (loja, data, setor, categoria)
  );
  CREATE TABLE IF NOT EXISTS metas_faturamento (loja INTEGER, periodo TEXT NOT NULL, valor REAL NOT NULL, definido_por INTEGER, em TEXT, PRIMARY KEY (loja, periodo));
  `);

  const TIPOS_COMPROMISSO = { reuniao: "Reunião", treinamento: "Treinamento", visita: "Visita", acao: "Ação", outro: "Compromisso" };
  const TIPOS_IDEIA = { ideia: "Ideia ou sugestão", boa_pratica: "Boa prática", acao_comercial: "Ação comercial com resultado", depoimento: "Depoimento ou conquista" };
  const SETORES = ["Açougue", "Padaria", "Hortifrúti", "Frente de caixa", "Reposição", "Depósito e recebimento", "Loja geral", "Administrativo"];
  const PERFIS = ["gerente", "geral", "diretoria", "presidencia", "rh"];
  const ehDiretoria = u => DIRETORIA.includes(u.perfil);
  const reDia = /^\d{4}-\d{2}-\d{2}$/, reHora = /^\d{2}:\d{2}$/;
  const dataBR = k => k ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : "";
  const inicioISO = (data, hora) => new Date(`${data}T${hora}:00-03:00`).toISOString(); // São Paulo: UTC-3
  const ativos = () => db.prepare("SELECT id, nome, perfil, loja FROM usuarios WHERE ativo = 1").all();

  /* ---------- notificações (com pop-up opcional) ---------- */
  const insNotif = db.prepare(`INSERT OR IGNORE INTO notificacoes (usuario_id,chave,tipo,titulo,texto,link,pendencia_id,criado_em,popup) VALUES (?,?,?,?,?,?,NULL,?,?)`);
  function notificar(ids, { chave, tipo, titulo, texto, link, popup = 0 }) {
    const t = D.agora(); let n = 0;
    [...new Set(ids)].forEach(id => { n += Number(insNotif.run(id, `${chave}:${id}`, tipo, titulo, texto, link || null, t, popup ? 1 : 0).changes); });
    return n;
  }
  app.get("/api/notificacoes/popup", rota(req => {
    const lista = db.prepare("SELECT * FROM notificacoes WHERE usuario_id = ? AND popup = 1 AND popup_visto_em IS NULL ORDER BY criado_em, id LIMIT 5").all(req.usuario.id);
    if (lista.length) db.prepare(`UPDATE notificacoes SET popup_visto_em = ? WHERE id IN (${lista.map(() => "?").join(",")})`).run(D.agora(), ...lista.map(n => n.id));
    return { notificacoes: lista };
  }));
  // Pendências de confirmação: compromissos sem resposta e comunicados sem "Estou ciente".
  app.get("/api/central", rota(req => {
    const u = req.usuario, hj = D.hoje();
    const compromissos = db.prepare(`SELECT c.* FROM compromissos c JOIN compromisso_participantes p ON p.compromisso_id = c.id
      WHERE p.usuario_id = ? AND p.resposta = 'pendente' AND c.cancelado_em IS NULL AND c.data >= ? ORDER BY c.data, c.hora_inicio`).all(u.id, hj);
    const comunicados = db.prepare(`SELECT c.id, c.titulo, c.criado_em FROM comunicados c JOIN comunicado_destinatarios d ON d.comunicado_id = c.id
      WHERE d.usuario_id = ? AND d.ciente_em IS NULL ORDER BY c.criado_em`).all(u.id);
    return { compromissos, comunicados };
  }));

  /* ---------- anexos (fotos, vídeos e documentos) ---------- */
  const MIMES = /^(image\/(png|jpe?g|gif|webp)|video\/(mp4|webm|quicktime)|application\/pdf|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|application\/(msword|vnd\.ms-excel)|text\/plain)$/;
  function salvarAnexos(donoTipo, donoId, anexos) {
    if (!Array.isArray(anexos)) return;
    if (anexos.length > 5) throw invalido("Envie no máximo 5 arquivos por publicação.");
    anexos.forEach(a => {
      const mime = String(a.mime || ""), b64 = String(a.base64 || "").replace(/^data:[^,]*,/, ""), tam = Math.floor(b64.length * 3 / 4);
      if (!MIMES.test(mime)) throw invalido(`Tipo de arquivo não aceito: ${a.nome || mime}. Use foto, vídeo, PDF, Word, Excel ou PowerPoint.`);
      if (tam > 8 * 1024 * 1024) throw invalido(`O arquivo ${a.nome} passa de 8 MB.`);
      db.prepare("INSERT INTO anexos (dono_tipo,dono_id,nome,mime,tamanho,dados,criado_em) VALUES (?,?,?,?,?,?,?)").run(donoTipo, donoId, txt(a.nome, 160) || "arquivo", mime, tam, b64, D.agora());
    });
  }
  const anexosDe = (tipo, id) => db.prepare("SELECT id, nome, mime, tamanho FROM anexos WHERE dono_tipo = ? AND dono_id = ? ORDER BY id").all(tipo, id);
  app.get("/api/anexos/:id", rota(req => {
    const a = db.prepare("SELECT * FROM anexos WHERE id = ?").get(Number(req.params.id)); if (!a) throw naoEncontrado("Arquivo não encontrado.");
    if (a.dono_tipo === "comunicado" && !ehDiretoria(req.usuario) && !db.prepare("SELECT 1 FROM comunicado_destinatarios WHERE comunicado_id = ? AND usuario_id = ?").get(a.dono_id, req.usuario.id))
      throw proibido("Este arquivo é de um comunicado que não foi enviado para você.");
    return { nome: a.nome, mime: a.mime, dataUrl: `data:${a.mime};base64,${a.dados}` };
  }));

  /* ================= 1. AGENDA VIVA ================= */
  const lerCompromisso = id => { const c = db.prepare("SELECT * FROM compromissos WHERE id = ?").get(Number(id)); if (!c) throw naoEncontrado("Compromisso não encontrado."); return c; };
  const participantes = id => db.prepare("SELECT usuario_id, resposta, respondido_em FROM compromisso_participantes WHERE compromisso_id = ?").all(id);
  const podeVerComp = (u, c, parts) => ADMIN.includes(u.perfil) || c.criado_por === u.id || parts.some(p => p.usuario_id === u.id);
  const podeEditarComp = (u, c) => c.criado_por === u.id || ehDiretoria(u);
  function compPublico(c, u, nm) {
    const parts = participantes(c.id);
    return { ...c, tipo_nome: TIPOS_COMPROMISSO[c.tipo] || c.tipo, criado_por_nome: nm[c.criado_por] || "—", cancelado: !!c.cancelado_em,
      participantes: parts.map(p => ({ ...p, nome: nm[p.usuario_id] || "—" })), minha_resposta: (parts.find(p => p.usuario_id === u.id) || {}).resposta || null,
      pode_editar: podeEditarComp(u, c), confirmados: parts.filter(p => p.resposta === "confirmado").length };
  }
  function validarCompromisso(b) {
    const titulo = txt(b.titulo, 160), tipo = String(b.tipo || "reuniao");
    if (!titulo) throw invalido("Informe o título do compromisso.");
    if (!TIPOS_COMPROMISSO[tipo]) throw invalido("Tipo de compromisso inválido.");
    if (!reDia.test(b.data || "")) throw invalido("Informe a data.");
    if (!reHora.test(b.hora_inicio || "")) throw invalido("Informe o horário de início.");
    if (b.hora_fim && (!reHora.test(b.hora_fim) || b.hora_fim <= b.hora_inicio)) throw invalido("O horário de término precisa ser depois do início.");
    const loja = b.loja ? lojaNum(b.loja) : null, setor = b.setor && SETORES.includes(b.setor) ? b.setor : null;
    const lembrete = [0, 15, 30, 60, 120, 1440].includes(Number(b.lembrete_min)) ? Number(b.lembrete_min) : 60;
    const parts = (Array.isArray(b.participantes) ? b.participantes : []).map(Number).filter(Boolean);
    const validos = new Set(ativos().map(x => x.id)); if (parts.some(p => !validos.has(p))) throw invalido("Há participante inválido ou desativado.");
    return { titulo, tipo, descricao: txt(b.descricao, 2000), data: b.data, hora_inicio: b.hora_inicio, hora_fim: b.hora_fim || null, local: txt(b.local, 160), loja, setor, lembrete_min: lembrete, participantes: parts };
  }
  const quandoTxt = c => `${dataBR(c.data)} às ${c.hora_inicio}${c.local ? ` · ${c.local}` : ""}`;
  function criarCompromisso(u, v, extra = {}) {
    const t = D.agora();
    const id = Number(db.prepare(`INSERT INTO compromissos (titulo,tipo,descricao,data,hora_inicio,hora_fim,local,loja,setor,lembrete_min,origem,turma_id,criado_por,criado_em,atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(v.titulo, v.tipo, v.descricao, v.data, v.hora_inicio, v.hora_fim, v.local, v.loja, v.setor, v.lembrete_min, extra.origem || "agenda", extra.turma_id || null, u.id, t, t).lastInsertRowid);
    const todos = [...new Set([u.id, ...v.participantes])];
    const ins = db.prepare("INSERT OR IGNORE INTO compromisso_participantes (compromisso_id,usuario_id,resposta,respondido_em) VALUES (?,?,?,?)");
    todos.forEach(p => ins.run(id, p, p === u.id ? "confirmado" : "pendente", p === u.id ? t : null));
    notificar(v.participantes.filter(p => p !== u.id), { chave: `agenda:${id}`, tipo: "agenda", titulo: "Você tem um novo compromisso agendado. Confira sua agenda!",
      texto: `${v.titulo} · ${quandoTxt(v)}`, link: `#/agenda?c=${id}`, popup: 1 });
    return id;
  }
  app.get("/api/agenda", rota(req => {
    const u = req.usuario, q = req.query, nm = nomes();
    const ini = reDia.test(q.inicio || "") ? q.inicio : D.hoje(), fim = reDia.test(q.fim || "") ? q.fim : D.addDias(ini, 31);
    const w = ["c.data BETWEEN ? AND ?"], a = [ini, fim];
    if (!(ADMIN.includes(u.perfil) && q.todos === "1")) { w.push("(c.criado_por = ? OR EXISTS (SELECT 1 FROM compromisso_participantes p WHERE p.compromisso_id = c.id AND p.usuario_id = ?))"); a.push(u.id, u.id); }
    if (q.loja) { w.push("c.loja = ?"); a.push(lojaNum(q.loja)); }
    if (q.setor && SETORES.includes(q.setor)) { w.push("c.setor = ?"); a.push(q.setor); }
    if (q.tipo && TIPOS_COMPROMISSO[q.tipo]) { w.push("c.tipo = ?"); a.push(q.tipo); }
    if (q.cancelados !== "1") w.push("c.cancelado_em IS NULL");
    const lista = db.prepare(`SELECT c.* FROM compromissos c WHERE ${w.join(" AND ")} ORDER BY c.data, c.hora_inicio`).all(...a).map(c => compPublico(c, u, nm));
    return { inicio: ini, fim, compromissos: lista, tipos: TIPOS_COMPROMISSO, setores: SETORES };
  }));
  app.get("/api/agenda/:id", rota(req => {
    const c = lerCompromisso(req.params.id), parts = participantes(c.id);
    if (!podeVerComp(req.usuario, c, parts)) throw proibido("Este compromisso não está na sua agenda.");
    return { compromisso: compPublico(c, req.usuario, nomes()) };
  }));
  app.get("/api/pessoas", rota(() => ({ pessoas: ativos().map(x => ({ id: x.id, nome: x.nome, perfil: x.perfil, loja: x.loja })) })));
  app.post("/api/agenda", rota(req => {
    const v = validarCompromisso(req.body);
    if (v.data < D.hoje()) throw invalido("Não é possível agendar em data passada.");
    const id = tx(() => criarCompromisso(req.usuario, v));
    registrarAuditoria(req.usuario.id, "compromisso_criado", { id });
    return { ok: true, id };
  }));
  app.patch("/api/agenda/:id", rota(req => {
    const u = req.usuario, c = lerCompromisso(req.params.id);
    if (!podeEditarComp(u, c)) throw proibido("Só quem agendou ou a diretoria altera o compromisso.");
    if (c.cancelado_em) throw invalido("Este compromisso foi cancelado.");
    const v = validarCompromisso({ ...c, ...req.body, participantes: req.body.participantes ?? participantes(c.id).map(p => p.usuario_id) });
    const antes = participantes(c.id).map(p => p.usuario_id);
    const mudouHorario = v.data !== c.data || v.hora_inicio !== c.hora_inicio || v.hora_fim !== c.hora_fim || v.local !== c.local;
    tx(() => {
      db.prepare("UPDATE compromissos SET titulo=?, tipo=?, descricao=?, data=?, hora_inicio=?, hora_fim=?, local=?, loja=?, setor=?, lembrete_min=?, atualizado_em=? WHERE id=?")
        .run(v.titulo, v.tipo, v.descricao, v.data, v.hora_inicio, v.hora_fim, v.local, v.loja, v.setor, v.lembrete_min, D.agora(), c.id);
      const novos = [...new Set([c.criado_por, ...v.participantes])];
      novos.filter(p => !antes.includes(p)).forEach(p => db.prepare("INSERT OR IGNORE INTO compromisso_participantes (compromisso_id,usuario_id) VALUES (?,?)").run(c.id, p));
      const removidos = antes.filter(p => !novos.includes(p));
      removidos.forEach(p => db.prepare("DELETE FROM compromisso_participantes WHERE compromisso_id = ? AND usuario_id = ?").run(c.id, p));
      if (mudouHorario) db.prepare("UPDATE compromisso_participantes SET resposta = 'pendente', respondido_em = NULL WHERE compromisso_id = ? AND usuario_id <> ?").run(c.id, u.id);
      const t = Date.now();
      notificar(novos.filter(p => p !== u.id && antes.includes(p)), { chave: `agenda-alt:${c.id}:${t}`, tipo: "agenda_alterada", titulo: "Compromisso alterado",
        texto: `${v.titulo} · agora ${quandoTxt(v)}${mudouHorario ? ". Confirme sua presença de novo." : ""}`, link: `#/agenda?c=${c.id}`, popup: 1 });
      notificar(novos.filter(p => p !== u.id && !antes.includes(p)), { chave: `agenda:${c.id}`, tipo: "agenda", titulo: "Você tem um novo compromisso agendado. Confira sua agenda!", texto: `${v.titulo} · ${quandoTxt(v)}`, link: `#/agenda?c=${c.id}`, popup: 1 });
      notificar(removidos, { chave: `agenda-rem:${c.id}:${t}`, tipo: "agenda_cancelada", titulo: "Você foi retirado de um compromisso", texto: `${v.titulo} · ${quandoTxt(v)}`, link: null, popup: 1 });
    });
    return { ok: true };
  }));
  app.post("/api/agenda/:id/cancelar", rota(req => {
    const u = req.usuario, c = lerCompromisso(req.params.id);
    if (!podeEditarComp(u, c)) throw proibido("Só quem agendou ou a diretoria cancela o compromisso.");
    if (c.cancelado_em) throw invalido("Este compromisso já foi cancelado.");
    const motivo = txt(req.body.motivo, 300);
    db.prepare("UPDATE compromissos SET cancelado_em = ?, motivo_cancelamento = ? WHERE id = ?").run(D.agora(), motivo, c.id);
    notificar(participantes(c.id).map(p => p.usuario_id).filter(p => p !== u.id), { chave: `agenda-canc:${c.id}`, tipo: "agenda_cancelada", titulo: "Compromisso cancelado",
      texto: `${c.titulo} · ${quandoTxt(c)}${motivo ? ` · ${motivo}` : ""}`, link: `#/agenda?c=${c.id}`, popup: 1 });
    return { ok: true };
  }));
  app.post("/api/agenda/:id/resposta", rota(req => {
    const u = req.usuario, c = lerCompromisso(req.params.id), r = String(req.body.resposta || "");
    if (!["confirmado", "recusado"].includes(r)) throw invalido("Resposta inválida.");
    if (!participantes(c.id).some(p => p.usuario_id === u.id)) throw proibido("Você não é participante deste compromisso.");
    if (c.cancelado_em) throw invalido("Este compromisso foi cancelado.");
    db.prepare("UPDATE compromisso_participantes SET resposta = ?, respondido_em = ? WHERE compromisso_id = ? AND usuario_id = ?").run(r, D.agora(), c.id, u.id);
    if (r === "recusado" && c.criado_por !== u.id) notificar([c.criado_por], { chave: `agenda-rec:${c.id}:${u.id}`, tipo: "agenda_alterada", titulo: `${u.nome} não poderá comparecer`, texto: `${c.titulo} · ${quandoTxt(c)}`, link: `#/agenda?c=${c.id}` });
    return { ok: true };
  }));
  // Lembretes automáticos: um no dia anterior (24 h antes) e outro no tempo escolhido no compromisso.
  function lembretes() {
    const agora = Date.now(), hj = D.hoje();
    db.prepare("SELECT * FROM compromissos WHERE cancelado_em IS NULL AND data BETWEEN ? AND ?").all(hj, D.addDias(hj, 2)).forEach(c => {
      const ini = new Date(inicioISO(c.data, c.hora_inicio)).getTime(), falta = ini - agora; if (falta <= 0) return;
      const ids = participantes(c.id).filter(p => p.resposta !== "recusado").map(p => p.usuario_id);
      if (falta <= 24 * 3600e3 && c.lembrete_min !== 0) notificar(ids, { chave: `lemb24:${c.id}:${c.data}${c.hora_inicio}`, tipo: "lembrete", titulo: "Lembrete: compromisso amanhã ou hoje", texto: `${c.titulo} · ${quandoTxt(c)}`, link: `#/agenda?c=${c.id}`, popup: 0 });
      if (c.lembrete_min && c.lembrete_min < 1440 && falta <= c.lembrete_min * 60e3) notificar(ids, { chave: `lembx:${c.id}:${c.data}${c.hora_inicio}`, tipo: "lembrete", titulo: `Seu compromisso começa em até ${c.lembrete_min} minutos`, texto: `${c.titulo} · ${quandoTxt(c)}`, link: `#/agenda?c=${c.id}`, popup: 1 });
    });
  }

  /* ================= 2. CHUVA DE IDEIAS ================= */
  function ideiaPublica(i, u, nm) {
    return { ...i, tipo_nome: TIPOS_IDEIA[i.tipo] || i.tipo, autor: nm[i.autor_id] || "—", aprovada: !!i.aprovada, aprovada_por_nome: i.aprovada_por ? nm[i.aprovada_por] : null,
      curtidas: db.prepare("SELECT COUNT(*) n FROM ideia_curtidas WHERE ideia_id = ?").get(i.id).n, curti: !!db.prepare("SELECT 1 FROM ideia_curtidas WHERE ideia_id = ? AND usuario_id = ?").get(i.id, u.id),
      comentarios: db.prepare("SELECT COUNT(*) n FROM ideia_comentarios WHERE ideia_id = ?").get(i.id).n, anexos: anexosDe("ideia", i.id),
      pode_remover: i.autor_id === u.id || ehDiretoria(u), pode_aprovar: ehDiretoria(u) };
  }
  const lerIdeia = id => { const i = db.prepare("SELECT * FROM ideias WHERE id = ? AND removida_em IS NULL").get(Number(id)); if (!i) throw naoEncontrado("Publicação não encontrada."); return i; };
  app.get("/api/ideias", rota(req => {
    const q = req.query, w = ["removida_em IS NULL"], a = [], nm = nomes();
    if (q.tipo && TIPOS_IDEIA[q.tipo]) { w.push("tipo = ?"); a.push(q.tipo); }
    if (q.loja) { w.push("loja = ?"); a.push(lojaNum(q.loja)); }
    if (q.aprovadas === "1") w.push("aprovada = 1");
    return { tipos: TIPOS_IDEIA, setores: SETORES, ideias: db.prepare(`SELECT * FROM ideias WHERE ${w.join(" AND ")} ORDER BY aprovada DESC, criado_em DESC LIMIT 200`).all(...a).map(i => ideiaPublica(i, req.usuario, nm)) };
  }));
  app.get("/api/ideias/:id", rota(req => {
    const i = lerIdeia(req.params.id), nm = nomes();
    const coms = db.prepare("SELECT * FROM ideia_comentarios WHERE ideia_id = ? ORDER BY em").all(i.id).map(x => ({ ...x, autor: nm[x.usuario_id] || "—" }));
    return { ideia: ideiaPublica(i, req.usuario, nm), comentarios: coms };
  }));
  app.post("/api/ideias", rota(req => {
    const u = req.usuario, b = req.body, tipo = String(b.tipo || "ideia");
    if (!TIPOS_IDEIA[tipo]) throw invalido("Tipo de publicação inválido.");
    const titulo = txt(b.titulo, 160), texto = txt(b.texto, 5000); if (!titulo || !texto) throw invalido("Preencha o título e o texto.");
    const loja = u.perfil === "gerente" ? u.loja : (b.loja ? lojaNum(b.loja) : null), setor = SETORES.includes(b.setor) ? b.setor : null;
    const id = tx(() => {
      const id = Number(db.prepare("INSERT INTO ideias (tipo,titulo,texto,setor,loja,autor_id,criado_em) VALUES (?,?,?,?,?,?,?)").run(tipo, titulo, texto, setor, loja, u.id, D.agora()).lastInsertRowid);
      salvarAnexos("ideia", id, b.anexos); return id;
    });
    notificar(db.prepare("SELECT id FROM usuarios WHERE perfil IN ('diretoria','presidencia','geral') AND ativo = 1").all().map(x => x.id).filter(x => x !== u.id),
      { chave: `ideia:${id}`, tipo: "ideia", titulo: `Nova publicação na Chuva de Ideias${loja ? ` · Loja ${loja}` : ""}`, texto: `${TIPOS_IDEIA[tipo]}: ${titulo}`, link: `#/ideia/${id}` });
    return { ok: true, id };
  }));
  app.post("/api/ideias/:id/curtir", rota(req => {
    const i = lerIdeia(req.params.id), u = req.usuario;
    if (db.prepare("SELECT 1 FROM ideia_curtidas WHERE ideia_id = ? AND usuario_id = ?").get(i.id, u.id)) db.prepare("DELETE FROM ideia_curtidas WHERE ideia_id = ? AND usuario_id = ?").run(i.id, u.id);
    else db.prepare("INSERT INTO ideia_curtidas (ideia_id,usuario_id,em) VALUES (?,?,?)").run(i.id, u.id, D.agora());
    return { ok: true, curtidas: db.prepare("SELECT COUNT(*) n FROM ideia_curtidas WHERE ideia_id = ?").get(i.id).n };
  }));
  app.post("/api/ideias/:id/comentarios", rota(req => {
    const i = lerIdeia(req.params.id), u = req.usuario, texto = txt(req.body.texto, 1500); if (!texto) throw invalido("Escreva o comentário.");
    db.prepare("INSERT INTO ideia_comentarios (ideia_id,usuario_id,texto,em) VALUES (?,?,?,?)").run(i.id, u.id, texto, D.agora());
    if (i.autor_id !== u.id) notificar([i.autor_id], { chave: `com:${i.id}:${Date.now()}`, tipo: "ideia", titulo: `${u.nome} comentou sua publicação`, texto: texto.slice(0, 140), link: `#/ideia/${i.id}` });
    return { ok: true };
  }));
  app.post("/api/ideias/:id/aprovar", perfis(...DIRETORIA), rota(req => {
    const i = lerIdeia(req.params.id), u = req.usuario, aprovar = req.body.aprovar !== false;
    db.prepare("UPDATE ideias SET aprovada = ?, aprovada_por = ?, aprovada_em = ? WHERE id = ?").run(aprovar ? 1 : 0, aprovar ? u.id : null, aprovar ? D.agora() : null, i.id);
    if (aprovar) notificar(ativos().map(x => x.id).filter(x => x !== u.id), { chave: `aprov:${i.id}`, tipo: "ideia", titulo: "Ideia aprovada pela diretoria para replicar na rede", texto: i.titulo, link: `#/ideia/${i.id}` });
    registrarAuditoria(u.id, aprovar ? "ideia_aprovada" : "ideia_desaprovada", { id: i.id });
    return { ok: true };
  }));
  app.post("/api/ideias/:id/remover", rota(req => {
    const i = lerIdeia(req.params.id), u = req.usuario;
    if (i.autor_id !== u.id && !ehDiretoria(u)) throw proibido("Só o autor ou a diretoria remove a publicação.");
    db.prepare("UPDATE ideias SET removida_em = ? WHERE id = ?").run(D.agora(), i.id); return { ok: true };
  }));

  /* ================= 3. PALAVRA DO PRESIDENTE ================= */
  function destinatariosDe(publico, autorId) {
    const perfis = (publico.perfis || []).filter(p => PERFIS.includes(p)), lojas = (publico.lojas || []).map(Number).filter(l => LOJAS.includes(l));
    return ativos().filter(x => x.id !== autorId && (!perfis.length || perfis.includes(x.perfil)) && (x.perfil !== "gerente" || !lojas.length || lojas.includes(x.loja))).map(x => x.id);
  }
  const unidadeDe = x => x.perfil === "gerente" ? `Loja ${x.loja}` : "Administrativo";
  function adesao(comId) {
    const nm = db.prepare(`SELECT d.usuario_id, d.ciente_em, u.nome, u.perfil, u.loja FROM comunicado_destinatarios d JOIN usuarios u ON u.id = d.usuario_id WHERE d.comunicado_id = ? ORDER BY u.perfil = 'gerente', u.loja, u.nome`).all(comId);
    const porUnidade = {};
    nm.forEach(x => { const k = unidadeDe(x); const p = porUnidade[k] = porUnidade[k] || { unidade: k, total: 0, cientes: 0 }; p.total++; if (x.ciente_em) p.cientes++; });
    Object.values(porUnidade).forEach(p => p.pct = Math.round(p.cientes / p.total * 100));
    const total = nm.length, cientes = nm.filter(x => x.ciente_em).length;
    return { total, cientes, pct: total ? Math.round(cientes / total * 100) : 0, porUnidade: Object.values(porUnidade).sort((a, b) => a.unidade.localeCompare(b.unidade, "pt-BR", { numeric: true })), pessoas: nm };
  }
  function comPublico(c, u, nm) {
    const meu = db.prepare("SELECT ciente_em FROM comunicado_destinatarios WHERE comunicado_id = ? AND usuario_id = ?").get(c.id, u.id);
    const out = { ...c, publico: JSON.parse(c.publico), autor: nm[c.autor_id] || "—", anexos: anexosDe("comunicado", c.id), destinatario: !!meu, ciente_em: meu ? meu.ciente_em : null };
    if (ehDiretoria(u)) { const a = adesao(c.id); out.adesao = { total: a.total, cientes: a.cientes, pct: a.pct }; }
    return out;
  }
  app.post("/api/comunicados", perfis(...DIRETORIA), rota(req => {
    const u = req.usuario, b = req.body, titulo = txt(b.titulo, 200), texto = txt(b.texto, 8000);
    if (!titulo || !texto) throw invalido("Preencha o título e a mensagem.");
    const publico = { perfis: Array.isArray(b.publico?.perfis) ? b.publico.perfis.filter(p => PERFIS.includes(p)) : [], lojas: Array.isArray(b.publico?.lojas) ? b.publico.lojas.map(Number).filter(l => LOJAS.includes(l)) : [] };
    const dest = destinatariosDe(publico, u.id); if (!dest.length) throw invalido("Nenhuma pessoa recebe este comunicado com o público escolhido.");
    const id = tx(() => {
      const id = Number(db.prepare("INSERT INTO comunicados (titulo,texto,publico,autor_id,criado_em) VALUES (?,?,?,?,?)").run(titulo, texto, JSON.stringify(publico), u.id, D.agora()).lastInsertRowid);
      const ins = db.prepare("INSERT INTO comunicado_destinatarios (comunicado_id,usuario_id) VALUES (?,?)"); dest.forEach(d => ins.run(id, d));
      salvarAnexos("comunicado", id, b.anexos); return id;
    });
    notificar(dest, { chave: `com:${id}`, tipo: "comunicado", titulo: `Palavra do Presidente: ${titulo}`, texto: "Novo comunicado oficial. Confirme a leitura com Estou ciente.", link: `#/comunicados?c=${id}` });
    registrarAuditoria(u.id, "comunicado_publicado", { id, destinatarios: dest.length });
    return { ok: true, id, destinatarios: dest.length };
  }));
  app.get("/api/comunicados", rota(req => {
    const u = req.usuario, nm = nomes();
    const lista = ehDiretoria(u) ? db.prepare("SELECT * FROM comunicados ORDER BY criado_em DESC").all()
      : db.prepare("SELECT c.* FROM comunicados c JOIN comunicado_destinatarios d ON d.comunicado_id = c.id WHERE d.usuario_id = ? ORDER BY c.criado_em DESC").all(u.id);
    return { comunicados: lista.map(c => comPublico(c, u, nm)), podePublicar: ehDiretoria(u) };
  }));
  app.get("/api/comunicados/pendentes", rota(req => {
    const nm = nomes();
    return { comunicados: db.prepare("SELECT c.* FROM comunicados c JOIN comunicado_destinatarios d ON d.comunicado_id = c.id WHERE d.usuario_id = ? AND d.ciente_em IS NULL ORDER BY c.criado_em").all(req.usuario.id).map(c => comPublico(c, req.usuario, nm)) };
  }));
  app.post("/api/comunicados/:id/ciente", rota(req => {
    const r = db.prepare("UPDATE comunicado_destinatarios SET ciente_em = ? WHERE comunicado_id = ? AND usuario_id = ? AND ciente_em IS NULL").run(D.agora(), Number(req.params.id), req.usuario.id);
    if (!r.changes && !db.prepare("SELECT 1 FROM comunicado_destinatarios WHERE comunicado_id = ? AND usuario_id = ?").get(Number(req.params.id), req.usuario.id)) throw naoEncontrado("Comunicado não encontrado.");
    db.prepare("UPDATE notificacoes SET lida_em = ? WHERE usuario_id = ? AND chave = ? AND lida_em IS NULL").run(D.agora(), req.usuario.id, `com:${req.params.id}:${req.usuario.id}`);
    return { ok: true };
  }));
  app.get("/api/comunicados/:id/acompanhamento", perfis(...DIRETORIA), rota(req => {
    const c = db.prepare("SELECT * FROM comunicados WHERE id = ?").get(Number(req.params.id)); if (!c) throw naoEncontrado("Comunicado não encontrado.");
    return { comunicado: comPublico(c, req.usuario, nomes()), ...adesao(c.id) };
  }));

  /* ================= 4. CENTRAL DE RH ================= */
  const RH_ESCRITA = ["rh"], RH_LEITURA = ["rh", ...DIRETORIA];
  const setoresDe = t => { try { return JSON.parse(t.setores || "[]"); } catch (e) { return []; } };
  const aplica = (t, col) => !setoresDe(t).length || setoresDe(t).includes(col.setor);
  function validarColab(b) {
    const nome = txt(b.nome, 120), cargo = txt(b.cargo, 80), setor = SETORES.includes(b.setor) ? b.setor : null;
    if (!nome || !cargo || !setor) throw invalido("Preencha nome, cargo e setor.");
    return { nome, cargo, setor, loja: b.loja ? lojaNum(b.loja) : null, admissao: reDia.test(b.admissao || "") ? b.admissao : null };
  }
  function situacaoColab(col, treins) {
    const ins = db.prepare(`SELECT i.*, t.treinamento_id, t.data FROM inscricoes i JOIN turmas t ON t.id = i.turma_id WHERE i.colaborador_id = ?`).all(col.id);
    return treins.filter(t => t.obrigatorio && aplica(t, col)).map(t => {
      const minhas = ins.filter(i => i.treinamento_id === t.id);
      const concl = minhas.find(i => i.situacao === "concluido"), agendado = minhas.find(i => ["convocado", "presente"].includes(i.situacao) && !concl);
      return { treinamento_id: t.id, nome: t.nome, situacao: concl ? "concluido" : agendado ? "agendado" : "pendente", data: concl ? concl.data : agendado ? agendado.data : null };
    });
  }
  app.get("/api/rh/resumo", perfis(...RH_LEITURA), rota(() => {
    const cols = db.prepare("SELECT * FROM colaboradores WHERE ativo = 1").all(), treins = db.prepare("SELECT * FROM treinamentos WHERE ativo = 1").all();
    const unid = {};
    cols.forEach(col => { const k = col.loja ? `Loja ${col.loja}` : "Administrativo", u = unid[k] = unid[k] || { unidade: k, colaboradores: 0, concluidos: 0, agendados: 0, pendentes: 0 };
      u.colaboradores++; situacaoColab(col, treins).forEach(s => u[s.situacao === "concluido" ? "concluidos" : s.situacao === "agendado" ? "agendados" : "pendentes"]++); });
    const lista = Object.values(unid).map(u => ({ ...u, pct: (u.concluidos + u.agendados + u.pendentes) ? Math.round(u.concluidos / (u.concluidos + u.agendados + u.pendentes) * 100) : null }))
      .sort((a, b) => a.unidade.localeCompare(b.unidade, "pt-BR", { numeric: true }));
    const hj = D.hoje();
    const proximas = db.prepare("SELECT t.*, tr.nome treinamento, (SELECT COUNT(*) FROM inscricoes i WHERE i.turma_id = t.id AND i.situacao <> 'reagendado') convocados FROM turmas t JOIN treinamentos tr ON tr.id = t.treinamento_id WHERE t.data >= ? ORDER BY t.data, t.hora_inicio LIMIT 10").all(hj);
    return { unidades: lista, proximas, totais: lista.reduce((s, u) => ({ colaboradores: s.colaboradores + u.colaboradores, concluidos: s.concluidos + u.concluidos, agendados: s.agendados + u.agendados, pendentes: s.pendentes + u.pendentes }), { colaboradores: 0, concluidos: 0, agendados: 0, pendentes: 0 }), podeEditar: false };
  }));
  app.get("/api/rh/colaboradores", perfis(...RH_LEITURA), rota(req => {
    const treins = db.prepare("SELECT * FROM treinamentos WHERE ativo = 1").all(), w = [], a = [];
    if (req.query.loja) { if (req.query.loja === "adm") w.push("loja IS NULL"); else { w.push("loja = ?"); a.push(lojaNum(req.query.loja)); } }
    if (req.query.setor && SETORES.includes(req.query.setor)) { w.push("setor = ?"); a.push(req.query.setor); }
    if (req.query.ativos !== "0") w.push("ativo = 1");
    const cols = db.prepare(`SELECT * FROM colaboradores ${w.length ? "WHERE " + w.join(" AND ") : ""} ORDER BY loja IS NULL, loja, setor, nome`).all(...a)
      .map(col => { const s = situacaoColab(col, treins); return { ...col, obrigatorios: s, pendentes: s.filter(x => x.situacao === "pendente").length }; });
    return { colaboradores: cols, setores: SETORES, podeEditar: RH_ESCRITA.includes(req.usuario.perfil) };
  }));
  app.post("/api/rh/colaboradores", perfis(...RH_ESCRITA), rota(req => {
    const v = validarColab(req.body);
    const id = Number(db.prepare("INSERT INTO colaboradores (nome,loja,cargo,setor,admissao,criado_em) VALUES (?,?,?,?,?,?)").run(v.nome, v.loja, v.cargo, v.setor, v.admissao, D.agora()).lastInsertRowid);
    return { ok: true, id };
  }));
  app.patch("/api/rh/colaboradores/:id", perfis(...RH_ESCRITA), rota(req => {
    const col = db.prepare("SELECT * FROM colaboradores WHERE id = ?").get(Number(req.params.id)); if (!col) throw naoEncontrado("Colaborador não encontrado.");
    const v = validarColab({ ...col, ...req.body }), ativo = req.body.ativo === undefined ? col.ativo : (req.body.ativo ? 1 : 0);
    db.prepare("UPDATE colaboradores SET nome=?, loja=?, cargo=?, setor=?, admissao=?, ativo=? WHERE id=?").run(v.nome, v.loja, v.cargo, v.setor, v.admissao, ativo, col.id);
    return { ok: true };
  }));
  app.get("/api/rh/colaboradores/:id/historico", perfis(...RH_LEITURA), rota(req => {
    const col = db.prepare("SELECT * FROM colaboradores WHERE id = ?").get(Number(req.params.id)); if (!col) throw naoEncontrado("Colaborador não encontrado.");
    const treins = db.prepare("SELECT * FROM treinamentos").all();
    const hist = db.prepare(`SELECT i.id, i.situacao, i.atualizado_em, t.id turma_id, t.data, t.hora_inicio, t.local, tr.nome treinamento, tr.carga_horas FROM inscricoes i JOIN turmas t ON t.id = i.turma_id JOIN treinamentos tr ON tr.id = t.treinamento_id WHERE i.colaborador_id = ? ORDER BY t.data DESC`).all(col.id);
    return { colaborador: col, historico: hist, obrigatorios: situacaoColab(col, treins.filter(t => t.ativo)) };
  }));
  app.get("/api/rh/treinamentos", perfis(...RH_LEITURA), rota(req => ({
    treinamentos: db.prepare("SELECT * FROM treinamentos ORDER BY ativo DESC, obrigatorio DESC, nome").all().map(t => ({ ...t, setores: setoresDe(t), obrigatorio: !!t.obrigatorio })), setores: SETORES, podeEditar: RH_ESCRITA.includes(req.usuario.perfil)
  })));
  function validarTrein(b) {
    const nome = txt(b.nome, 160); if (!nome) throw invalido("Informe o nome do treinamento.");
    const setores = (Array.isArray(b.setores) ? b.setores : []).filter(s => SETORES.includes(s));
    return { nome, descricao: txt(b.descricao, 2000), obrigatorio: b.obrigatorio ? 1 : 0, setores: JSON.stringify(setores), carga_horas: Number(b.carga_horas) > 0 ? Number(b.carga_horas) : null };
  }
  app.post("/api/rh/treinamentos", perfis(...RH_ESCRITA), rota(req => {
    const v = validarTrein(req.body);
    return { ok: true, id: Number(db.prepare("INSERT INTO treinamentos (nome,descricao,obrigatorio,setores,carga_horas,criado_em) VALUES (?,?,?,?,?,?)").run(v.nome, v.descricao, v.obrigatorio, v.setores, v.carga_horas, D.agora()).lastInsertRowid) };
  }));
  app.patch("/api/rh/treinamentos/:id", perfis(...RH_ESCRITA), rota(req => {
    const t = db.prepare("SELECT * FROM treinamentos WHERE id = ?").get(Number(req.params.id)); if (!t) throw naoEncontrado("Treinamento não encontrado.");
    const v = validarTrein({ ...t, setores: setoresDe(t), ...req.body }), ativo = req.body.ativo === undefined ? t.ativo : (req.body.ativo ? 1 : 0);
    db.prepare("UPDATE treinamentos SET nome=?, descricao=?, obrigatorio=?, setores=?, carga_horas=?, ativo=? WHERE id=?").run(v.nome, v.descricao, v.obrigatorio, v.setores, v.carga_horas, ativo, t.id);
    return { ok: true };
  }));
  app.get("/api/rh/pendentes", perfis(...RH_LEITURA), rota(req => {
    const treins = db.prepare("SELECT * FROM treinamentos WHERE ativo = 1").all(), out = [];
    db.prepare("SELECT * FROM colaboradores WHERE ativo = 1 ORDER BY loja IS NULL, loja, nome").all().forEach(col => situacaoColab(col, treins).filter(s => s.situacao === "pendente").forEach(s => out.push({ colaborador_id: col.id, nome: col.nome, loja: col.loja, setor: col.setor, cargo: col.cargo, treinamento_id: s.treinamento_id, treinamento: s.nome })));
    const f = req.query.treinamento ? out.filter(x => x.treinamento_id === Number(req.query.treinamento)) : out;
    return { pendentes: req.query.loja ? f.filter(x => x.loja === Number(req.query.loja)) : f };
  }));
  function turmaPublica(t, nm) {
    const tr = db.prepare("SELECT nome, carga_horas FROM treinamentos WHERE id = ?").get(t.treinamento_id) || {};
    const ins = db.prepare("SELECT i.*, c.nome, c.loja, c.setor, c.cargo FROM inscricoes i JOIN colaboradores c ON c.id = i.colaborador_id WHERE i.turma_id = ? ORDER BY c.loja, c.nome").all(t.id);
    return { ...t, treinamento: tr.nome, carga_horas: tr.carga_horas, criado_por_nome: nm[t.criado_por] || "—", inscricoes: ins, passada: t.data < D.hoje() };
  }
  app.get("/api/rh/turmas", perfis(...RH_LEITURA), rota(req => {
    const nm = nomes(), ini = reDia.test(req.query.inicio || "") ? req.query.inicio : D.addDias(D.hoje(), -60), fim = reDia.test(req.query.fim || "") ? req.query.fim : D.addDias(D.hoje(), 120);
    return { turmas: db.prepare("SELECT * FROM turmas WHERE data BETWEEN ? AND ? ORDER BY data, hora_inicio").all(ini, fim).map(t => turmaPublica(t, nm)) };
  }));
  // Convoca colaboradores para a turma: agenda do gerente de cada loja + aviso com os nomes convocados.
  function convocar(u, turma, colIds) {
    const tr = db.prepare("SELECT * FROM treinamentos WHERE id = ?").get(turma.treinamento_id), t = D.agora();
    const cols = colIds.map(id => db.prepare("SELECT * FROM colaboradores WHERE id = ? AND ativo = 1").get(Number(id))).filter(Boolean);
    if (!cols.length) throw invalido("Escolha ao menos um colaborador ativo.");
    const ins = db.prepare("INSERT OR IGNORE INTO inscricoes (turma_id,colaborador_id,situacao,atualizado_em,atualizado_por) VALUES (?,?,'convocado',?,?)");
    const novos = cols.filter(col => Number(ins.run(turma.id, col.id, t, u.id).changes));
    const porLoja = {}; novos.forEach(col => (porLoja[col.loja || 0] = porLoja[col.loja || 0] || []).push(col));
    Object.entries(porLoja).forEach(([loja, lista]) => {
      const gerentes = Number(loja) ? db.prepare("SELECT id FROM usuarios WHERE perfil = 'gerente' AND loja = ? AND ativo = 1").all(Number(loja)).map(x => x.id) : [];
      const nomesConv = lista.map(c => c.nome).join(", ");
      const existente = db.prepare("SELECT id, descricao FROM compromissos WHERE turma_id = ? AND loja IS ? AND cancelado_em IS NULL").get(turma.id, Number(loja) || null);
      if (existente) {
        db.prepare("UPDATE compromissos SET descricao = ?, atualizado_em = ? WHERE id = ?").run(`${existente.descricao}\nConvocados (acréscimo): ${nomesConv}.`, t, existente.id);
        notificar(gerentes, { chave: `trein-add:${turma.id}:${Date.now()}`, tipo: "treinamento", titulo: `Mais colaboradores convocados: ${tr.nome}`, texto: `${nomesConv} · ${quandoTxt(turma)}`, link: `#/agenda?c=${existente.id}`, popup: 1 });
      } else if (gerentes.length) {
        criarCompromisso(u, { titulo: `Treinamento: ${tr.nome}`, tipo: "treinamento", descricao: `Convocados da Loja ${loja}: ${nomesConv}.${tr.descricao ? `\n${tr.descricao}` : ""}`,
          data: turma.data, hora_inicio: turma.hora_inicio, hora_fim: turma.hora_fim, local: turma.local, loja: Number(loja), setor: null, lembrete_min: 1440, participantes: gerentes }, { origem: "treinamento", turma_id: turma.id });
        notificar(gerentes, { chave: `trein:${turma.id}:${loja}`, tipo: "treinamento", titulo: `Colaboradores convocados para ${tr.nome}`, texto: `${nomesConv} · ${quandoTxt(turma)}. Libere a equipe no horário.`, link: "#/agenda", popup: 0 });
      }
    });
    return novos.length;
  }
  app.post("/api/rh/turmas", perfis(...RH_ESCRITA), rota(req => {
    const b = req.body, tr = db.prepare("SELECT * FROM treinamentos WHERE id = ? AND ativo = 1").get(Number(b.treinamento_id));
    if (!tr) throw invalido("Escolha o treinamento.");
    if (!reDia.test(b.data || "") || b.data < D.hoje()) throw invalido("Informe uma data a partir de hoje.");
    if (!reHora.test(b.hora_inicio || "")) throw invalido("Informe o horário de início.");
    if (b.hora_fim && (!reHora.test(b.hora_fim) || b.hora_fim <= b.hora_inicio)) throw invalido("O horário de término precisa ser depois do início.");
    const res = tx(() => {
      const id = Number(db.prepare("INSERT INTO turmas (treinamento_id,data,hora_inicio,hora_fim,local,vagas,criado_por,criado_em) VALUES (?,?,?,?,?,?,?,?)").run(tr.id, b.data, b.hora_inicio, b.hora_fim || null, txt(b.local, 160), Number(b.vagas) || null, req.usuario.id, D.agora()).lastInsertRowid);
      const turma = db.prepare("SELECT * FROM turmas WHERE id = ?").get(id);
      const n = (b.colaboradores || []).length ? convocar(req.usuario, turma, b.colaboradores) : 0;
      return { id, convocados: n };
    });
    return { ok: true, ...res };
  }));
  app.post("/api/rh/turmas/:id/convocar", perfis(...RH_ESCRITA), rota(req => {
    const turma = db.prepare("SELECT * FROM turmas WHERE id = ?").get(Number(req.params.id)); if (!turma) throw naoEncontrado("Turma não encontrada.");
    if (turma.data < D.hoje()) throw invalido("Esta turma já passou. Crie uma nova data.");
    return { ok: true, convocados: tx(() => convocar(req.usuario, turma, req.body.colaboradores || [])) };
  }));
  app.post("/api/rh/inscricoes/:id", perfis(...RH_ESCRITA), rota(req => {
    const i = db.prepare("SELECT * FROM inscricoes WHERE id = ?").get(Number(req.params.id)); if (!i) throw naoEncontrado("Inscrição não encontrada.");
    const s = String(req.body.situacao || ""); if (!["convocado", "presente", "ausente", "concluido"].includes(s)) throw invalido("Situação inválida.");
    db.prepare("UPDATE inscricoes SET situacao = ?, atualizado_em = ?, atualizado_por = ? WHERE id = ?").run(s, D.agora(), req.usuario.id, i.id);
    return { ok: true };
  }));
  app.post("/api/rh/inscricoes/:id/reagendar", perfis(...RH_ESCRITA), rota(req => {
    const i = db.prepare("SELECT * FROM inscricoes WHERE id = ?").get(Number(req.params.id)); if (!i) throw naoEncontrado("Inscrição não encontrada.");
    const antiga = db.prepare("SELECT * FROM turmas WHERE id = ?").get(i.turma_id), nova = db.prepare("SELECT * FROM turmas WHERE id = ?").get(Number(req.body.turma_id));
    if (!nova || nova.treinamento_id !== antiga.treinamento_id || nova.id === antiga.id) throw invalido("Escolha outra data do mesmo treinamento.");
    if (nova.data < D.hoje()) throw invalido("Escolha uma data a partir de hoje.");
    tx(() => { db.prepare("UPDATE inscricoes SET situacao = 'reagendado', atualizado_em = ?, atualizado_por = ? WHERE id = ?").run(D.agora(), req.usuario.id, i.id); convocar(req.usuario, nova, [i.colaborador_id]); });
    return { ok: true };
  }));

  /* ================= 7. INTELIGÊNCIA COMERCIAL (2ª etapa) ================= */
  app.get("/api/comercial/status", perfis(...ADMIN), rota(() => ({
    integrado: false, registros: db.prepare("SELECT COUNT(*) n FROM faturamento_diario").get().n,
    mensagem: "Módulo previsto na arquitetura. A integração com o sistema de faturamento da rede será feita na segunda etapa."
  })));

  /* ---------- dados de demonstração ---------- */
  function semear() {
    if (process.env.ROTINA_DEMO === "0" || db.prepare("SELECT COUNT(*) n FROM colaboradores").get().n) return;
    const u = Object.fromEntries(db.prepare("SELECT email, id FROM usuarios").all().map(x => [x.email, x.id]));
    if (!u["rh@central.demo"]) return;
    const hj = D.hoje(), t = D.agora(), gid = n => u[`gerente.loja${n}@central.demo`], herc = u["hercules@central.demo"], pres = u["presidente@central.demo"], dir = u["diretoria1@central.demo"], rh = u["rh@central.demo"];
    tx(() => {
      // Agenda
      const mk = (por, v) => criarCompromisso({ id: por }, { descricao: "", hora_fim: null, local: "", loja: null, setor: null, lembrete_min: 60, ...v });
      mk(herc, { titulo: "Visita de alinhamento · Loja 2", tipo: "visita", data: D.addDias(hj, 1), hora_inicio: "09:00", hora_fim: "11:00", local: "Loja 2", loja: 2, participantes: [gid(2)], descricao: "Conferir preços da oferta e a escala da frente de caixa." });
      mk(dir, { titulo: "Reunião mensal de resultados", tipo: "reuniao", data: D.addDias(hj, 3), hora_inicio: "14:00", hora_fim: "16:00", local: "Escritório central", participantes: [herc, pres, ...[1, 2, 3, 4, 5, 6].map(gid)], descricao: "Encontro mensal com a Ello e o Val: resultados de dezembro e plano de janeiro." });
      mk(herc, { titulo: "Ação de Natal no açougue", tipo: "acao", data: D.addDias(hj, 2), hora_inicio: "08:00", local: "Lojas 1, 4 e 6", setor: "Açougue", participantes: [gid(1), gid(4), gid(6)], descricao: "Montagem das ilhas de cortes especiais e cartazes da oferta de fim de ano." });
      // Chuva de Ideias
      const idea = (por, loja, tipo, titulo, texto, setor, aprov) => { const id = Number(db.prepare("INSERT INTO ideias (tipo,titulo,texto,setor,loja,autor_id,criado_em,aprovada,aprovada_por,aprovada_em) VALUES (?,?,?,?,?,?,?,?,?,?)").run(tipo, titulo, texto, setor, loja, por, t, aprov ? 1 : 0, aprov ? dir : null, aprov ? t : null).lastInsertRowid); return id; };
      const i1 = idea(gid(4), 4, "acao_comercial", "Ilha de churrasco no fim de semana", "Montamos uma ilha com picanha, linguiça, pão de alho e carvão perto do açougue. O açougue vendeu 22% a mais no sábado em relação ao anterior.", "Açougue", true);
      idea(gid(1), 1, "boa_pratica", "Teste das balanças às 7h30", "O encarregado da padaria testa todas as balanças com o peso de 1 kg antes de abrir e anota na folha. Acabaram as reclamações de peso.", "Padaria", false);
      idea(gid(6), 6, "ideia", "Cartaz da oferta com QR code", "Colocar um QR code no cartaz da oferta para o cliente ver as receitas com o produto.", "Reposição", false);
      db.prepare("INSERT INTO ideia_curtidas (ideia_id,usuario_id,em) VALUES (?,?,?)").run(i1, herc, t);
      db.prepare("INSERT INTO ideia_comentarios (ideia_id,usuario_id,texto,em) VALUES (?,?,?,?)").run(i1, herc, "Ótimo resultado. Vamos levar para as Lojas 2 e 5 no próximo fim de semana.", t);
      // Palavra do Presidente
      const cid = Number(db.prepare("INSERT INTO comunicados (titulo,texto,publico,autor_id,criado_em) VALUES (?,?,?,?,?)").run("Boas-vindas à nova rotina das lojas",
        "Equipe Mercadão Central,\n\nA partir deste mês, toda a rede usa o sistema Rotina do Gerente. Ele é a nossa forma de garantir loja aberta no padrão, preço certo, oferta sinalizada e cliente bem atendido, todos os dias.\n\nConto com cada gerente para preencher o checklist no próprio dia e com o Hércules para responder cada demanda.\n\nObrigado pelo empenho de todos.",
        JSON.stringify({ perfis: [], lojas: [] }), pres, t).lastInsertRowid);
      destinatariosDe({ perfis: [], lojas: [] }, pres).forEach(d => db.prepare("INSERT INTO comunicado_destinatarios (comunicado_id,usuario_id,ciente_em) VALUES (?,?,?)").run(cid, d, [gid(1), gid(4), dir].includes(d) ? t : null));
      // Central de RH
      const nomesCol = [["Ana Souza", "Operadora de caixa", "Frente de caixa"], ["Bruno Lima", "Açougueiro", "Açougue"], ["Carla Mendes", "Padeira", "Padaria"], ["Diego Alves", "Repositor", "Reposição"], ["Elaine Rocha", "Auxiliar de FLV", "Hortifrúti"]];
      const sobren = ["Pereira", "Santos", "Oliveira", "Costa", "Ribeiro", "Martins"];
      const insC = db.prepare("INSERT INTO colaboradores (nome,loja,cargo,setor,admissao,criado_em) VALUES (?,?,?,?,?,?)");
      for (let l = 1; l <= 6; l++) nomesCol.forEach(([n, c, s]) => insC.run(`${n.split(" ")[0]} ${sobren[l - 1]}`, l, c, s, "2025-03-01", t));
      const insT = db.prepare("INSERT INTO treinamentos (nome,descricao,obrigatorio,setores,carga_horas,criado_em) VALUES (?,?,?,?,?,?)");
      const tAt = Number(insT.run("Atendimento: as 5 condutas do anfitrião", "Receber, escutar, levar, assumir e fechar bem.", 1, "[]", 2, t).lastInsertRowid);
      const tMan = Number(insT.run("Boas práticas de manipulação de alimentos", "Higiene, temperatura, validade e contaminação cruzada.", 1, JSON.stringify(["Açougue", "Padaria", "Hortifrúti"]), 4, t).lastInsertRowid);
      insT.run("Operação de caixa e fechamento", "PDV, troco, sangria e fechamento do caixa.", 1, JSON.stringify(["Frente de caixa"]), 3, t);
      insT.run("Segurança e uso de extintores", "Rotas de fuga e uso correto dos extintores.", 0, "[]", 1, t);
      const turma = (tr, data, local) => Number(db.prepare("INSERT INTO turmas (treinamento_id,data,hora_inicio,hora_fim,local,criado_por,criado_em) VALUES (?,?,?,?,?,?,?)").run(tr, data, "08:00", "10:00", local, rh, t).lastInsertRowid);
      const tp = turma(tAt, D.addDias(hj, -10), "Escritório central");
      const cols = db.prepare("SELECT * FROM colaboradores").all();
      cols.filter(c => c.loja <= 3).forEach((c, k) => db.prepare("INSERT INTO inscricoes (turma_id,colaborador_id,situacao,atualizado_em,atualizado_por) VALUES (?,?,?,?,?)").run(tp, c.id, k % 6 === 4 ? "ausente" : "concluido", t, rh));
      const tf = turma(tMan, D.addDias(hj, 5), "Loja 1 · sala de treinamento");
      convocar({ id: rh }, db.prepare("SELECT * FROM turmas WHERE id = ?").get(tf), cols.filter(c => ["Açougue", "Padaria"].includes(c.setor) && c.loja <= 2).map(c => c.id));
    });
  }

  return { lembretes, semear, notificar };
};
