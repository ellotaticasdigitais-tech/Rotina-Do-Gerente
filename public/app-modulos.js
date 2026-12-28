"use strict";
/* Rotina do Gerente — Agenda Viva, Chuva de Ideias, Palavra do Presidente, Central de RH,
   central de notificações e Inteligência Comercial (estrutura). */

const TIPO_COMP = { reuniao: ["Reunião", "c-reuniao"], treinamento: ["Treinamento", "c-trein"], visita: ["Visita", "c-visita"], acao: ["Ação", "c-acao"], outro: ["Compromisso", "c-outro"] };
const RESP = { confirmado: ["Confirmado", "ok"], recusado: ["Não vai", "ruim"], pendente: ["Aguardando", "zero"] };
const SETORES_M = ["Açougue", "Padaria", "Hortifrúti", "Frente de caixa", "Reposição", "Depósito e recebimento", "Loja geral", "Administrativo"];
const TIPO_IDEIA = { ideia: "Ideia ou sugestão", boa_pratica: "Boa prática", acao_comercial: "Ação comercial com resultado", depoimento: "Depoimento ou conquista" };
const NOTIF = {
  agenda: ["Novo compromisso", "meio", "agenda"], agenda_alterada: ["Agenda alterada", "meio", "agenda"], agenda_cancelada: ["Compromisso cancelado", "ruim", "agenda"], lembrete: ["Lembrete", "lima", "agenda"],
  comunicado: ["Comunicado", "ok", "comunicado"], treinamento: ["Treinamento", "lima", "treinamento"], ideia: ["Chuva de Ideias", "zero", "ideia"],
  vencida: ["Prazo vencido", "ruim", "pendencia"], nova: ["Nova demanda", "meio", "pendencia"], resposta: ["Resposta do Hércules", "ok", "pendencia"], senha: ["Conta", "zero", "outros"]
};
const horaBR = h => h ? h.replace(":", "h") : "";
const kb = n => n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const nomeDaPessoa = p => `${p.nome}${p.perfil === "gerente" ? ` · Loja ${p.loja}` : ` · ${PERFIL[p.perfil] || p.perfil}`}`;

/* ---------- arquivos (fotos, vídeos e documentos) ---------- */
function lerArquivos(input) {
  return Promise.all([...input.files].map(f => new Promise((ok, falha) => {
    if (f.size > 8 * 1024 * 1024) return falha(new Error(`O arquivo ${f.name} passa de 8 MB.`));
    const r = new FileReader(); r.onload = () => ok({ nome: f.name, mime: f.type || "application/octet-stream", base64: String(r.result).split(",")[1] }); r.onerror = () => falha(new Error(`Não foi possível ler ${f.name}.`)); r.readAsDataURL(f);
  })));
}
function anexoEl(a) {
  const box = h("div", { class: "anexo" }, h("span", { class: "meta", text: `Carregando ${a.nome}…` }));
  api(`/anexos/${a.id}`).then(x => {
    if (x.mime.startsWith("image/")) box.replaceChildren(h("img", { src: x.dataUrl, alt: x.nome, loading: "lazy" }));
    else if (x.mime.startsWith("video/")) box.replaceChildren(h("video", { src: x.dataUrl, controls: true, preload: "metadata" }));
    else box.replaceChildren(h("a", { class: "bt", href: x.dataUrl, download: x.nome, text: `Baixar ${x.nome} (${kb(a.tamanho)})` }));
  }).catch(e => box.replaceChildren(h("span", { class: "meta", text: e.message })));
  return box;
}
const anexosEl = lista => lista && lista.length ? h("div", { class: "anexos" }, ...lista.map(anexoEl)) : null;
const campoArquivos = id => h("input", { type: "file", id, multiple: true, accept: "image/*,video/mp4,video/webm,video/quicktime,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" });

/* ================= Pop-ups: comunicados e avisos ================= */
let popupAberto = false, ultimoPopup = 0;
async function verificarPopups(forcar) {
  if (!S.me || popupAberto || document.querySelector("dialog[open]")) return;
  if (!forcar && Date.now() - ultimoPopup < 20000) return;
  ultimoPopup = Date.now();
  try {
    const { comunicados } = await api("/comunicados/pendentes");
    if (comunicados.length) { popupAberto = true; await mostrarComunicado(comunicados[0]); popupAberto = false; ultimoPopup = 0; return verificarPopups(true); }
    const { notificacoes } = await api("/notificacoes/popup");
    if (notificacoes.length) {
      popupAberto = true;
      const agenda = notificacoes.some(n => ["agenda", "agenda_alterada", "agenda_cancelada", "lembrete", "treinamento"].includes(n.tipo));
      const d = modal(agenda ? "Sua agenda mudou" : "Novos avisos", h("div", { class: "form" },
        h("div", { class: "lista-pend" }, ...notificacoes.map(n => h("div", { class: "nota" }, h("b", { text: n.titulo }), n.texto))),
        h("div", { class: "bts" }, h("a", { class: "bt prim", href: notificacoes[0].link || "#/agenda", text: agenda ? "Abrir a agenda" : "Ver", onclick: () => d.close() }), h("button", { class: "bt", text: "Depois", onclick: () => d.close() }))),
        { aoFechar: () => { popupAberto = false; } });
    }
  } catch (e) { popupAberto = false; }
}
function mostrarComunicado(c) {
  return new Promise(fim => {
    const bt = h("button", { class: "bt prim bloco", text: "Estou ciente" });
    const msg = h("div", { "aria-live": "assertive" });
    const d = h("dialog", { class: "dlg-comunicado", "aria-label": c.titulo },
      h("div", { class: "modal-in" },
        h("span", { class: "eyebrow-c", text: "Palavra do Presidente · comunicado oficial" }),
        h("h2", { text: c.titulo }), h("p", { class: "meta", text: `${c.autor} · ${quando(c.criado_em)}` }),
        h("div", { class: "texto-c", text: c.texto }), anexosEl(c.anexos),
        h("p", { class: "estado", text: "Para continuar, confirme que leu este comunicado." }), msg, bt));
    d.addEventListener("cancel", e => e.preventDefault()); // não fecha com Esc: a confirmação é obrigatória
    bt.addEventListener("click", async () => {
      bt.disabled = true;
      try { await api(`/comunicados/${c.id}/ciente`, { method: "POST", body: {} }); d.close(); d.remove(); toast("Leitura confirmada"); fim(); }
      catch (e) { bt.disabled = false; msg.replaceChildren(h("div", { class: "aviso erro", text: e.message })); }
    });
    document.body.append(d); d.showModal();
  });
}
setInterval(() => verificarPopups(), 60000);

/* ================= Central de notificações ================= */
async function telaNotificacoes(main) {
  const filtro = qs().get("f") || "";
  main.append(h("div", { class: "rodape" }, h("h2", { class: "pg-titulo" }, "Central de notificações", h("small", { text: "Compromissos, comunicados, treinamentos, pendências e publicações em um só lugar." })),
    h("button", { class: "bt", text: "Marcar todas como lidas", onclick: async () => { await api("/notificacoes/lidas", { method: "POST", body: {} }); S.naoLidas = 0; rotear(); } })));
  const [r, c] = await Promise.all([api("/notificacoes"), api("/central")]);
  if (c.compromissos.length || c.comunicados.length) {
    const box = h("section", { class: "caixa", style: "border-left:4px solid var(--laranja)" }, h("h3", { text: "Aguardando sua confirmação" }));
    c.comunicados.forEach(x => box.append(h("div", { class: "conf-linha" }, h("span", {}, h("b", { text: "Comunicado: " }), x.titulo), h("button", { class: "bt prim", text: "Ler e confirmar", onclick: () => verificarPopups(true) }))));
    c.compromissos.forEach(x => box.append(h("div", { class: "conf-linha" }, h("span", {}, h("b", { text: `${TIPO_COMP[x.tipo][0]}: ` }), `${x.titulo} · ${dataBR(x.data)} às ${x.hora_inicio}`),
      h("span", { class: "bts" }, h("button", { class: "bt prim", text: "Confirmar presença", onclick: async () => { await responderComp(x.id, "confirmado"); rotear(); } }), h("button", { class: "bt", text: "Não poderei ir", onclick: async () => { await responderComp(x.id, "recusado"); rotear(); } })))));
    main.append(box);
  }
  const grupos = [["", "Todas"], ["agenda", "Compromissos e agenda"], ["comunicado", "Comunicados"], ["treinamento", "Treinamentos"], ["pendencia", "Pendências"], ["ideia", "Publicações"]];
  main.append(h("div", { class: "chips", role: "group", "aria-label": "Filtrar avisos" }, ...grupos.map(([k, t]) => h("a", { class: "chip", href: `#/notificacoes${k ? "?f=" + k : ""}`, "aria-pressed": k === filtro ? "true" : "false", text: t }))));
  const lista = r.notificacoes.filter(n => !filtro || (NOTIF[n.tipo] || [, , "outros"])[2] === filtro);
  if (!lista.length) return main.append(vazio("Nada por aqui", "Os avisos deste tipo aparecem nesta tela."));
  main.append(h("div", { class: "lista-pend" }, ...lista.map(n => { const [rot, cls] = NOTIF[n.tipo] || ["Aviso", "zero"];
    return h("a", { class: "pend " + (cls === "ruim" ? "atrasada" : ""), href: n.link || "#/notificacoes", style: n.lida_em ? "opacity:.65" : "",
      onclick: () => { if (!n.lida_em) api(`/notificacoes/${n.id}/lida`, { method: "POST", body: {} }).then(() => { S.naoLidas = Math.max(0, S.naoLidas - 1); }); } },
      h("div", { class: "tags" }, h("span", { class: "pill " + cls, text: rot }), n.lida_em ? null : h("span", { class: "pill lima", text: "Nova" })),
      h("div", { class: "t", text: n.titulo }), h("div", { text: n.texto }), h("div", { class: "m" }, h("span", { text: quando(n.criado_em) }), n.link ? h("span", { text: "Abrir ›" }) : null)); })));
}

/* ================= 1. AGENDA VIVA ================= */
const responderComp = (id, resposta) => api(`/agenda/${id}/resposta`, { method: "POST", body: { resposta } }).then(() => toast(resposta === "confirmado" ? "Presença confirmada" : "Resposta registrada"));
async function telaAgenda(main) {
  const q = qs(), visao = ["dia", "semana", "mes"].includes(q.get("v")) ? q.get("v") : "semana", ref = /^\d{4}-\d{2}-\d{2}$/.test(q.get("d") || "") ? q.get("d") : S.hoje;
  const f = { loja: q.get("loja") || "", setor: q.get("setor") || "", tipo: q.get("tipo") || "", todos: q.get("todos") || "" };
  const ir = mud => irPara("#/agenda", { v: visao, d: ref, ...f, ...mud });
  let ini, fim, titulo, ant, prox;
  if (visao === "dia") { ini = fim = ref; titulo = cap(dataLonga(ref)); ant = addDias(ref, -1); prox = addDias(ref, 1); }
  else if (visao === "semana") { const ds = diasDaSemana(ref); ini = ds[0]; fim = ds[6]; titulo = `Semana de ${dataCurta(ini)} a ${dataCurta(fim)}`; ant = addDias(ref, -7); prox = addDias(ref, 7); }
  else { const m = ref.slice(0, 7); ini = segunda(`${m}-01`); fim = addDias(segunda(diasDoMes(m).at(-1)), 6); titulo = mesLongo(m); ant = `${addMes(m, -1)}-01`; prox = `${addMes(m, 1)}-01`; }
  main.append(h("div", { class: "rodape" }, h("h2", { class: "pg-titulo" }, "Agenda Viva", h("small", { text: "Reuniões, treinamentos, visitas e ações da rede. Confirme sua presença em cada compromisso." })),
    h("button", { class: "bt prim", text: "+ Novo compromisso", onclick: () => formCompromisso(null, ref) })));
  const lj = h("select", { id: "ag-loja", onchange: e => ir({ loja: e.target.value }) }, h("option", { value: "", text: "Todas" }), ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` }))); lj.value = f.loja;
  const st = h("select", { id: "ag-setor", onchange: e => ir({ setor: e.target.value }) }, h("option", { value: "", text: "Todos" }), ...SETORES_M.map(x => h("option", { value: x, text: x }))); st.value = f.setor;
  const tp = h("select", { id: "ag-tipo", onchange: e => ir({ tipo: e.target.value }) }, h("option", { value: "", text: "Todos" }), ...Object.entries(TIPO_COMP).map(([k, [t]]) => h("option", { value: k, text: t }))); tp.value = f.tipo;
  main.append(h("div", { class: "filtros" },
    h("div", { class: "campo" }, "Visão", h("div", { class: "seg", role: "group" }, ...[["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]].map(([v, t]) => h("button", { type: "button", "aria-pressed": v === visao ? "true" : "false", text: t, onclick: () => ir({ v }) })))),
    h("label", { for: "ag-loja" }, "Loja", lj), h("label", { for: "ag-setor" }, "Setor", st), h("label", { for: "ag-tipo" }, "Tipo", tp),
    ehAdmin() ? h("label", { style: "flex-direction:row;align-items:center;gap:8px;min-height:44px" }, h("input", { type: "checkbox", checked: f.todos === "1", style: "width:20px;height:20px;min-height:auto", onchange: e => ir({ todos: e.target.checked ? "1" : "" }) }), "Ver a agenda de toda a rede") : null));
  main.append(navPeriodo({ titulo, ant: `#/agenda?${new URLSearchParams({ v: visao, d: ant, ...f })}`, prox: `#/agenda?${new URLSearchParams({ v: visao, d: prox, ...f })}`, hoje: ref !== S.hoje ? `#/agenda?${new URLSearchParams({ v: visao, d: S.hoje, ...f })}` : null }));
  const area = h("div", {}, carregando()); main.append(area);
  const r = await api("/agenda?" + new URLSearchParams(Object.entries({ inicio: ini, fim, ...f }).filter(([, v]) => v)));
  const porDia = {}; r.compromissos.forEach(c => (porDia[c.data] = porDia[c.data] || []).push(c));
  const chip = c => h("button", { class: `ag-chip ${TIPO_COMP[c.tipo][1]}${c.minha_resposta === "pendente" ? " pend" : ""}`, title: `${TIPO_COMP[c.tipo][0]} · ${c.titulo}`, onclick: () => abrirCompromisso(c.id) },
    h("b", { text: c.hora_inicio }), ` ${c.titulo}`);
  const cartao = c => h("button", { class: `ag-card ${TIPO_COMP[c.tipo][1]}`, onclick: () => abrirCompromisso(c.id) },
    h("div", { class: "tags" }, h("span", { class: "pill tipo", text: TIPO_COMP[c.tipo][0] }), c.minha_resposta ? h("span", { class: "pill " + RESP[c.minha_resposta][1], text: c.minha_resposta === "pendente" ? "A confirmar" : RESP[c.minha_resposta][0] }) : null),
    h("b", { class: "t", text: c.titulo }), h("span", { class: "m", text: `${c.hora_inicio}${c.hora_fim ? `–${c.hora_fim}` : ""}${c.local ? ` · ${c.local}` : ""}${c.loja ? ` · Loja ${c.loja}` : ""}` }),
    h("span", { class: "m", text: `${c.confirmados} de ${c.participantes.length} confirmaram · agendado por ${c.criado_por_nome}` }));
  if (visao === "mes") {
    const m = ref.slice(0, 7), dias = []; for (let d = ini; d <= fim; d = addDias(d, 1)) dias.push(d);
    area.replaceChildren(h("div", { class: "ag-mes" }, ...DIAS3.slice(1).concat(DIAS3[0]).map(d => h("div", { class: "cab", text: d })),
      ...dias.map(d => { const lista = porDia[d] || [];
        return h("div", { class: "ag-dia" + (d === S.hoje ? " hoje" : "") + (d.slice(0, 7) !== m ? " fora" : "") },
          h("a", { class: "n", href: `#/agenda?${new URLSearchParams({ v: "dia", d, ...f })}`, text: String(Number(d.slice(8))) }), ...lista.slice(0, 3).map(chip),
          lista.length > 3 ? h("a", { class: "mais", href: `#/agenda?${new URLSearchParams({ v: "dia", d, ...f })}`, text: `+${lista.length - 3}` }) : null); })));
  } else {
    const dias = []; for (let d = ini; d <= fim; d = addDias(d, 1)) dias.push(d);
    area.replaceChildren(h("div", { class: visao === "semana" ? "ag-semana" : "" }, ...dias.map(d => h("section", { class: "ag-col" + (d === S.hoje ? " hoje" : "") },
      h("h3", {}, h("span", { text: visao === "semana" ? DIAS3[diaSemana(d)] : cap(DIAS[diaSemana(d)]) }), h("small", { text: dataCurta(d) })),
      ...(porDia[d] || []).map(cartao), (porDia[d] || []).length ? null : h("p", { class: "meta", text: "Sem compromissos" })))));
  }
  area.append(h("div", { class: "legenda", style: "margin-top:10px" }, ...Object.values(TIPO_COMP).map(([t, cls]) => h("span", {}, h("span", { class: `st-ic ${cls}` }), t))));
  const abrir = q.get("c"); if (abrir) abrirCompromisso(Number(abrir));
}
async function abrirCompromisso(id) {
  let c; try { c = (await api(`/agenda/${id}`)).compromisso; } catch (e) { return toast(e.message, "erro"); }
  const corpo = h("div", { class: "form" },
    h("div", { class: "tags", style: "display:flex;gap:6px;flex-wrap:wrap" }, h("span", { class: `pill tipo ${TIPO_COMP[c.tipo][1]}`, text: TIPO_COMP[c.tipo][0] }), c.cancelado ? h("span", { class: "pill ruim", text: "Cancelado" }) : null, c.loja ? h("span", { class: "pill lima", text: `Loja ${c.loja}` }) : null, c.setor ? h("span", { class: "pill neutro", text: c.setor }) : null),
    h("dl", { class: "dl" }, h("dt", { text: "Quando" }), h("dd", { text: `${cap(dataLonga(c.data))}, ${c.hora_inicio}${c.hora_fim ? ` às ${c.hora_fim}` : ""}` }),
      c.local ? [h("dt", { text: "Local" }), h("dd", { text: c.local })] : null,
      h("dt", { text: "Agendado por" }), h("dd", { text: c.criado_por_nome }),
      c.descricao ? [h("dt", { text: "Detalhes" }), h("dd", { style: "white-space:pre-wrap", text: c.descricao })] : null,
      c.cancelado ? [h("dt", { text: "Cancelamento" }), h("dd", { text: `${quando(c.cancelado_em)}${c.motivo_cancelamento ? ` · ${c.motivo_cancelamento}` : ""}` })] : null),
    h("h3", { class: "sub-h", text: `Participantes (${c.confirmados} de ${c.participantes.length} confirmaram)` }),
    h("div", { class: "lista-comp" }, ...c.participantes.map(p => h("div", {}, h("span", { text: p.nome }), h("span", { class: "pill " + RESP[p.resposta][1], text: RESP[p.resposta][0] })))));
  const bts = h("div", { class: "bts" });
  if (!c.cancelado && c.minha_resposta) {
    bts.append(h("button", { class: "bt prim", text: c.minha_resposta === "confirmado" ? "Presença confirmada ✓" : "Confirmar presença", disabled: c.minha_resposta === "confirmado", onclick: async () => { await responderComp(c.id, "confirmado"); d.close(); rotear(); } }),
      h("button", { class: "bt", text: "Não poderei ir", disabled: c.minha_resposta === "recusado", onclick: async () => { await responderComp(c.id, "recusado"); d.close(); rotear(); } }));
  }
  if (!c.cancelado && c.pode_editar) {
    bts.append(h("button", { class: "bt", text: "Editar", onclick: () => { d.close(); formCompromisso(c); } }),
      h("button", { class: "bt alerta", text: "Cancelar compromisso", onclick: async () => {
        const motivo = prompt("Motivo do cancelamento (opcional):", ""); if (motivo === null) return;
        try { await api(`/agenda/${c.id}/cancelar`, { method: "POST", body: { motivo } }); toast("Compromisso cancelado"); d.close(); rotear(); } catch (e) { toast(e.message, "erro"); } } }));
  }
  bts.append(h("button", { class: "bt", text: "Fechar", onclick: () => d.close() }));
  corpo.append(bts);
  const d = modal(c.titulo, corpo);
}
async function seletorPessoas(marcados = []) {
  const { pessoas } = await api("/pessoas"), sel = new Set(marcados);
  const grupos = [["Presidência e diretoria", p => ["diretoria", "presidencia"].includes(p.perfil)], ["Hércules", p => p.perfil === "geral"], ["RH", p => p.perfil === "rh"], ["Gerentes de loja", p => p.perfil === "gerente"]];
  const box = h("div", { class: "pessoas" }, ...grupos.map(([t, fn]) => { const lista = pessoas.filter(p => p.id !== S.me.id && fn(p)); if (!lista.length) return null;
    return h("fieldset", {}, h("legend", { text: t }), ...lista.map(p => h("label", { class: "chk" }, h("input", { type: "checkbox", value: String(p.id), checked: sel.has(p.id) }), nomeDaPessoa(p)))); }));
  box.valor = () => [...box.querySelectorAll("input:checked")].map(i => Number(i.value));
  return box;
}
async function formCompromisso(c, dataPadrao) {
  const ed = !!c, v = c || { titulo: "", tipo: "reuniao", data: dataPadrao && dataPadrao >= S.hoje ? dataPadrao : S.hoje, hora_inicio: "09:00", hora_fim: "", local: "", loja: S.me.perfil === "gerente" ? S.me.loja : "", setor: "", lembrete_min: 60, descricao: "" };
  const titulo = h("input", { id: "cf-t", value: v.titulo, required: true }), tipo = h("select", { id: "cf-tipo" }, ...Object.entries(TIPO_COMP).map(([k, [t]]) => h("option", { value: k, text: t }))); tipo.value = v.tipo;
  const data = h("input", { id: "cf-d", type: "date", value: v.data, min: ed ? undefined : S.hoje }), hi = h("input", { id: "cf-hi", type: "time", value: v.hora_inicio }), hf = h("input", { id: "cf-hf", type: "time", value: v.hora_fim || "" });
  const local = h("input", { id: "cf-l", value: v.local || "", placeholder: "Loja, sala ou link da reunião" });
  const loja = h("select", { id: "cf-loja" }, h("option", { value: "", text: "Rede (todas)" }), ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` }))); loja.value = v.loja ? String(v.loja) : "";
  const setor = h("select", { id: "cf-s" }, h("option", { value: "", text: "Nenhum" }), ...SETORES_M.map(x => h("option", { value: x, text: x }))); setor.value = v.setor || "";
  const lemb = h("select", { id: "cf-lb" }, ...[[0, "Sem lembrete"], [15, "15 minutos antes"], [30, "30 minutos antes"], [60, "1 hora antes"], [120, "2 horas antes"], [1440, "Só no dia anterior"]].map(([m, t]) => h("option", { value: String(m), text: t }))); lemb.value = String(v.lembrete_min);
  const desc = h("textarea", { id: "cf-desc", placeholder: "Pauta, objetivo ou o que levar" }); desc.value = v.descricao || "";
  const pessoas = await seletorPessoas(ed ? c.participantes.map(p => p.usuario_id) : []);
  const msg = h("div", { "aria-live": "assertive" });
  const d = modal(ed ? "Editar compromisso" : "Novo compromisso", h("form", { class: "form", onsubmit: async e => {
    e.preventDefault(); msg.replaceChildren();
    const body = { titulo: titulo.value, tipo: tipo.value, data: data.value, hora_inicio: hi.value, hora_fim: hf.value || null, local: local.value, loja: loja.value || null, setor: setor.value || null, lembrete_min: Number(lemb.value), descricao: desc.value, participantes: pessoas.valor() };
    try { if (ed) await api(`/agenda/${c.id}`, { method: "PATCH", body }); else await api("/agenda", { method: "POST", body }); d.close(); toast(ed ? "Compromisso atualizado e participantes avisados" : "Compromisso agendado e participantes avisados"); rotear(); }
    catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); }
  } },
    h("label", { class: "campo", for: "cf-t" }, "Título", titulo),
    h("div", { class: "linha" }, h("label", { class: "campo", for: "cf-tipo" }, "Tipo", tipo), h("label", { class: "campo", for: "cf-d" }, "Data", data)),
    h("div", { class: "linha" }, h("label", { class: "campo", for: "cf-hi" }, "Início", hi), h("label", { class: "campo", for: "cf-hf" }, "Término", hf)),
    h("label", { class: "campo", for: "cf-l" }, "Local", local),
    h("div", { class: "linha" }, h("label", { class: "campo", for: "cf-loja" }, "Loja", loja), h("label", { class: "campo", for: "cf-s" }, "Setor", setor)),
    h("label", { class: "campo", for: "cf-lb" }, "Lembrete", lemb), h("label", { class: "campo", for: "cf-desc" }, "Detalhes", desc),
    h("div", { class: "campo" }, "Participantes", h("p", { class: "estado", style: "text-transform:none;letter-spacing:0;font-weight:500", text: "Cada participante recebe o compromisso na agenda e um aviso para confirmar presença." }), pessoas),
    msg, h("div", { class: "bts" }, h("button", { class: "bt prim", text: ed ? "Salvar alterações" : "Agendar" }), h("button", { class: "bt", type: "button", text: "Cancelar", onclick: () => d.close() }))));
}

/* ================= 2. CHUVA DE IDEIAS ================= */
async function telaIdeias(main) {
  const q = qs(), tipo = q.get("tipo") || "", aprovadas = q.get("aprovadas") || "";
  main.append(h("div", { class: "rodape" }, h("h2", { class: "pg-titulo" }, "Chuva de Ideias", h("small", { text: "Boas práticas, ideias e ações que deram certo numa loja e podem servir para toda a rede." })),
    h("button", { class: "bt prim", text: "+ Compartilhar", onclick: () => formIdeia() })));
  main.append(h("div", { class: "chips", role: "group" }, h("a", { class: "chip", href: "#/ideias", "aria-pressed": !tipo && !aprovadas ? "true" : "false", text: "Todas" }),
    h("a", { class: "chip", href: "#/ideias?aprovadas=1", "aria-pressed": aprovadas ? "true" : "false", text: "Aprovadas para replicar" }),
    ...Object.entries(TIPO_IDEIA).map(([k, t]) => h("a", { class: "chip", href: `#/ideias?tipo=${k}`, "aria-pressed": tipo === k ? "true" : "false", text: t }))));
  const r = await api("/ideias?" + new URLSearchParams(Object.entries({ tipo, aprovadas }).filter(([, v]) => v)));
  if (!r.ideias.length) return main.append(vazio("Nenhuma publicação ainda", "Compartilhe uma boa prática ou uma ideia da sua loja."));
  main.append(h("div", { class: "feed" }, ...r.ideias.map(i => cartaoIdeia(i, false))));
}
function cartaoIdeia(i, completo) {
  const curtir = h("button", { class: "bt" + (i.curti ? " prim" : ""), "aria-pressed": i.curti ? "true" : "false", text: `Curtir · ${i.curtidas}`, onclick: async () => {
    try { const x = await api(`/ideias/${i.id}/curtir`, { method: "POST", body: {} }); i.curti = !i.curti; i.curtidas = x.curtidas; curtir.textContent = `Curtir · ${x.curtidas}`; curtir.classList.toggle("prim", i.curti); curtir.setAttribute("aria-pressed", String(i.curti)); } catch (e) { toast(e.message, "erro"); } } });
  return h("article", { class: "ideia" + (i.aprovada ? " aprovada" : "") },
    h("div", { class: "tags" }, h("span", { class: "pill neutro", text: i.tipo_nome }), i.aprovada ? h("span", { class: "pill lima", text: "Aprovada pela diretoria · replicar na rede" }) : null, i.setor ? h("span", { class: "pill zero", text: i.setor }) : null),
    h("h3", {}, completo ? i.titulo : h("a", { href: `#/ideia/${i.id}`, text: i.titulo })),
    h("p", { class: "meta", text: `${i.autor}${i.loja ? ` · Loja ${i.loja}` : ""} · ${quando(i.criado_em)}` }),
    h("p", { class: "texto-i" + (completo ? "" : " curto"), text: i.texto }),
    anexosEl(i.anexos),
    h("div", { class: "bts" }, curtir, completo ? null : h("a", { class: "bt", href: `#/ideia/${i.id}`, text: `Comentários · ${i.comentarios}` }),
      i.pode_aprovar ? h("button", { class: "bt", text: i.aprovada ? "Retirar aprovação" : "Aprovar para replicar na rede", onclick: async () => { await api(`/ideias/${i.id}/aprovar`, { method: "POST", body: { aprovar: !i.aprovada } }); toast(i.aprovada ? "Aprovação retirada" : "Aprovada e divulgada para a rede"); rotear(); } }) : null,
      i.pode_remover ? h("button", { class: "bt", text: "Remover", onclick: async () => { if (!confirm("Remover esta publicação?")) return; await api(`/ideias/${i.id}/remover`, { method: "POST", body: {} }); toast("Publicação removida"); location.hash = "#/ideias"; } }) : null));
}
async function telaIdeia(main, m) {
  const r = await api(`/ideias/${m[1]}`);
  main.append(h("a", { href: "#/ideias", class: "link-bt", text: "‹ Chuva de Ideias" }), cartaoIdeia(r.ideia, true));
  const t = h("textarea", { id: "cm-t", placeholder: "Escreva um comentário" }), msg = h("div", { "aria-live": "assertive" });
  main.append(h("h2", { class: "sec-titulo", text: `Comentários (${r.comentarios.length})` }),
    r.comentarios.length ? h("div", { class: "lista-pend" }, ...r.comentarios.map(c => h("div", { class: "nota" }, c.texto, h("small", { text: `${c.autor} · ${quando(c.em)}` })))) : h("p", { class: "estado", text: "Seja o primeiro a comentar." }),
    h("form", { class: "caixa form", onsubmit: async e => { e.preventDefault(); msg.replaceChildren(); try { await api(`/ideias/${r.ideia.id}/comentarios`, { method: "POST", body: { texto: t.value } }); toast("Comentário publicado"); rotear(); } catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); } } },
      h("label", { class: "campo", for: "cm-t" }, "Comentar", t), msg, h("button", { class: "bt prim", text: "Publicar comentário" })));
}
function formIdeia() {
  const tipo = h("select", { id: "id-tipo" }, ...Object.entries(TIPO_IDEIA).map(([k, t]) => h("option", { value: k, text: t })));
  const titulo = h("input", { id: "id-t" }), texto = h("textarea", { id: "id-x", style: "min-height:120px", placeholder: "O que foi feito, em qual loja, quem fez e qual foi o resultado" });
  const setor = h("select", { id: "id-s" }, h("option", { value: "", text: "Nenhum" }), ...SETORES_M.map(x => h("option", { value: x, text: x })));
  const loja = h("select", { id: "id-l" }, h("option", { value: "", text: "Rede" }), ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` })));
  const arq = campoArquivos("id-a"), msg = h("div", { "aria-live": "assertive" }), bt = h("button", { class: "bt prim", text: "Publicar" });
  const d = modal("Compartilhar na Chuva de Ideias", h("form", { class: "form", onsubmit: async e => {
    e.preventDefault(); msg.replaceChildren(); bt.disabled = true; bt.textContent = "Enviando…";
    try { const anexos = await lerArquivos(arq); await api("/ideias", { method: "POST", body: { tipo: tipo.value, titulo: titulo.value, texto: texto.value, setor: setor.value || null, loja: loja.value || null, anexos } }); d.close(); toast("Publicado"); rotear(); }
    catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); bt.disabled = false; bt.textContent = "Publicar"; }
  } },
    h("div", { class: "linha" }, h("label", { class: "campo", for: "id-tipo" }, "Tipo", tipo), h("label", { class: "campo", for: "id-s" }, "Setor", setor)),
    S.me.perfil === "gerente" ? null : h("label", { class: "campo", for: "id-l" }, "Unidade de origem", loja),
    h("label", { class: "campo", for: "id-t" }, "Título", titulo), h("label", { class: "campo", for: "id-x" }, "Descrição", texto),
    h("label", { class: "campo", for: "id-a" }, "Fotos, vídeos ou documentos (até 5, máx. 8 MB cada)", arq),
    msg, h("div", { class: "bts" }, bt, h("button", { class: "bt", type: "button", text: "Cancelar", onclick: () => d.close() }))));
}

/* ================= 3. PALAVRA DO PRESIDENTE ================= */
async function telaComunicados(main) {
  const r = await api("/comunicados");
  main.append(h("div", { class: "rodape" }, h("h2", { class: "pg-titulo" }, "Palavra do Presidente", h("small", { text: r.podePublicar ? "Comunicados oficiais da presidência e da diretoria, com acompanhamento de quem confirmou a leitura." : "Comunicados oficiais da presidência e da diretoria." })),
    r.podePublicar ? h("button", { class: "bt prim", text: "+ Novo comunicado", onclick: () => formComunicado() }) : null));
  if (!r.comunicados.length) return main.append(vazio("Nenhum comunicado", "Os comunicados oficiais aparecem aqui."));
  main.append(h("div", { class: "lista-pend" }, ...r.comunicados.map(c => h("article", { class: "pend" + (c.destinatario && !c.ciente_em ? " atrasada" : " resolvida") },
    h("div", { class: "tags" }, h("span", { class: "pill neutro", text: "Comunicado oficial" }), c.destinatario ? h("span", { class: "pill " + (c.ciente_em ? "ok" : "meio"), text: c.ciente_em ? `Ciente em ${quando(c.ciente_em)}` : "Leitura não confirmada" }) : null),
    h("div", { class: "t", text: c.titulo }), h("div", { class: "m" }, h("span", { text: `${c.autor} · ${quando(c.criado_em)}` }), h("span", { text: publicoTxt(c.publico) })),
    h("details", {}, h("summary", { class: "link-bt", text: "Ler o comunicado" }), h("div", { class: "texto-c", style: "margin-top:8px", text: c.texto }), anexosEl(c.anexos)),
    c.adesao ? h("a", { class: "adesao", href: `#/comunicado/${c.id}` }, h("span", { class: "barra" }, h("i", { style: `width:${c.adesao.pct}%` })), h("span", { text: `${c.adesao.cientes} de ${c.adesao.total} confirmaram (${c.adesao.pct}%) · ver acompanhamento ›` })) : null,
    c.destinatario && !c.ciente_em ? h("button", { class: "bt prim", text: "Confirmar leitura", onclick: async () => { await mostrarComunicado(c); rotear(); } }) : null))));
}
const publicoTxt = p => { const perf = (p.perfis || []).map(x => PERFIL[x] || x), lj = (p.lojas || []).map(l => `Loja ${l}`); return `Para: ${perf.length ? perf.join(", ") : "todos os perfis"}${lj.length ? ` · ${lj.join(", ")}` : ""}`; };
async function telaComunicadoAcomp(main, m) {
  const r = await api(`/comunicados/${m[1]}/acompanhamento`), c = r.comunicado;
  main.append(h("a", { href: "#/comunicados", class: "link-bt", text: "‹ Comunicados" }), h("h2", { class: "pg-titulo" }, c.titulo, h("small", { text: `${c.autor} · ${quando(c.criado_em)} · ${publicoTxt(c.publico)}` })));
  main.append(h("div", { class: "kpis" }, h("div", { class: "kpi" }, h("b", { text: `${r.pct}%` }), h("span", { text: "de adesão" })), h("div", { class: "kpi" }, h("b", { text: String(r.cientes) }), h("span", { text: "confirmaram a leitura" })), h("div", { class: "kpi" + (r.total - r.cientes ? " alerta" : "") }, h("b", { text: String(r.total - r.cientes) }), h("span", { text: "ainda não confirmaram" }))));
  main.append(h("h2", { class: "sec-titulo", text: "Adesão por unidade" }), h("section", { class: "caixa" }, h("div", { class: "rk-lista" }, ...r.porUnidade.map(u => h("div", { class: "rk-linha" + (u.pct === 100 ? " lider" : "") },
    h("span", { class: "rk-pos", text: u.pct === 100 ? "✓" : "" }), h("span", { class: "rk-nome" }, h("b", { text: u.unidade }), h("small", { text: `${u.cientes} de ${u.total} pessoas` })), h("span", { class: "rk-trilho" }, h("i", { style: `width:${Math.max(u.pct ? 2 : 0, u.pct)}%` })), h("span", { class: "rk-valor", text: `${u.pct}%` }))))));
  main.append(h("h2", { class: "sec-titulo", text: "Quem confirmou" }), h("div", { class: "tabela-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, ...["Pessoa", "Perfil", "Unidade", "Confirmação"].map(t => h("th", { text: t })))),
    h("tbody", {}, ...r.pessoas.map(p => h("tr", {}, h("td", { text: p.nome }), h("td", { text: PERFIL[p.perfil] || p.perfil }), h("td", { text: p.perfil === "gerente" ? `Loja ${p.loja}` : "Administrativo" }),
      h("td", {}, p.ciente_em ? h("span", { class: "pill ok", text: `${dataBR(diaDe(p.ciente_em))} às ${horaDe(p.ciente_em)}` }) : h("span", { class: "pill meio", text: "Ainda não confirmou" }))))))));
}
function formComunicado() {
  const titulo = h("input", { id: "cm-ti" }), texto = h("textarea", { id: "cm-tx", style: "min-height:140px" }), arq = campoArquivos("cm-a");
  const perfis = h("div", { class: "chks" }, ...[["gerente", "Gerentes de loja"], ["geral", "Hércules"], ["rh", "RH"], ["diretoria", "Diretoria"], ["presidencia", "Presidência"]].map(([v, t]) => h("label", { class: "chk" }, h("input", { type: "checkbox", value: v }), t)));
  const lojas = h("div", { class: "chks" }, ...[1, 2, 3, 4, 5, 6].map(n => h("label", { class: "chk" }, h("input", { type: "checkbox", value: String(n) }), `Loja ${n}`)));
  const msg = h("div", { "aria-live": "assertive" }), bt = h("button", { class: "bt prim", text: "Publicar comunicado" });
  const d = modal("Novo comunicado", h("form", { class: "form", onsubmit: async e => {
    e.preventDefault(); msg.replaceChildren(); bt.disabled = true;
    try {
      const anexos = await lerArquivos(arq);
      const r = await api("/comunicados", { method: "POST", body: { titulo: titulo.value, texto: texto.value, anexos, publico: { perfis: [...perfis.querySelectorAll("input:checked")].map(i => i.value), lojas: [...lojas.querySelectorAll("input:checked")].map(i => Number(i.value)) } } });
      d.close(); toast(`Comunicado enviado para ${r.destinatarios} pessoa(s)`); rotear();
    } catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); bt.disabled = false; }
  } },
    h("label", { class: "campo", for: "cm-ti" }, "Título", titulo), h("label", { class: "campo", for: "cm-tx" }, "Mensagem", texto),
    h("label", { class: "campo", for: "cm-a" }, "Imagem, vídeo ou documento (opcional)", arq),
    h("div", { class: "campo" }, "Quem recebe", h("p", { class: "estado", style: "text-transform:none;letter-spacing:0;font-weight:500", text: "Nada marcado = todos os perfis. As lojas filtram os gerentes." }), perfis, lojas),
    h("p", { class: "estado", text: "O comunicado aparece em pop-up no próximo acesso de cada pessoa e só sai da tela depois do Estou ciente." }),
    msg, h("div", { class: "bts" }, bt, h("button", { class: "bt", type: "button", text: "Cancelar", onclick: () => d.close() }))));
}

/* ================= 4. CENTRAL DE RH ================= */
async function telaRH(main) {
  const aba = qs().get("aba") || "indicadores", podeEditar = S.me.perfil === "rh";
  main.append(h("h2", { class: "pg-titulo" }, "Central de RH", h("small", { text: podeEditar ? "Colaboradores, treinamentos, convocações e indicadores de capacitação da rede." : "Indicadores de capacitação da rede (consulta)." })));
  main.append(h("div", { class: "chips", role: "navigation" }, ...[["indicadores", "Indicadores"], ["turmas", "Agenda de treinamentos"], ["pendentes", "Pendentes"], ["colaboradores", "Colaboradores"], ["treinamentos", "Treinamentos"]]
    .map(([k, t]) => h("a", { class: "chip", href: `#/rh?aba=${k}`, "aria-pressed": k === aba ? "true" : "false", text: t }))));
  if (aba === "indicadores") {
    const r = await api("/rh/resumo"), T = r.totais, tot = T.concluidos + T.agendados + T.pendentes;
    main.append(h("div", { class: "kpis k4" }, h("div", { class: "kpi" }, h("b", { text: String(T.colaboradores) }), h("span", { text: "colaboradores ativos" })),
      h("div", { class: "kpi" }, h("b", { text: tot ? `${Math.round(T.concluidos / tot * 100)}%` : "–" }), h("span", { text: "treinamentos obrigatórios concluídos" })),
      h("div", { class: "kpi" }, h("b", { text: String(T.agendados) }), h("span", { text: "agendados" })), h("a", { class: "kpi" + (T.pendentes ? " alerta" : ""), href: "#/rh?aba=pendentes", style: "text-decoration:none" }, h("b", { text: String(T.pendentes) }), h("span", { text: "pendentes sem data" }))));
    main.append(h("h2", { class: "sec-titulo", text: "Treinamentos obrigatórios por unidade" }), h("section", { class: "caixa" },
      h("div", { class: "legenda" }, h("span", {}, h("span", { class: "st-ic", style: "background:var(--brand)" }), "Concluídos"), h("span", {}, h("span", { class: "st-ic", style: "background:var(--laranja)" }), "Agendados"), h("span", {}, h("span", { class: "st-ic", style: "background:var(--surface-2);border:1px solid var(--line)" }), "Pendentes")),
      h("div", { class: "setor-bars" }, ...r.unidades.map(u => { const t = u.concluidos + u.agendados + u.pendentes;
        return h("div", { class: "setor-l", title: `${u.unidade}: ${u.concluidos} concluídos, ${u.agendados} agendados, ${u.pendentes} pendentes` }, h("span", { class: "nm", text: u.unidade }),
          h("span", { class: "pilha", style: "width:100%" }, u.concluidos ? h("i", { class: "r", style: `flex:${u.concluidos}` }) : null, u.agendados ? h("i", { class: "a", style: `flex:${u.agendados}` }) : null, u.pendentes ? h("i", { style: `flex:${u.pendentes};background:var(--line)` }) : null),
          h("b", { style: "text-align:right", text: u.pct == null ? "–" : `${u.pct}%` }), h("span", { class: "fat", text: `${u.colaboradores} colaboradores · ${u.concluidos} de ${t} obrigatórios concluídos` })); }))));
    main.append(h("h2", { class: "sec-titulo", text: "Próximos treinamentos" }), r.proximas.length ? h("div", { class: "lista-pend" }, ...r.proximas.map(t => h("a", { class: "pend resolvida", href: "#/rh?aba=turmas" },
      h("div", { class: "t", text: t.treinamento }), h("div", { class: "m" }, h("span", { text: `${cap(dataLonga(t.data))} · ${t.hora_inicio}${t.hora_fim ? `–${t.hora_fim}` : ""}` }), h("span", { text: t.local }), h("span", { text: `${t.convocados} convocado(s)` }))))) : h("p", { class: "estado", text: "Nenhum treinamento agendado." }));
  } else if (aba === "colaboradores") {
    const q = qs(), r = await api("/rh/colaboradores?" + new URLSearchParams(Object.entries({ loja: q.get("loja") || "", setor: q.get("setor") || "" }).filter(([, v]) => v)));
    const lj = h("select", { onchange: e => irPara("#/rh", { aba, loja: e.target.value, setor: q.get("setor") || "" }) }, h("option", { value: "", text: "Todas" }), ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` })), h("option", { value: "adm", text: "Administrativo" })); lj.value = q.get("loja") || "";
    const st = h("select", { onchange: e => irPara("#/rh", { aba, loja: q.get("loja") || "", setor: e.target.value }) }, h("option", { value: "", text: "Todos" }), ...SETORES_M.map(x => h("option", { value: x, text: x }))); st.value = q.get("setor") || "";
    main.append(h("div", { class: "filtros" }, h("label", {}, "Unidade", lj), h("label", {}, "Setor", st), r.podeEditar ? h("button", { class: "bt prim", text: "+ Colaborador", onclick: () => formColaborador() }) : null));
    main.append(h("div", { class: "tabela-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, ...["Nome", "Unidade", "Setor", "Cargo", "Obrigatórios", ""].map(t => h("th", { text: t })))),
      h("tbody", {}, ...r.colaboradores.map(c => h("tr", {}, h("td", { text: c.nome }), h("td", { text: c.loja ? `Loja ${c.loja}` : "Administrativo" }), h("td", { text: c.setor }), h("td", { text: c.cargo }),
        h("td", {}, h("span", { class: "pill " + (c.pendentes ? "meio" : "ok"), text: c.pendentes ? `${c.pendentes} pendente(s)` : "Em dia" })),
        h("td", {}, h("div", { class: "bts", style: "flex-wrap:nowrap" }, h("button", { class: "bt", text: "Histórico", onclick: () => historicoColab(c.id) }), r.podeEditar ? h("button", { class: "bt", text: "Editar", onclick: () => formColaborador(c) }) : null))))))));
  } else if (aba === "treinamentos") {
    const r = await api("/rh/treinamentos");
    if (r.podeEditar) main.append(h("div", {}, h("button", { class: "bt prim", text: "+ Treinamento", onclick: () => formTreinamento() })));
    main.append(h("div", { class: "lista-pend" }, ...r.treinamentos.map(t => h("article", { class: "pend " + (t.ativo ? "resolvida" : ""), style: t.ativo ? "" : "opacity:.6" },
      h("div", { class: "tags" }, h("span", { class: "pill " + (t.obrigatorio ? "meio" : "zero"), text: t.obrigatorio ? "Obrigatório" : "Opcional" }), h("span", { class: "pill neutro", text: t.setores.length ? t.setores.join(", ") : "Todos os setores" }), t.carga_horas ? h("span", { class: "pill zero", text: `${t.carga_horas} h` }) : null, t.ativo ? null : h("span", { class: "pill zero", text: "Inativo" })),
      h("div", { class: "t", text: t.nome }), t.descricao ? h("div", { text: t.descricao }) : null,
      r.podeEditar ? h("div", { class: "bts" }, h("button", { class: "bt", text: "Editar", onclick: () => formTreinamento(t) }), h("a", { class: "bt prim", href: `#/rh?aba=turmas&novo=${t.id}`, text: "Agendar turma" })) : null))));
  } else if (aba === "pendentes") {
    const r = await api("/rh/pendentes"), porT = {};
    r.pendentes.forEach(p => (porT[p.treinamento] = porT[p.treinamento] || { id: p.treinamento_id, lista: [] }).lista.push(p));
    if (!r.pendentes.length) return main.append(vazio("Tudo em dia", "Nenhum colaborador com treinamento obrigatório pendente."));
    Object.entries(porT).forEach(([nome, g]) => main.append(h("section", { class: "caixa" }, h("div", { class: "rodape" }, h("h3", { text: `${nome} · ${g.lista.length} pendente(s)` }), podeEditar ? h("a", { class: "bt prim", href: `#/rh?aba=turmas&novo=${g.id}`, text: "Agendar turma" }) : null),
      h("div", { class: "lista-comp" }, ...g.lista.map(p => h("div", {}, h("span", { text: `${p.nome} · ${p.cargo}` }), h("span", { class: "meta", text: `${p.loja ? `Loja ${p.loja}` : "Administrativo"} · ${p.setor}` })))))));
  } else {
    const r = await api("/rh/turmas"), novo = qs().get("novo");
    if (podeEditar) main.append(h("div", {}, h("button", { class: "bt prim", text: "+ Agendar treinamento", onclick: () => formTurma() })));
    const futuras = r.turmas.filter(t => !t.passada), passadas = r.turmas.filter(t => t.passada).reverse();
    main.append(h("h2", { class: "sec-titulo", text: "Próximas turmas" }), futuras.length ? h("div", { class: "lista-pend" }, ...futuras.map(t => cartaoTurma(t, r.turmas, podeEditar))) : h("p", { class: "estado", text: "Nenhuma turma agendada." }),
      h("h2", { class: "sec-titulo", text: "Turmas realizadas" }), passadas.length ? h("div", { class: "lista-pend" }, ...passadas.map(t => cartaoTurma(t, r.turmas, podeEditar))) : h("p", { class: "estado", text: "Nenhuma turma realizada no período." }));
    if (novo && podeEditar) formTurma(Number(novo));
  }
}
const SIT_INS = { convocado: ["Convocado", "zero"], presente: ["Presente", "lima"], ausente: ["Ausente", "ruim"], concluido: ["Concluído", "ok"], reagendado: ["Reagendado", "neutro"] };
function cartaoTurma(t, todas, podeEditar) {
  const outras = todas.filter(x => x.treinamento_id === t.treinamento_id && x.id !== t.id && !x.passada);
  const conc = t.inscricoes.filter(i => i.situacao === "concluido").length;
  return h("article", { class: "pend " + (t.passada ? "" : "resolvida") },
    h("div", { class: "tags" }, h("span", { class: "pill tipo c-trein", text: "Treinamento" }), h("span", { class: "pill zero", text: `${t.inscricoes.filter(i => i.situacao !== "reagendado").length} convocado(s)` }), t.passada ? h("span", { class: "pill ok", text: `${conc} concluíram` }) : null),
    h("div", { class: "t", text: t.treinamento }), h("div", { class: "m" }, h("span", { text: `${cap(dataLonga(t.data))} · ${t.hora_inicio}${t.hora_fim ? `–${t.hora_fim}` : ""}` }), h("span", { text: t.local })),
    h("details", { open: !t.passada && t.inscricoes.length <= 6 }, h("summary", { class: "link-bt", text: "Convocados e presença" }),
      h("div", { class: "lista-comp", style: "margin-top:6px" }, ...t.inscricoes.map(i => h("div", { class: "ins" }, h("span", {}, h("b", { text: i.nome }), h("span", { class: "meta", text: ` · ${i.loja ? `Loja ${i.loja}` : "Adm."} · ${i.setor}` })),
        h("span", { class: "bts", style: "align-items:center" }, h("span", { class: "pill " + SIT_INS[i.situacao][1], text: SIT_INS[i.situacao][0] }),
          podeEditar && i.situacao !== "reagendado" ? [["presente", "Presente"], ["ausente", "Ausente"], ["concluido", "Concluiu"]].filter(([v]) => v !== i.situacao).map(([v, tx]) => h("button", { class: "bt mini", text: tx, onclick: async () => { await api(`/rh/inscricoes/${i.id}`, { method: "POST", body: { situacao: v } }); toast("Registrado"); rotear(); } })) : null,
          podeEditar && i.situacao === "ausente" ? (outras.length ? h("select", { class: "mini", "aria-label": "Reagendar", onchange: async e => { if (!e.target.value) return; await api(`/rh/inscricoes/${i.id}/reagendar`, { method: "POST", body: { turma_id: Number(e.target.value) } }); toast("Reagendado e gerente avisado"); rotear(); } },
            h("option", { value: "", text: "Reagendar para…" }), ...outras.map(o => h("option", { value: String(o.id), text: `${dataCurta(o.data)} ${o.hora_inicio}` }))) : h("span", { class: "meta", text: "Crie outra data para reagendar" })) : null))))),
      podeEditar && !t.passada ? h("button", { class: "bt", style: "margin-top:8px", text: "Convocar mais colaboradores", onclick: () => formConvocar(t) }) : null);
}
async function listaColabs(treinamentoId, jaIds = []) {
  const [{ colaboradores }, { pendentes }] = await Promise.all([api("/rh/colaboradores"), treinamentoId ? api(`/rh/pendentes?treinamento=${treinamentoId}`) : Promise.resolve({ pendentes: [] })]);
  const pend = new Set(pendentes.map(p => p.colaborador_id));
  const filtro = h("select", { "aria-label": "Filtrar por unidade" }, h("option", { value: "", text: "Todas as unidades" }), ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` })));
  const lista = h("div", { class: "pessoas", style: "max-height:260px;overflow:auto" });
  const desenhar = () => lista.replaceChildren(...colaboradores.filter(c => !jaIds.includes(c.id) && (!filtro.value || String(c.loja) === filtro.value)).sort((a, b) => pend.has(b.id) - pend.has(a.id))
    .map(c => h("label", { class: "chk" }, h("input", { type: "checkbox", value: String(c.id), checked: pend.has(c.id) && (!filtro.value || String(c.loja) === filtro.value) && false }), `${c.nome} · ${c.loja ? `Loja ${c.loja}` : "Adm."} · ${c.setor}`, pend.has(c.id) ? h("span", { class: "pill meio", style: "margin-left:6px", text: "pendente" }) : null)));
  filtro.addEventListener("change", desenhar); desenhar();
  const todosPend = h("button", { type: "button", class: "bt mini", text: "Marcar os pendentes", onclick: () => lista.querySelectorAll("label").forEach(l => { if (l.querySelector(".pill")) l.querySelector("input").checked = true; }) });
  const box = h("div", { class: "form" }, h("div", { class: "bts" }, filtro, todosPend), lista);
  box.valor = () => [...lista.querySelectorAll("input:checked")].map(i => Number(i.value));
  return box;
}
async function formTurma(treinamentoId) {
  const { treinamentos } = await api("/rh/treinamentos");
  const tr = h("select", { id: "tu-tr" }, ...treinamentos.filter(t => t.ativo).map(t => h("option", { value: String(t.id), text: `${t.nome}${t.obrigatorio ? " (obrigatório)" : ""}` }))); if (treinamentoId) tr.value = String(treinamentoId);
  const data = h("input", { id: "tu-d", type: "date", min: S.hoje, value: addDias(S.hoje, 7) }), hi = h("input", { id: "tu-hi", type: "time", value: "08:00" }), hf = h("input", { id: "tu-hf", type: "time", value: "10:00" });
  const local = h("input", { id: "tu-l", placeholder: "Ex.: Loja 1 · sala de treinamento" }), slot = h("div", {}, carregando()), msg = h("div", { "aria-live": "assertive" });
  let cols;
  const carregar = async () => { cols = await listaColabs(Number(tr.value)); slot.replaceChildren(cols); };
  tr.addEventListener("change", carregar);
  const d = modal("Agendar treinamento", h("form", { class: "form", onsubmit: async e => {
    e.preventDefault(); msg.replaceChildren();
    try { const r = await api("/rh/turmas", { method: "POST", body: { treinamento_id: Number(tr.value), data: data.value, hora_inicio: hi.value, hora_fim: hf.value || null, local: local.value, colaboradores: cols ? cols.valor() : [] } });
      d.close(); toast(`Turma agendada · ${r.convocados} convocado(s) · gerentes avisados`); irPara("#/rh", { aba: "turmas" }); }
    catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); }
  } }, h("label", { class: "campo", for: "tu-tr" }, "Treinamento", tr), h("div", { class: "linha" }, h("label", { class: "campo", for: "tu-d" }, "Data", data), h("label", { class: "campo", for: "tu-l" }, "Local", local)),
    h("div", { class: "linha" }, h("label", { class: "campo", for: "tu-hi" }, "Início", hi), h("label", { class: "campo", for: "tu-hf" }, "Término", hf)),
    h("div", { class: "campo" }, "Convocar colaboradores (individual ou em grupo)", slot),
    h("p", { class: "estado", text: "O gerente de cada loja recebe o treinamento na Agenda Viva, com os nomes dos convocados, e um aviso." }),
    msg, h("div", { class: "bts" }, h("button", { class: "bt prim", text: "Agendar e convocar" }), h("button", { class: "bt", type: "button", text: "Cancelar", onclick: () => d.close() }))));
  carregar();
}
async function formConvocar(t) {
  const cols = await listaColabs(t.treinamento_id, t.inscricoes.filter(i => i.situacao !== "reagendado").map(i => i.colaborador_id)), msg = h("div", { "aria-live": "assertive" });
  const d = modal(`Convocar para ${t.treinamento}`, h("form", { class: "form", onsubmit: async e => { e.preventDefault(); msg.replaceChildren();
    try { const r = await api(`/rh/turmas/${t.id}/convocar`, { method: "POST", body: { colaboradores: cols.valor() } }); d.close(); toast(`${r.convocados} convocado(s) · gerentes avisados`); rotear(); } catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); } } },
    h("p", { class: "estado", text: `${cap(dataLonga(t.data))} · ${t.hora_inicio} · ${t.local}` }), cols, msg, h("div", { class: "bts" }, h("button", { class: "bt prim", text: "Convocar" }), h("button", { class: "bt", type: "button", text: "Cancelar", onclick: () => d.close() }))));
}
function formColaborador(c) {
  const nome = h("input", { id: "co-n", value: c ? c.nome : "" }), cargo = h("input", { id: "co-c", value: c ? c.cargo : "" }), adm = h("input", { id: "co-a", type: "date", value: c && c.admissao ? c.admissao : "" });
  const loja = h("select", { id: "co-l" }, ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` })), h("option", { value: "", text: "Administrativo" })); loja.value = c ? (c.loja ? String(c.loja) : "") : "1";
  const setor = h("select", { id: "co-s" }, ...SETORES_M.map(x => h("option", { value: x, text: x }))); if (c) setor.value = c.setor;
  const msg = h("div", { "aria-live": "assertive" });
  const d = modal(c ? "Editar colaborador" : "Novo colaborador", h("form", { class: "form", onsubmit: async e => { e.preventDefault(); msg.replaceChildren();
    const body = { nome: nome.value, cargo: cargo.value, setor: setor.value, loja: loja.value || null, admissao: adm.value || null };
    try { if (c) await api(`/rh/colaboradores/${c.id}`, { method: "PATCH", body }); else await api("/rh/colaboradores", { method: "POST", body }); d.close(); toast("Salvo"); rotear(); } catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); } } },
    h("label", { class: "campo", for: "co-n" }, "Nome", nome), h("div", { class: "linha" }, h("label", { class: "campo", for: "co-l" }, "Unidade", loja), h("label", { class: "campo", for: "co-s" }, "Setor", setor)),
    h("div", { class: "linha" }, h("label", { class: "campo", for: "co-c" }, "Cargo", cargo), h("label", { class: "campo", for: "co-a" }, "Admissão", adm)), msg,
    h("div", { class: "bts" }, h("button", { class: "bt prim", text: "Salvar" }), c ? h("button", { class: "bt", type: "button", text: c.ativo ? "Desativar" : "Reativar", onclick: async () => { await api(`/rh/colaboradores/${c.id}`, { method: "PATCH", body: { ativo: !c.ativo } }); d.close(); rotear(); } }) : null, h("button", { class: "bt", type: "button", text: "Cancelar", onclick: () => d.close() }))));
}
function formTreinamento(t) {
  const nome = h("input", { id: "tr-n", value: t ? t.nome : "" }), desc = h("textarea", { id: "tr-d" }); desc.value = t ? t.descricao : "";
  const obr = h("input", { type: "checkbox", id: "tr-o", checked: t ? t.obrigatorio : true, style: "width:20px;height:20px;min-height:auto" }), carga = h("input", { id: "tr-c", type: "number", min: "0", step: "0.5", value: t && t.carga_horas ? String(t.carga_horas) : "" });
  const setores = h("div", { class: "chks" }, ...SETORES_M.map(x => h("label", { class: "chk" }, h("input", { type: "checkbox", value: x, checked: t ? t.setores.includes(x) : false }), x)));
  const msg = h("div", { "aria-live": "assertive" });
  const d = modal(t ? "Editar treinamento" : "Novo treinamento", h("form", { class: "form", onsubmit: async e => { e.preventDefault(); msg.replaceChildren();
    const body = { nome: nome.value, descricao: desc.value, obrigatorio: obr.checked, carga_horas: carga.value, setores: [...setores.querySelectorAll("input:checked")].map(i => i.value) };
    try { if (t) await api(`/rh/treinamentos/${t.id}`, { method: "PATCH", body }); else await api("/rh/treinamentos", { method: "POST", body }); d.close(); toast("Salvo"); rotear(); } catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); } } },
    h("label", { class: "campo", for: "tr-n" }, "Nome", nome), h("label", { class: "campo", for: "tr-d" }, "Descrição", desc),
    h("div", { class: "linha" }, h("label", { class: "campo", for: "tr-o", style: "flex-direction:row;align-items:center;gap:8px" }, obr, "Obrigatório"), h("label", { class: "campo", for: "tr-c" }, "Carga horária (h)", carga)),
    h("div", { class: "campo" }, "Setores que precisam fazer (nada marcado = todos)", setores), msg,
    h("div", { class: "bts" }, h("button", { class: "bt prim", text: "Salvar" }), t ? h("button", { class: "bt", type: "button", text: t.ativo ? "Desativar" : "Reativar", onclick: async () => { await api(`/rh/treinamentos/${t.id}`, { method: "PATCH", body: { ativo: !t.ativo } }); d.close(); rotear(); } }) : null, h("button", { class: "bt", type: "button", text: "Cancelar", onclick: () => d.close() }))));
}
async function historicoColab(id) {
  const r = await api(`/rh/colaboradores/${id}/historico`), c = r.colaborador;
  const d = modal(c.nome, h("div", { class: "form" }, h("p", { class: "estado", text: `${c.cargo} · ${c.setor} · ${c.loja ? `Loja ${c.loja}` : "Administrativo"}${c.admissao ? ` · admissão ${dataBR(c.admissao)}` : ""}` }),
    h("h3", { class: "sub-h", text: "Treinamentos obrigatórios" }), r.obrigatorios.length ? h("div", { class: "lista-comp" }, ...r.obrigatorios.map(o => h("div", {}, h("span", { text: o.nome }), h("span", { class: "pill " + { concluido: "ok", agendado: "meio", pendente: "ruim" }[o.situacao], text: { concluido: `Concluído${o.data ? ` em ${dataCurta(o.data)}` : ""}`, agendado: `Agendado para ${dataCurta(o.data)}`, pendente: "Pendente" }[o.situacao] })))) : h("p", { class: "estado", text: "Nenhum obrigatório para este setor." }),
    h("h3", { class: "sub-h", text: "Histórico de capacitações" }), r.historico.length ? h("div", { class: "lista-comp" }, ...r.historico.map(x => h("div", {}, h("span", { text: `${dataBR(x.data)} · ${x.treinamento}${x.carga_horas ? ` (${x.carga_horas} h)` : ""}` }), h("span", { class: "pill " + SIT_INS[x.situacao][1], text: SIT_INS[x.situacao][0] })))) : h("p", { class: "estado", text: "Nenhum treinamento registrado." }),
    h("button", { class: "bt", text: "Fechar", onclick: () => d.close() })));
}

/* ================= 7. INTELIGÊNCIA COMERCIAL (2ª etapa) ================= */
async function telaComercial(main) {
  const r = await api("/comercial/status");
  main.append(h("h2", { class: "pg-titulo" }, "Inteligência Comercial", h("small", { text: "Relatórios de faturamento da rede · implementação futura" })),
    h("div", { class: "aviso info" }, h("span", { text: r.mensagem })),
    h("div", { class: "cards c3" }, ...[["Faturamento", "Diário, semanal, mensal e anual, por loja e consolidado da rede."], ["Comparativos", "Entre unidades e com períodos anteriores, com crescimento e variação de vendas."], ["Metas", "Cadastro e acompanhamento de metas de faturamento por loja."],
      ["Ticket médio e volume", "Acompanhamento do ticket médio e da quantidade de vendas."], ["Setor e categoria", "Desempenho por setor e categoria de produtos, conforme os dados disponíveis."], ["Campanhas", "Resultado das campanhas e ações comerciais."],
      ["Dashboard", "Gráficos e indicadores de desempenho, com exportação em PDF e Excel."], ["Permissões", "Diretoria vê a rede inteira; cada gerente acompanha a própria loja."]].map(([t, x]) => h("div", { class: "card" }, h("span", { class: "pill neutro", style: "align-self:flex-start", text: "Previsto" }), h("b", { text: t }), h("p", { class: "estado", text: x })))),
    h("p", { class: "estado", text: "A estrutura de dados (faturamento diário por loja, setor e categoria, e metas) já existe no sistema. A integração com o sistema de faturamento da rede depende da análise de viabilidade técnica e não atrasa os módulos atuais." }));
}
