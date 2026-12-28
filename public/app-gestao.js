"use strict";
/* Rotina do Gerente — painel, lojas, relatórios, relatos, usuários e roteador. */

const pctPill = (f, t, fut) => fut ? h("span", { class: "pill neutro", text: "–" }) : h("span", { class: "pill " + (t && f >= t ? "ok" : f > 0 ? "meio" : "zero"), text: `${f}/${t}` });
const culturaEl = c => h("span", { class: "cultura" }, c.nota == null ? h("em", { text: c.rotulo }) : h("b", { text: `${c.nota}/100` }));

/* ---------- ranking das lojas (barras horizontais ordenadas) ---------- */
function ranking({ lojas, metricas, link }) {
  let atual = metricas[0].id;
  const corpo = h("div", { class: "rk-lista", role: "list" }), nota = h("p", { class: "rk-nota" });
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Ordenar o ranking por" });
  const desenhar = () => {
    const m = metricas.find(x => x.id === atual);
    chips.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.id === atual ? "true" : "false"));
    const comDado = lojas.map(l => ({ l, v: m.valor(l) })).filter(x => x.v != null).sort((a, b) => (m.menorMelhor ? a.v - b.v : b.v - a.v) || a.l.loja - b.l.loja);
    const semDado = lojas.filter(l => m.valor(l) == null);
    const max = m.max ?? Math.max(1, ...comDado.map(x => x.v));
    let pos = 0, ant = null;
    corpo.replaceChildren(...comDado.map((x, i) => {
      if (x.v !== ant) { pos = i + 1; ant = x.v; }
      const larg = Math.max(x.v ? 1.5 : 0, x.v / max * 100);
      return h("a", { class: "rk-linha" + (pos === 1 ? " lider" : ""), href: link(x.l), role: "listitem", title: `Loja ${x.l.loja}: ${m.fmt(x.v)} · ${m.detalhe(x.l)}`, "aria-label": `${pos}º lugar, Loja ${x.l.loja}, ${m.rotulo}: ${m.fmt(x.v)}. ${m.detalhe(x.l)}` },
        h("span", { class: "rk-pos", text: `${pos}º` }),
        h("span", { class: "rk-nome" }, h("b", { text: `Loja ${x.l.loja}` }), h("small", { text: m.detalhe(x.l) })),
        h("span", { class: "rk-trilho" }, h("i", { style: `width:${larg}%` })),
        h("span", { class: "rk-valor", text: m.fmt(x.v) }));
    }), ...semDado.map(l => h("div", { class: "rk-linha sem", role: "listitem" }, h("span", { class: "rk-pos", text: "–" }), h("span", { class: "rk-nome" }, h("b", { text: `Loja ${l.loja}` }), h("small", { text: "sem dados no período" })), h("span", { class: "rk-trilho" }), h("span", { class: "rk-valor", text: "–" }))));
    nota.textContent = m.menorMelhor ? "Menos é melhor: a loja com menos pendências fica em 1º lugar." : m.max === 100 ? "Barras de 0 a 100%. Toque numa loja para abrir o detalhe." : "Toque numa loja para abrir o detalhe.";
  };
  metricas.forEach(m => chips.append(h("button", { class: "chip", "data-id": m.id, text: m.rotulo, onclick: () => { atual = m.id; desenhar(); } })));
  desenhar();
  return h("section", { class: "ranking caixa" }, chips, corpo, nota);
}

/* ---------- painel geral ---------- */
async function telaPainel(main) {
  const q = qs(), data = /^\d{4}-\d{2}-\d{2}$/.test(q.get("data") || "") ? q.get("data") : S.hoje, hj = S.hoje;
  main.append(navPeriodo({ titulo: data === hj ? "Hoje" : cap(dataLonga(data)), sub: data === hj ? cap(dataLonga(data)) : "Consulta de data anterior", ant: `#/painel?data=${addDias(data, -1)}`, prox: `#/painel?data=${addDias(data, 1)}`, proxDesab: data >= hj, hoje: data !== hj ? "#/painel" : null }));
  const area = h("div", { style: "display:contents" }, carregando()); main.append(area);
  let r; try { r = await api(`/painel?data=${data}`); } catch (e) { return area.replaceChildren(erroBox(e)); }
  const nomeDia = data === hj ? "hoje" : `em ${dataCurta(data)}`;
  area.replaceChildren(
    h("div", { class: "kpis k4" },
      h("div", { class: "kpi" }, h("b", { text: `${r.aberturas} de 6` }), h("span", { text: `lojas com abertura concluída ${nomeDia}` })),
      h("div", { class: "kpi" }, h("b", { text: `${r.fechamentos} de 6` }), h("span", { text: `lojas com fechamento concluído ${nomeDia}` })),
      h("div", { class: "kpi" }, h("b", { text: `${r.mediaDia}%` }), h("span", { text: `média da rotina do dia ${nomeDia}` })),
      h("a", { class: "kpi" + (r.pendencias.atrasadas ? " alerta" : ""), href: "#/pendencias?situacao=atrasada", style: "text-decoration:none" }, h("b", { text: String(r.pendencias.atrasadas) }), h("span", { text: "pendências atrasadas" })),
      h("a", { class: "kpi", href: "#/pendencias?situacao=aberta", style: "text-decoration:none" }, h("b", { text: String(r.pendencias.abertas) }), h("span", { text: "pendências em aberto" })),
      h("div", { class: "kpi" }, h("b", { text: String(r.pendencias.resolvidas) }), h("span", { text: `resolvidas em ${MESES[Number(r.mes.slice(5)) - 1]}` })),
      h("a", { class: "kpi", href: "#/pendencias?mensal=1", style: "text-decoration:none" }, h("b", { text: String(r.pendencias.mensais) }), h("span", { text: "no acompanhamento do mês" })),
      h("a", { class: "kpi" + (r.faturamento.alertas ? " alerta" : ""), href: "#/painel", style: "text-decoration:none", onclick: e => { e.preventDefault(); document.getElementById("fat-hoje").scrollIntoView({ behavior: "smooth", block: "start" }); } }, h("b", { text: String(r.faturamento.alertas) }), h("span", { text: `alertas de faturamento ${nomeDia}` })),
      h("a", { class: "kpi" + (r.pendencias.semResposta ? " alerta" : ""), href: "#/pendencias?semResposta=1", style: "text-decoration:none" }, h("b", { text: String(r.pendencias.semResposta) }), h("span", { text: "demandas aguardando resposta do Hércules" }))),
    matrizFaturamento(r, nomeDia),
    h("h2", { class: "sec-titulo", text: "Lojas" }),
    h("div", { class: "cards c3" }, ...r.lojas.map(l => cardLoja(l, data, nomeDia))),
    h("h2", { class: "sec-titulo", text: "Ranking das lojas" }),
    ranking({ lojas: r.lojas, link: l => `#/loja/${l.loja}/dia/${data}`, metricas: [
      { id: "dia", rotulo: `Rotina do dia`, max: 100, valor: l => l.dia.status === "futuro" ? null : l.dia.pct, fmt: v => `${v}%`, detalhe: l => `${STATUS[l.dia.status][0]} · abertura ${l.abertura.feitos}/${l.abertura.total} · fechamento ${l.fechamento.feitos}/${l.fechamento.total}` },
      { id: "mes", rotulo: "Execução no mês", max: 100, valor: l => l.mediaMes, fmt: v => `${v}%`, detalhe: l => `média dos dias de ${MESES[Number(r.mes.slice(5)) - 1]}` },
      { id: "abertas", rotulo: "Pendências em aberto", menorMelhor: true, valor: l => l.pendencias.abertas, fmt: v => String(v), detalhe: l => `${l.pendencias.atrasadas} atrasada(s) · ${l.pendencias.resolvidas} resolvida(s) no mês` },
      { id: "atrasadas", rotulo: "Pendências atrasadas", menorMelhor: true, valor: l => l.pendencias.atrasadas, fmt: v => String(v), detalhe: l => `${l.pendencias.abertas} em aberto no total` }] }),
    h("details", { class: "ver-tabela" }, h("summary", { text: "Ver os números em tabela" }), h("div", { class: "tabela-wrap" }, h("table", {},
      h("thead", {}, h("tr", {}, ...["Loja", "Rotina do dia", "Abertura", "Fechamento", "Execução no mês", "Em aberto", "Atrasadas", "Resolvidas no mês", "Cultura"].map((t, i) => h("th", { class: i ? "c" : "", text: t })))),
      h("tbody", {}, ...r.lojas.map(l => h("tr", { class: "clicavel", onclick: () => location.hash = `#/loja/${l.loja}/dia/${data}` },
        h("td", {}, h("a", { href: `#/loja/${l.loja}/dia/${data}`, text: `Loja ${l.loja}` })), h("td", { class: "c" }, statusPill(l.dia), " ", h("span", { class: "meta", text: l.dia.status === "futuro" ? "" : `${l.dia.pct}%` })),
        h("td", { class: "c" }, pctPill(l.abertura.feitos, l.abertura.total)), h("td", { class: "c" }, pctPill(l.fechamento.feitos, l.fechamento.total)),
        h("td", { class: "c", text: l.mediaMes == null ? "–" : `${l.mediaMes}%` }), h("td", { class: "c", text: String(l.pendencias.abertas) }),
        h("td", { class: "c", style: l.pendencias.atrasadas ? "color:var(--bad);font-weight:700" : "", text: String(l.pendencias.atrasadas) }), h("td", { class: "c", text: String(l.pendencias.resolvidas) }),
        h("td", { class: "c" }, culturaEl(l.cultura)))))))));
}
function cardLoja(l, data, nomeDia) {
  const d = l.dia;
  return h("article", { class: "card" },
    h("div", { class: "card-topo" }, h("div", {}, h("h3", { text: `Loja ${l.loja}` }), h("small", {}, statusPill(d))), h("div", { class: "num" }, h("b", { text: d.status === "futuro" ? "–" : `${d.pct}%` }), h("span", { text: `da rotina ${nomeDia}` }))),
    h("div", { class: "barra" }, h("i", { style: `width:${d.pct}%` })),
    h("div", { class: "linhas" },
      h("span", { text: "Abertura" }), pctPill(l.abertura.feitos, l.abertura.total, d.status === "futuro"),
      h("span", { text: "Minuto Central" }), pctPill(d.blocos.minuto?.feitos || 0, d.blocos.minuto?.total || 0, d.status === "futuro"),
      h("span", { text: "Fechamento" }), pctPill(l.fechamento.feitos, l.fechamento.total, d.status === "futuro"),
      h("span", { text: "Pendências em aberto" }), h("span", { class: "pill " + (l.pendencias.atrasadas ? "ruim" : l.pendencias.abertas ? "meio" : "zero"), text: `${l.pendencias.abertas}${l.pendencias.atrasadas ? ` · ${l.pendencias.atrasadas} atrasada(s)` : ""}` }),
      h("span", { text: "Alertas de faturamento" }), h("span", { class: "pill " + (l.alertasFaturamento ? "ruim" : Object.keys(l.faturamento).length ? "ok" : "zero"), text: Object.keys(l.faturamento).length ? String(l.alertasFaturamento) : "sem registro" }),
      h("span", { text: "Sem resposta do Hércules" }), h("span", { class: "pill " + (l.pendencias.semResposta ? "meio" : "zero"), text: String(l.pendencias.semResposta) }),
      h("span", { text: "Execução no mês" }), h("b", { text: l.mediaMes == null ? "–" : `${l.mediaMes}%` }),
      h("span", { text: "Cultura" }), culturaEl(l.cultura)),
    h("div", { class: "mini-sem", "aria-label": `Rotina da Loja ${l.loja} na semana` }, ...l.semana.map(x => h("div", { title: `${cap(dataLonga(x.dia))}: ${STATUS[x.status][0]}${x.status === "futuro" ? "" : ` (${x.pct}%)`}` },
      h("span", { class: "col" + (x.dia === data ? " hoje" : "") }, h("i", { style: `height:${x.status === "futuro" ? 0 : Math.max(x.pct, x.pct ? 6 : 0)}%` })), h("span", { text: DIAS3[diaSemana(x.dia)].charAt(0) })))),
    h("div", { class: "rodape" }, h("span"), h("div", { class: "bts" }, h("a", { class: "bt", href: `#/relatorios?escopo=${l.loja}`, text: "Relatório" }), h("a", { class: "bt prim", href: `#/loja/${l.loja}/dia/${data}`, text: "Abrir loja" }))));
}

const CURTO_FAT = { fa1: "Ofertas sinalizadas", fa2: "Preço no caixa e balança", fa3: "Lote preso", fa4: "Corredores precificados", fa5: "Balança 1 kg", fa6: "Refrigeração", fa7: "Limpeza", fa8: "Caixas abertos" };
function matrizFaturamento(r, nomeDia) {
  const its = r.faturamento.itens;
  const box = h("section", { class: "caixa fat-wrap", id: "fat-hoje" }, h("h3", { text: `Faturamento ${nomeDia}: preço, oferta, balança, refrigeração e caixas` }));
  if (!its.length) { box.append(h("p", { class: "estado", text: "Estes itens passaram a fazer parte do checklist em 15/12/2026. Não há registros nesta data." })); return box; }
  box.append(h("div", { class: "tabela-wrap", style: "border:0" }, h("table", {},
    h("thead", {}, h("tr", {}, h("th", { text: "Loja" }), ...its.map(i => h("th", { text: CURTO_FAT[i.id] || i.titulo, title: i.titulo })))),
    h("tbody", {}, ...r.lojas.map(l => h("tr", { class: "clicavel", onclick: () => location.hash = `#/loja/${l.loja}/dia/${r.data}` }, h("td", { text: `Loja ${l.loja}` }),
      ...its.map(i => { const x = l.faturamento[i.id]; const st = x ? x.situacao : "sem";
        return h("td", { title: x ? `${SIT[st] || st}${x.obs ? " · " + x.obs : ""}` : "Sem registro" }, h("span", { class: "fat-st " + (st === "conferir" ? "sem" : st), text: st === "sem" || st === "conferir" ? "–" : SIT_CURTO[st] })); })))))),
    h("p", { class: "rk-nota", text: "Conforme · Não conforme · – sem registro. Passe o mouse para ver a observação do gerente." }));
  return box;
}

/* ---------- lojas (gestão) ---------- */
async function telaLojas(main) {
  main.append(h("h2", { class: "pg-titulo" }, "Lojas", h("small", { text: "Escolha uma unidade para consultar as rotinas, o calendário, as observações e as pendências." })));
  const r = await api("/painel");
  main.append(h("div", { class: "cards c3" }, ...r.lojas.map(l => h("a", { class: "card", href: `#/loja/${l.loja}`, style: "text-decoration:none;color:inherit" },
    h("div", { class: "card-topo" }, h("div", {}, h("h3", { text: `Loja ${l.loja}` }), h("small", { text: `Hoje: ${STATUS[l.dia.status][0]} · ${l.pendencias.abertas} pendência(s) em aberto` })), h("div", { class: "num" }, h("b", { text: `${l.dia.pct}%` }), h("span", { text: "hoje" }))),
    h("div", { class: "barra" }, h("i", { style: `width:${l.dia.pct}%` })), l.loja === 6 ? h("span", { class: "meta", text: "Inclui anotações de Hércules" }) : null))));
}
async function telaLojaAdmin(main, m) {
  const loja = Number(m[1]), sub = m[2] || "dia", arg = m[3] || "";
  const R = rotasLoja(loja), anot = S.cfg.anotacoesLojas.includes(loja);
  const subs = [["dia", "Dia", R.dia(S.hoje)], ["semana", "Semana", R.semana(S.hoje)], ["mes", "Mês", R.mes(S.hoje.slice(0, 7))], ["calendario", "Calendário", R.cal("mes", S.hoje)], ["pendencias", "Pendências", `#/loja/${loja}/pendencias`]];
  if (anot) subs.push(["anotacoes", "Anotações", `#/loja/${loja}/anotacoes`]);
  main.append(h("div", { class: "rodape" }, h("h2", { class: "pg-titulo" }, `Loja ${loja}`, h("small", { text: "Modo de consulta. O preenchimento é feito pelo gerente da loja." })), h("a", { class: "bt", href: `#/relatorios?escopo=${loja}`, text: "Relatório da loja" })));
  main.append(h("div", { class: "chips", role: "navigation", "aria-label": `Seções da Loja ${loja}` }, ...subs.map(([k, t, href]) => h("a", { class: "chip", href, "aria-pressed": k === sub ? "true" : "false", text: t }))));
  if (sub === "dia") return telaDia(main, loja, /^\d{4}-\d{2}-\d{2}$/.test(arg) ? arg : S.hoje);
  if (sub === "semana") return telaSemana(main, loja, /^\d{4}-\d{2}-\d{2}$/.test(arg) ? arg : S.hoje);
  if (sub === "mes") return telaMes(main, loja, /^\d{4}-\d{2}$/.test(arg) ? arg : S.hoje.slice(0, 7));
  if (sub === "calendario") { const [v, ref] = arg.split("/"); return telaCalendario(main, loja, ["ano", "mes", "semana"].includes(v) ? v : "mes", /^\d{4}-\d{2}-\d{2}$/.test(ref || "") ? ref : S.hoje); }
  if (sub === "pendencias") {
    const area = h("div", { style: "display:contents" }, carregando()); main.append(area); let f = "";
    const des = async () => { const r = await api(`/pendencias?loja=${loja}${f ? "&situacao=" + f : ""}`); area.replaceChildren(chipsSituacao(r.contagem, f, v => { f = v; des(); }), listaPendencias(r.pendencias, "Nenhuma pendência com este filtro.")); };
    return des();
  }
  if (sub === "anotacoes" && anot) return telaAnotacoes(main, loja);
  main.append(acessoRestrito("Seção não encontrada."));
}
async function telaAnotacoes(main, loja) {
  main.append(h("div", { class: "aviso info" }, h("span", { class: "selo-reservado" }, svg(IC.cadeado), "Reservado"), h("span", { text: "Visível apenas para Hércules e a diretoria, até o Central confirmar se o gerente da loja também poderá ler." })));
  const r = await api(`/lojas/${loja}/anotacoes`);
  if (r.podeEscrever) {
    const t = h("textarea", { id: "an-txt", placeholder: "Anotação sobre a loja" }), msg = h("div", { "aria-live": "assertive" });
    main.append(h("form", { class: "caixa form", onsubmit: async e => { e.preventDefault(); msg.replaceChildren(); try { await api(`/lojas/${loja}/anotacoes`, { method: "POST", body: { texto: t.value } }); toast("Anotação salva"); rotear(); } catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); } } },
      h("label", { class: "campo", for: "an-txt" }, "Nova anotação", t), msg, h("button", { class: "bt prim", text: "Salvar anotação" })));
  }
  main.append(r.anotacoes.length ? h("div", { class: "lista-pend" }, ...r.anotacoes.map(a => h("div", { class: "nota reservado" }, a.texto, h("small", { text: `${a.autor} · ${dataBR(diaDe(a.em))} às ${horaDe(a.em)}` })))) : h("p", { class: "estado", text: "Nenhuma anotação registrada." }));
}

/* ---------- relatórios ---------- */
async function telaRelatorios(main) {
  const q = qs(), adm = ehAdmin(), hj = S.hoje;
  const f = { tipo: adm ? (q.get("tipo") || "completo") : "basico", escopo: adm ? (q.get("escopo") || "rede") : String(S.me.loja), ano: q.get("ano") || hj.slice(0, 4), mes: q.get("mes") || String(Number(hj.slice(5, 7))), visao: q.get("visao") || "mensal", semana: q.get("semana") || "" };
  if (!adm && (q.get("tipo") === "completo" || (q.get("escopo") && q.get("escopo") !== String(S.me.loja)))) { main.append(acessoRestrito("O relatório completo e a visão da rede são exclusivos de Hércules e da diretoria.")); return; }
  const ir = mud => irPara("#/relatorios", { ...f, ...mud });
  main.append(h("h2", { class: "pg-titulo" }, adm ? "Relatórios" : "Relatório da loja", h("small", { text: adm ? "Escolha o período, a visão e a loja ou a rede." : `Loja ${S.me.loja} · relatório básico` })));
  const anoSel = h("select", { id: "r-ano", onchange: e => ir({ ano: e.target.value, semana: "" }) }, ...[0, 1, 2].map(i => String(Number(hj.slice(0, 4)) - i)).map(a => h("option", { value: a, text: a }))); anoSel.value = f.ano;
  const mesSel = h("select", { id: "r-mes", onchange: e => ir({ mes: e.target.value, semana: "" }) }, ...MESES.map((m, i) => h("option", { value: String(i + 1), text: cap(m) }))); mesSel.value = f.mes;
  const seg = (atual, ops, cb, rot) => h("div", { class: "seg", role: "group", "aria-label": rot }, ...ops.map(([v, t]) => h("button", { type: "button", "aria-pressed": v === atual ? "true" : "false", text: t, onclick: () => cb(v) })));
  const filtros = h("div", { class: "filtros" },
    h("label", { for: "r-ano" }, "Ano", anoSel), h("label", { for: "r-mes" }, "Mês", mesSel),
    h("div", { class: "campo" }, "Visão", seg(f.visao, [["semanal", "Semanal"], ["mensal", "Mensal"]], v => ir({ visao: v }), "Visão")));
  if (adm) {
    const lj = h("select", { id: "r-loja", onchange: e => ir({ escopo: e.target.value }) }, h("option", { value: "rede", text: "Rede (6 lojas)" }), ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` }))); lj.value = f.escopo;
    filtros.append(h("label", { for: "r-loja" }, "Loja", lj), h("div", { class: "campo" }, "Relatório", seg(f.tipo, [["basico", "Básico"], ["completo", "Completo"]], v => ir({ tipo: v }), "Tipo de relatório")));
  }
  main.append(filtros);
  const area = h("div", { style: "display:contents" }, carregando()); main.append(area);
  let r;
  try { r = await api("/relatorios?" + new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString()); }
  catch (e) { return area.replaceChildren(e.status === 403 ? acessoRestrito(e.message) : erroBox(e)); }
  const out = [];
  if (r.visao === "semanal") out.push(h("div", { class: "chips", role: "group", "aria-label": "Semana" }, ...r.semanasDoMes.map(s => h("button", { class: "chip", "aria-pressed": s.chave === r.semana.chave ? "true" : "false", text: `${dataCurta(s.inicio)} a ${dataCurta(s.fim)}`, onclick: () => ir({ semana: s.chave }) }))));
  const periodoTxt = r.visao === "semanal" ? `Semana de ${dataCurta(r.inicio)} a ${dataBR(r.fim)}` : mesLongo(`${r.ano}-${pad(r.mes)}`);
  out.push(h("div", { class: "rodape" }, h("p", { class: "estado" }, h("b", { text: `${r.tipo === "completo" ? "Relatório completo" : "Relatório básico"} · ${r.escopo === "rede" ? "Rede" : "Loja " + r.escopo}` }), ` · ${periodoTxt}${r.fim > r.hoje && r.inicio <= r.hoje ? " · parcial até hoje" : ""}`),
    r.tipo === "completo" ? h("button", { class: "bt prim", text: "Exportar PDF", onclick: () => exportarPdf(r, periodoTxt) }) : null));
  if (r.inicio > r.hoje) { out.push(vazio("Período sem dados", "Este período ainda não começou.")); return area.replaceChildren(...out); }
  if (r.panorama) out.push(...panoramaEl(r, f));
  const ag = agregado(r.lojas);
  out.push(h("div", { class: "kpis k4" },
    h("div", { class: "kpi" }, h("b", { text: ag.execucao == null ? "–" : `${ag.execucao}%` }), h("span", { text: "execução do checklist" })),
    h("div", { class: "kpi" }, h("b", { text: String(ag.concluidos) }), h("span", { text: `dias concluídos${r.lojas.length > 1 ? " (soma das lojas)" : ""}` })),
    h("div", { class: "kpi" }, h("b", { text: String(ag.incompletos) }), h("span", { text: "dias incompletos" })),
    h("div", { class: "kpi" + (ag.semRegistro ? " alerta" : "") }, h("b", { text: String(ag.semRegistro) }), h("span", { text: "dias sem registro" })),
    h("div", { class: "kpi" }, h("b", { text: `${ag.compF}/${ag.compT}` }), h("span", { text: "compromissos do período" })),
    h("div", { class: "kpi" }, h("b", { text: String(ag.p.abertas) }), h("span", { text: `pendências em aberto · ${ag.p.atrasadas} atrasada(s)` })),
    h("div", { class: "kpi" }, h("b", { text: String(ag.p.resolvidas) }), h("span", { text: "resolvidas no período" })),
    h("div", { class: "kpi" + (ag.fat.alertas ? " alerta" : "") }, h("b", { text: ag.fat.pct == null ? "–" : `${ag.fat.pct}%` }), h("span", { text: `itens de faturamento conformes · ${ag.fat.alertas} alerta(s)` })),
    h("div", { class: "kpi" }, h("b", { class: "pequeno", text: "Indicador em configuração" }), h("span", { text: "nota de cultura (0 a 100)" }))));
  out.push(...setoresEl(r.lojas), ...faturamentoEl(r), ...(ehAdmin() ? herculesEl(r.lojas) : []));
  if (r.lojas.length > 1) {
    const pctOuNull = (a, b) => b ? Math.round(a / b * 100) : null;
    out.push(h("h2", { class: "sec-titulo", text: "Ranking das lojas" }),
      ranking({ lojas: r.lojas, link: l => `#/relatorios?${new URLSearchParams({ ...f, escopo: String(l.loja) })}`, metricas: [
        { id: "exec", rotulo: "Execução do checklist", max: 100, valor: l => l.execucao, fmt: v => `${v}%`, detalhe: l => `${l.concluidos} concluídos · ${l.incompletos} incompletos · ${l.semRegistro} sem registro` },
        { id: "conc", rotulo: "Dias concluídos", max: Math.max(1, ...r.lojas.map(l => l.diasCorridos)), valor: l => l.diasCorridos ? l.concluidos : null, fmt: v => String(v), detalhe: l => `de ${l.diasCorridos} dia(s) no período` },
        { id: "comp", rotulo: "Compromissos", max: 100, valor: l => pctOuNull(l.compromissosFeitos, l.compromissosTotal), fmt: v => `${v}%`, detalhe: l => `${l.compromissosFeitos} de ${l.compromissosTotal} semanais e mensais` },
        { id: "res", rotulo: "Pendências resolvidas", valor: l => l.pendencias.resolvidas, fmt: v => String(v), detalhe: l => `${l.pendencias.criadas} criada(s) no período · ${l.pendencias.mensais} seguiram para o mês` },
        { id: "atr", rotulo: "Pendências atrasadas", menorMelhor: true, valor: l => l.pendencias.atrasadas, fmt: v => String(v), detalhe: l => `${l.pendencias.abertas} em aberto no total` }] }),
      h("details", { class: "ver-tabela" }, h("summary", { text: "Ver os números em tabela" }), h("div", { class: "tabela-wrap" }, h("table", {},
      h("thead", {}, h("tr", {}, ...["Loja", "Execução", "Concluídos", "Incompletos", "Sem registro", "Compromissos", "Em aberto", "Atrasadas", "Resolvidas", "Seguiram p/ mês", "Cultura"].map((t, i) => h("th", { class: i ? "c" : "", text: t })))),
      h("tbody", {}, ...r.lojas.map(l => h("tr", { class: "clicavel", onclick: () => ir({ escopo: String(l.loja) }) }, h("td", { text: `Loja ${l.loja}` }), h("td", { class: "c", text: l.execucao == null ? "–" : `${l.execucao}%` }),
        h("td", { class: "c", text: String(l.concluidos) }), h("td", { class: "c", text: String(l.incompletos) }), h("td", { class: "c", text: String(l.semRegistro) }), h("td", { class: "c", text: `${l.compromissosFeitos}/${l.compromissosTotal}` }),
        h("td", { class: "c", text: String(l.pendencias.abertas) }), h("td", { class: "c", text: String(l.pendencias.atrasadas) }), h("td", { class: "c", text: String(l.pendencias.resolvidas) }), h("td", { class: "c", text: String(l.pendencias.mensais) }), h("td", { class: "c" }, culturaEl(l.cultura)))))))));
  }
  r.lojas.forEach(l => out.push(...secaoLoja(r, l)));
  area.replaceChildren(...out);
}
function panoramaEl(r, f) {
  const pan = r.panorama, top = pan[0], pesos = r.pesosNota;
  if (!top || top.nota == null) return [h("h2", { class: "sec-titulo", text: "Panorama geral" }), h("p", { class: "estado", text: "Sem dados suficientes no período para o panorama." })];
  const empatadas = pan.filter(x => x.nota === top.nota);
  return [h("h2", { class: "sec-titulo", text: "Panorama geral · melhor loja do período" }),
    h("div", { class: "panorama" },
      h("div", { class: "campea" }, h("small", { text: empatadas.length > 1 ? "Empate no 1º lugar" : "Melhor loja do período" }), h("h3", { text: empatadas.map(x => `Loja ${x.loja}`).join(" e ") }),
        h("div", {}, h("span", { class: "nota-g", text: String(top.nota) }), h("span", { text: " / 100 · nota da rotina" })),
        h("ul", {}, h("li", {}, "Execução ", h("b", { text: top.partes.execucao == null ? "–" : `${top.partes.execucao}%` })), h("li", {}, "Faturamento ", h("b", { text: top.partes.faturamento == null ? "–" : `${top.partes.faturamento}%` })),
          h("li", {}, "Compromissos ", h("b", { text: top.partes.compromissos == null ? "–" : `${top.partes.compromissos}%` })), h("li", {}, "Pendências em dia ", h("b", { text: `${top.partes.pendenciasEmDia}%` }))),
        h("p", { text: `Nota = execução do checklist ${pesos.execucao}% + itens de faturamento conformes ${pesos.faturamento}% + compromissos ${pesos.compromissos}% + pendências em dia ${pesos.pendenciasEmDia}%. Visível só para Hércules e diretoria.` })),
      ranking({ lojas: pan, link: l => `#/relatorios?${new URLSearchParams({ ...f, escopo: String(l.loja) })}`, metricas: [
        { id: "nota", rotulo: "Nota da rotina", max: 100, valor: l => l.nota, fmt: v => String(v), detalhe: l => `execução ${l.partes.execucao ?? "–"}% · faturamento ${l.partes.faturamento ?? "–"}% · compromissos ${l.partes.compromissos ?? "–"}%` },
        { id: "fat", rotulo: "Faturamento conforme", max: 100, valor: l => l.partes.faturamento, fmt: v => `${v}%`, detalhe: l => `${l.alertasFaturamento} alerta(s) no período` },
        { id: "alertas", rotulo: "Alertas de faturamento", menorMelhor: true, valor: l => l.alertasFaturamento, fmt: v => String(v), detalhe: l => `faturamento conforme ${l.partes.faturamento ?? "–"}%` }] }))];
}
function setoresEl(lojas) {
  const tot = {}; lojas.forEach(l => l.porSetor.forEach(x => { const t = tot[x.setor] = tot[x.setor] || { setor: x.setor, total: 0, abertas: 0, atrasadas: 0, resolvidas: 0, fatores: {} };
    ["total", "abertas", "atrasadas", "resolvidas"].forEach(k => t[k] += x[k]); Object.entries(x.fatores).forEach(([k, v]) => t.fatores[k] = (t.fatores[k] || 0) + v); }));
  const lista = Object.values(tot).sort((a, b) => b.total - a.total), max = Math.max(1, ...lista.map(x => x.total));
  const out = [h("h2", { class: "sec-titulo", text: "Pendências por setor" })];
  if (!lista.length) return [...out, h("p", { class: "estado", text: "Nenhuma pendência no período." })];
  out.push(h("section", { class: "caixa" },
    h("div", { class: "legenda" }, h("span", {}, h("span", { class: "st-ic", style: "background:var(--brand)" }), "Resolvidas"), h("span", {}, h("span", { class: "st-ic", style: "background:var(--laranja)" }), "Em aberto no prazo"), h("span", {}, h("span", { class: "st-ic", style: "background:var(--bad)" }), "Atrasadas")),
    h("div", { class: "setor-bars" }, ...lista.map(x => { const noPrazo = x.abertas - x.atrasadas;
      return h("div", { class: "setor-l", title: `${x.setor}: ${x.resolvidas} resolvida(s), ${noPrazo} em aberto no prazo, ${x.atrasadas} atrasada(s)` },
        h("span", { class: "nm", text: x.setor }),
        h("span", { class: "pilha", style: `width:${Math.max(8, x.total / max * 100)}%` }, x.resolvidas ? h("i", { class: "r", style: `flex:${x.resolvidas}` }) : null, noPrazo ? h("i", { class: "a", style: `flex:${noPrazo}` }) : null, x.atrasadas ? h("i", { class: "t", style: `flex:${x.atrasadas}` }) : null),
        h("b", { style: "text-align:right", text: String(x.total) }),
        h("span", { class: "fat", text: "Fatores: " + Object.entries(x.fatores).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} (${v})`).join(" · ") }));
    }))));
  return out;
}
function faturamentoEl(r) {
  const out = [h("h2", { class: "sec-titulo", text: "Faturamento: preço, oferta, balança, refrigeração e caixas" })];
  const comDado = r.lojas.filter(l => l.faturamento.esperado);
  if (!comDado.length) return [...out, h("p", { class: "estado", text: "Estes itens entraram no checklist em 15/12/2026. Ainda não há registros neste período." })];
  const its = comDado[0].faturamento.itens;
  out.push(h("div", { class: "tabela-wrap" }, h("table", {},
    h("thead", {}, h("tr", {}, h("th", { text: "Item" }), ...(r.lojas.length > 1 ? r.lojas.map(l => h("th", { class: "c", text: `Loja ${l.loja}` })) : [h("th", { class: "c", text: "Conformes" }), h("th", { class: "c", text: "Alertas" })]))),
    h("tbody", {}, ...its.map(i => h("tr", {}, h("td", { text: i.titulo }),
      ...(r.lojas.length > 1 ? r.lojas.map(l => { const x = l.faturamento.itens.find(y => y.id === i.id) || { alertas: 0, conformes: 0, dias: 0 };
        return h("td", { class: "c" }, x.dias ? h("span", { class: "fat-st " + (x.alertas ? "nok" : x.conformes >= x.dias ? "ok" : "sem"), text: x.alertas ? `${x.alertas} alerta` : `${x.conformes}/${x.dias}` }) : "–"); })
        : (() => { const x = r.lojas[0].faturamento.itens.find(y => y.id === i.id); return [h("td", { class: "c", text: `${x.conformes}/${x.dias}` }), h("td", { class: "c" }, h("span", { class: "fat-st " + (x.alertas ? "nok" : "ok"), text: String(x.alertas) }))]; })())))))));
  const ocorr = r.lojas.flatMap(l => (l.faturamento.ocorrencias || []).map(o => ({ ...o, loja: l.loja })));
  if (r.tipo === "completo" && ocorr.length) out.push(h("details", { class: "ver-tabela", open: true }, h("summary", { text: `Ocorrências de faturamento (${ocorr.length})` }),
    h("div", { class: "lista-pend" }, ...ocorr.map(o => h("div", { class: "nota", style: "border-left-color:var(--bad)" }, h("b", { text: `Loja ${o.loja} · ${dataCurta(o.dia)} · ${o.item} · ${SIT_CURTO[o.situacao]}` }), o.obs || "Sem observação.")))));
  return out;
}
function herculesEl(lojas) {
  const resp = lojas.reduce((s, l) => s + l.hercules.respondidas, 0), ag = lojas.reduce((s, l) => s + l.hercules.aguardando, 0);
  const tempos = lojas.filter(l => l.hercules.mediaHoras != null).map(l => l.hercules.mediaHoras);
  return [h("h2", { class: "sec-titulo", text: "Respostas do Hércules" }), h("div", { class: "kpis" },
    h("div", { class: "kpi" }, h("b", { text: String(resp) }), h("span", { text: "pendências respondidas" })),
    h("a", { class: "kpi" + (ag ? " alerta" : ""), href: "#/pendencias?semResposta=1", style: "text-decoration:none" }, h("b", { text: String(ag) }), h("span", { text: "aguardando resposta" })),
    h("div", { class: "kpi" }, h("b", { text: tempos.length ? `${Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length)} h` : "–" }), h("span", { text: "tempo médio até a 1ª resposta" })))];
}
function agregado(lojas) {
  const corr = lojas.filter(l => l.execucao != null), soma = k => lojas.reduce((s, l) => s + l[k], 0);
  const p = { abertas: 0, atrasadas: 0, resolvidas: 0, mensais: 0 }; lojas.forEach(l => Object.keys(p).forEach(k => p[k] += l.pendencias[k]));
  return { execucao: corr.length ? Math.round(corr.reduce((s, l) => s + l.execucao, 0) / corr.length) : null, concluidos: soma("concluidos"), incompletos: soma("incompletos"), semRegistro: soma("semRegistro"), compF: soma("compromissosFeitos"), compT: soma("compromissosTotal"), p,
    fat: (() => { const e = lojas.reduce((s, l) => s + l.faturamento.esperado, 0), c = lojas.reduce((s, l) => s + l.faturamento.conformes, 0); return { pct: e ? Math.round(c / e * 100) : null, alertas: lojas.reduce((s, l) => s + l.faturamento.alertas, 0) }; })() };
}
const sitPill = s => h("span", { class: "pill " + ({ ok: "ok", na: "zero", nok: "ruim", p: "meio", b: "ruim", conferir: "zero" }[s] || "zero"), text: s === "conferir" ? "Sem registro" : SIT[s] });
function secaoLoja(r, l) {
  const multi = r.lojas.length > 1, out = [];
  if (multi && r.tipo === "basico") return out;
  if (multi) out.push(h("h2", { class: "sec-titulo", text: `Loja ${l.loja}` }), h("p", { class: "estado", text: `Execução ${l.execucao ?? "–"}% · ${l.concluidos} concluídos, ${l.incompletos} incompletos, ${l.semRegistro} sem registro · ${l.pendencias.abertas} pendência(s) em aberto` }));
  if (l.atencao && l.atencao.length) out.push(h("section", { class: "caixa", style: "border-left:4px solid var(--warn)" }, h("h3", { text: "Pontos de atenção" }), h("ul", {}, ...l.atencao.map(a => h("li", { text: a })))));
  if (!multi) out.push(h("h2", { class: "sec-titulo", text: "Compromissos do período" }));
  const umSo = l.compromissos.length === 1;
  out.push(h("section", { class: "caixa", style: "gap:0" }, ...l.compromissos.map(c => { const f = c.itens.filter(i => i.situacao !== "conferir").length;
    return h("details", { class: "comp", open: umSo || (!c.futuro && f < c.itens.length && c.freq === "mes") },
      h("summary", {}, h("span", { text: c.rotulo }), c.futuro ? h("span", { class: "pill neutro", text: "Período futuro" }) : h("span", { class: "pill " + (f === c.itens.length ? "ok" : f ? "meio" : "zero"), text: `${f}/${c.itens.length}` })),
      c.futuro ? null : h("div", { class: "lista-comp", style: "padding-bottom:8px" }, ...c.itens.map(i => h("div", {}, h("span", {}, i.titulo, i.obs ? h("span", { class: "meta", text: ` — ${i.obs}` }) : null), sitPill(i.situacao))))); })));
  if (r.tipo !== "completo") {
    if (!multi) out.push(h("h2", { class: "sec-titulo", text: "Resumo das pendências" }), h("div", { class: "caixa" }, h("div", { class: "lista-comp" },
      h("div", {}, h("span", { text: "Criadas no período" }), h("b", { text: String(l.pendencias.criadas) })), h("div", {}, h("span", { text: "Em aberto" }), h("b", { text: String(l.pendencias.abertas) })),
      h("div", {}, h("span", { text: "Atrasadas" }), h("b", { text: String(l.pendencias.atrasadas) })), h("div", {}, h("span", { text: "Resolvidas no período" }), h("b", { text: String(l.pendencias.resolvidas) })),
      h("div", {}, h("span", { text: "Seguiram para o acompanhamento do mês" }), h("b", { text: String(l.pendencias.mensais) }))), h("a", { href: "#/pendencias", class: "link-bt", text: "Ver pendências ›" })));
    return out;
  }
  out.push(h("h3", { class: "sec-titulo", style: "font-size:1.05rem", text: `Dia a dia${multi ? ` · Loja ${l.loja}` : ""}` }), h("div", { class: "tabela-wrap" }, h("table", {},
    h("thead", {}, h("tr", {}, ...["Dia", "Abertura", "Minuto Central", "Durante o dia", "Fechamento", "Total", "Situação", "Não conformes"].map((t, i) => h("th", { class: i ? "c" : "", text: t })))),
    h("tbody", {}, ...l.dias.map(d => { const fut = d.status === "futuro", b = k => d.blocos[k] || { feitos: 0, total: 0 };
      return h("tr", { class: "clicavel", onclick: () => location.hash = `#/loja/${l.loja}/dia/${d.dia}` }, h("td", { text: `${DIAS3[diaSemana(d.dia)]} ${dataCurta(d.dia)}` }),
        ...["abertura", "minuto", "durante", "fechamento"].map(k => h("td", { class: "c" }, pctPill(b(k).feitos, b(k).total, fut))),
        h("td", { class: "c", text: fut ? "–" : `${d.pct}%` }), h("td", { class: "c" }, statusPill(d)), h("td", { class: "c", text: fut ? "–" : String(d.fora) })); })))));
  out.push(h("h3", { class: "sec-titulo", style: "font-size:1.05rem", text: "Observações operacionais" }), l.observacoes.length ? h("div", { class: "tabela-wrap" }, h("table", {},
    h("thead", {}, h("tr", {}, ...["Período", "Etapa · item", "Situação", "Observação", "Por"].map(t => h("th", { text: t })))),
    h("tbody", {}, ...l.observacoes.map(o => h("tr", {}, h("td", { text: o.freq === "dia" ? dataCurta(o.periodo) : o.freq === "semana" ? "Semana" : "Mês" }), h("td", { text: `${o.bloco} · ${o.item}` }), h("td", {}, sitPill(o.situacao)), h("td", { text: o.obs }), h("td", { text: `${o.por} · ${o.hora}` }))))))
    : h("p", { class: "estado", text: "Nenhuma observação registrada no período." }));
  out.push(h("h3", { class: "sec-titulo", style: "font-size:1.05rem", text: "Pendências e prazos" }), l.pendenciasLista.length ? h("div", { class: "tabela-wrap" }, h("table", {},
    h("thead", {}, h("tr", {}, ...["#", "Origem", "Setor · fator", "Problema", "Responsável", "Prazo", "Situação", "Resposta do Hércules", "Resolução"].map(t => h("th", { text: t })))),
    h("tbody", {}, ...l.pendenciasLista.map(p => h("tr", { class: "clicavel", onclick: () => location.hash = `#/pendencia/${p.id}` }, h("td", { text: String(p.id) }), h("td", { text: dataCurta(p.data_origem) }), h("td", { text: `${p.setor} · ${p.fator}` }), h("td", { text: p.descricao }), h("td", { text: p.responsavel }),
      h("td", { style: p.situacao_efetiva === "atrasada" ? "color:var(--bad);font-weight:700" : "", text: dataCurta(p.prazo) }),
      h("td", {}, h("span", { class: "pill " + PSIT[p.situacao_efetiva][1], text: PSIT[p.situacao_efetiva][0] }), p.nao_resolvida_no_dia ? h("div", { class: "meta", text: "Não resolvida no dia · mês" }) : null),
      h("td", { text: p.primeira_resposta ? `${dataCurta(diaDe(p.primeira_resposta))} ${horaDe(p.primeira_resposta)}` : "Sem resposta", style: p.primeira_resposta ? "" : "color:var(--warn);font-weight:700" }),
      h("td", { text: p.resolvida_em ? `${dataBR(p.resolvida_dia)} ${p.resolvida_hora}` : "–" }))))))
    : h("p", { class: "estado", text: "Nenhuma pendência no período." }));
  return out;
}

/* ---------- PDF do relatório completo ---------- */
const limpo = t => String(t ?? "").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/…/g, "...").replace(/·/g, "·").replace(/[^\x00-\xFF]/g, "");
function exportarPdf(r, periodoTxt) {
  if (!window.jspdf) return toast("Não foi possível carregar o gerador de PDF.", "erro");
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" }), W = 210, M = 14;
  const C = { escuro: [8, 73, 37], verde: [10, 131, 68], lima: [201, 226, 17], cinza: [86, 102, 91], aviso: [169, 88, 12], linha: [224, 214, 196] };
  const titulo = `Relatório completo · ${r.escopo === "rede" ? "Rede (6 lojas)" : "Loja " + r.escopo}`;
  const topo = () => {
    doc.setFillColor(...C.escuro); doc.rect(0, 0, W, 30, "F");
    [[C.lima, 0, .28], [C.verde, .28, .62], [[191, 27, 44], .62, .8], [[246, 131, 19], .8, 1]].forEach(([c, a, b]) => { doc.setFillColor(...c); doc.rect(W * a, 30, W * (b - a), 1.5, "F"); });
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...C.lima); doc.text("SOMOS CENTRAL  ·  ROTINA DO GERENTE", M, 10);
    doc.setFontSize(17); doc.setTextColor(255, 255, 255); doc.text(limpo(titulo), M, 19);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(207, 227, 210); doc.text(limpo(`${periodoTxt} · visão ${r.visao}`), M, 25.5);
  };
  topo();
  let y = 40;
  const sec = t => { if (y > 260) { doc.addPage(); y = 18; } doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...C.escuro); doc.text(limpo(t.toUpperCase()), M, y); doc.setDrawColor(...C.verde); doc.setLineWidth(.5); doc.line(M, y + 1.8, M + 16, y + 1.8); y += 6; };
  const tab = (head, body, opts = {}) => { doc.autoTable({ startY: y, head: [head.map(limpo)], body: body.map(l => l.map(limpo)), margin: { left: M, right: M }, styles: { fontSize: 8, cellPadding: 1.8, lineColor: C.linha, lineWidth: .1 }, headStyles: { fillColor: C.escuro, textColor: C.lima, fontSize: 7.5 }, alternateRowStyles: { fillColor: [246, 241, 231] }, ...opts }); y = doc.lastAutoTable.finalY + 8; };
  const ag = agregado(r.lojas);
  sec("Resumo do período");
  tab(["Execução do checklist", "Dias concluídos", "Incompletos", "Sem registro", "Compromissos", "Em aberto", "Atrasadas", "Resolvidas", "Cultura"],
    [[ag.execucao == null ? "-" : ag.execucao + "%", ag.concluidos, ag.incompletos, ag.semRegistro, `${ag.compF}/${ag.compT}`, ag.p.abertas, ag.p.atrasadas, ag.p.resolvidas, "Em configuração"].map(String)]);
  if (r.panorama && r.panorama[0] && r.panorama[0].nota != null) {
    sec("Panorama geral · ranking pela nota da rotina");
    tab(["Posição", "Loja", "Nota", "Execução", "Faturamento", "Compromissos", "Pendências em dia", "Alertas de faturamento"], r.panorama.map((x, i) => [`${i + 1}º`, `Loja ${x.loja}`, x.nota == null ? "-" : String(x.nota), x.partes.execucao == null ? "-" : x.partes.execucao + "%", x.partes.faturamento == null ? "-" : x.partes.faturamento + "%", x.partes.compromissos == null ? "-" : x.partes.compromissos + "%", x.partes.pendenciasEmDia + "%", String(x.alertasFaturamento)]),
      { didParseCell: d => { if (d.section === "body" && d.row.index === 0) { d.cell.styles.fillColor = [201, 226, 17]; d.cell.styles.fontStyle = "bold"; } } });
    doc.setFontSize(7.5); doc.setTextColor(...C.cinza); doc.text(limpo(`Nota = execução ${r.pesosNota.execucao}% + faturamento ${r.pesosNota.faturamento}% + compromissos ${r.pesosNota.compromissos}% + pendências em dia ${r.pesosNota.pendenciasEmDia}%.`), M, y - 4); y += 2;
  }
  {
    const st = {}; r.lojas.forEach(l => l.porSetor.forEach(x => { const t = st[x.setor] = st[x.setor] || [0, 0, 0, 0, {}]; t[0] += x.total; t[1] += x.abertas; t[2] += x.atrasadas; t[3] += x.resolvidas; Object.entries(x.fatores).forEach(([k, v]) => t[4][k] = (t[4][k] || 0) + v); }));
    if (Object.keys(st).length) { sec("Pendências por setor"); tab(["Setor", "Total", "Em aberto", "Atrasadas", "Resolvidas", "Fatores"], Object.entries(st).sort((a, b) => b[1][0] - a[1][0]).map(([k, t]) => [k, String(t[0]), String(t[1]), String(t[2]), String(t[3]), Object.entries(t[4]).map(([f, v]) => `${f} (${v})`).join(", ")])); }
    const fl = r.lojas.filter(l => l.faturamento.esperado);
    if (fl.length) { sec("Faturamento: itens conformes e alertas"); tab(["Loja", "Conformes", "Alertas", "Sem registro", "% conforme"], fl.map(l => [`Loja ${l.loja}`, String(l.faturamento.conformes), String(l.faturamento.alertas), String(l.faturamento.semRegistro), l.faturamento.pct + "%"])); }
  }
  if (r.lojas.length > 1) {
    sec("Ranking · execução do checklist");
    const ord = [...r.lojas].sort((a, b) => (b.execucao ?? -1) - (a.execucao ?? -1)), bx = M + 46, bw = W - 2 * M - 46 - 16;
    let pos = 0, ant;
    ord.forEach((l, i) => {
      if (l.execucao !== ant) { pos = i + 1; ant = l.execucao; }
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...(pos === 1 ? C.verde : C.cinza)); doc.text(`${pos}º`, M, y + 3.6);
      doc.setTextColor(30, 30, 30); doc.text(`Loja ${l.loja}`, M + 9, y + 3.6);
      doc.setFillColor(242, 236, 223); doc.roundedRect(bx, y, bw, 5, 1.2, 1.2, "F");
      if (l.execucao) { doc.setFillColor(...(pos === 1 ? C.verde : [61, 150, 98])); doc.roundedRect(bx, y, Math.max(2.4, bw * l.execucao / 100), 5, 1.2, 1.2, "F"); }
      doc.setTextColor(30, 30, 30); doc.text(l.execucao == null ? "-" : `${l.execucao}%`, W - M, y + 3.6, { align: "right" });
      y += 7.4;
    });
    y += 4;
    sec("Detalhe por loja"); tab(["Loja", "Execução", "Concluídos", "Incompletos", "Sem registro", "Compromissos", "Em aberto", "Atrasadas", "Resolvidas", "Seguiram p/ mês"], r.lojas.map(l => [`Loja ${l.loja}`, l.execucao == null ? "-" : l.execucao + "%", l.concluidos, l.incompletos, l.semRegistro, `${l.compromissosFeitos}/${l.compromissosTotal}`, l.pendencias.abertas, l.pendencias.atrasadas, l.pendencias.resolvidas, l.pendencias.mensais].map(String))); }
  r.lojas.forEach(l => {
    if (r.lojas.length > 1) { doc.addPage(); y = 18; doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.setTextColor(...C.escuro); doc.text(`Loja ${l.loja}`, M, y); y += 8; }
    if (l.atencao.length) { sec("Pontos de atenção"); doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(30, 30, 30); l.atencao.forEach(a => { const ls = doc.splitTextToSize(limpo("• " + a), W - 2 * M); if (y + ls.length * 4.2 > 285) { doc.addPage(); y = 18; } doc.text(ls, M, y); y += ls.length * 4.2 + 1; }); y += 4; }
    sec("Dia a dia");
    tab(["Dia", "Abertura", "Minuto Central", "Durante o dia", "Fechamento", "Total", "Situação", "Não conformes"], l.dias.map(d => { const fut = d.status === "futuro", b = k => d.blocos[k] || { feitos: 0, total: 0 }; return [`${DIAS3[diaSemana(d.dia)]} ${dataCurta(d.dia)}`, ...["abertura", "minuto", "durante", "fechamento"].map(k => fut ? "-" : `${b(k).feitos}/${b(k).total}`), fut ? "-" : d.pct + "%", STATUS[d.status][0], fut ? "-" : String(d.fora)]; }),
      { columnStyles: { 1: { halign: "center" }, 2: { halign: "center" }, 3: { halign: "center" }, 4: { halign: "center" }, 5: { halign: "center" }, 7: { halign: "center" } } });
    sec("Compromissos");
    tab(["Período", "Compromisso", "Situação", "Observação"], l.compromissos.filter(c => !c.futuro).flatMap(c => c.itens.map(i => [c.rotulo, i.titulo, i.situacao === "conferir" ? "Sem registro" : SIT[i.situacao], i.obs || ""])));
    sec("Observações operacionais");
    l.observacoes.length ? tab(["Período", "Etapa · item", "Situação", "Observação", "Por"], l.observacoes.map(o => [o.freq === "dia" ? dataCurta(o.periodo) : o.freq === "semana" ? "Semana" : "Mês", `${o.bloco} · ${o.item}`, SIT[o.situacao], o.obs, `${o.por} ${o.hora}`]), { columnStyles: { 3: { cellWidth: 70 } } })
      : (doc.setFontSize(9), doc.setTextColor(...C.cinza), doc.text("Nenhuma observação no período.", M, y), y += 8);
    sec("Pendências e prazos");
    l.pendenciasLista.length ? tab(["#", "Origem", "Setor · fator", "Problema", "Responsável", "Prazo", "Situação", "Resposta Hércules", "Resolução"], l.pendenciasLista.map(p => [String(p.id), dataBR(p.data_origem), `${p.setor} · ${p.fator}`, p.descricao, p.responsavel, dataBR(p.prazo), PSIT[p.situacao_efetiva][0] + (p.nao_resolvida_no_dia ? " · não resolvida no dia" : ""), p.primeira_resposta ? `${dataCurta(diaDe(p.primeira_resposta))} ${horaDe(p.primeira_resposta)}` : "Sem resposta", p.resolvida_em ? `${dataBR(p.resolvida_dia)} ${p.resolvida_hora}` : "-"]), { columnStyles: { 3: { cellWidth: 40 } } })
      : (doc.setFontSize(9), doc.setTextColor(...C.cinza), doc.text("Nenhuma pendência no período.", M, y), y += 8);
  });
  const n = doc.getNumberOfPages(), agora = new Date();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...C.cinza); doc.text(limpo(`Gerado em ${dataBR(hojeLocal())} às ${horaDe(agora.toISOString())} por ${S.me.nome} · Rotina do Gerente · Programa Somos Central`), M, 291); doc.text(`${i}/${n}`, W - M, 291, { align: "right" }); }
  const nome = `Relatorio-completo-${r.escopo === "rede" ? "Rede" : "Loja-" + r.escopo}-${r.visao === "semanal" ? r.inicio + "-a-" + r.fim : r.ano + "-" + pad(r.mes)}.pdf`;
  doc.save(nome); toast("PDF gerado");
}

/* ---------- relatos reservados ---------- */
async function blocoAcessos() {
  const box = h("section", { class: "caixa acessos" }, h("h3", { text: "Últimos acessos" }), carregando());
  try {
    const { usuarios } = await api("/acessos"), hq = usuarios.find(u => u.perfil === "geral");
    const fmt = iso => iso ? `${dataBR(diaDe(iso))} às ${horaDe(iso)}` : "—";
    box.lastChild.replaceWith(h("div", { style: "display:contents" },
      hq ? h("div", { class: "kpis" },
        h("div", { class: "kpi" }, h("b", { class: "pequeno", style: "color:var(--brand-ink)", text: fmt(hq.ultimoAcesso) }), h("span", { text: "último acesso do Hércules" })),
        h("div", { class: "kpi" }, h("b", { class: "pequeno", style: "color:var(--brand-ink)", text: fmt(hq.ultimaResposta) }), h("span", { text: "última resposta a uma demanda" })),
        h("div", { class: "kpi" }, h("b", { class: "pequeno", style: "color:var(--brand-ink)", text: fmt(hq.ultimoRelato) }), h("span", { text: "último relato reservado" })),
        h("div", { class: "kpi" }, h("b", { class: "pequeno", style: "color:var(--brand-ink)", text: fmt(hq.ultimoRelatorio) }), h("span", { text: "último relatório consultado" }))) : null,
      h("details", { class: "ver-tabela" }, h("summary", { text: "Último acesso de todas as contas" }), h("div", { class: "tabela-wrap" }, h("table", {},
        h("thead", {}, h("tr", {}, ...["Conta", "Perfil", "Último acesso"].map(t => h("th", { text: t })))),
        h("tbody", {}, ...usuarios.map(u => h("tr", {}, h("td", { text: u.nome }), h("td", { text: `${PERFIL[u.perfil]}${u.loja ? ` · Loja ${u.loja}` : ""}` }), h("td", { text: fmt(u.ultimoAcesso) })))))))));
  } catch (e) { box.lastChild.replaceWith(erroBox(e)); }
  return box;
}
async function telaRelatos(main) {
  main.append(h("h2", { class: "pg-titulo" }, "Relatos reservados", h("small", { text: "Área restrita a Hércules e à diretoria. Não aparece em buscas, relatórios nem exportações." })));
  const r = await api("/relatos");
  main.append(await blocoAcessos());
  if (r.podeEscrever) {
    const tit = h("input", { id: "rl-t", required: true }), data = h("input", { id: "rl-d", type: "date", value: S.hoje, max: S.hoje }), txt = h("textarea", { id: "rl-x", required: true, style: "min-height:120px" });
    const lj = h("select", { id: "rl-l" }, h("option", { value: "", text: "Não se aplica" }), ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` }))), msg = h("div", { "aria-live": "assertive" });
    main.append(h("details", { class: "caixa" }, h("summary", { style: "cursor:pointer;font-weight:700", text: "+ Novo relato" }),
      h("form", { class: "form", style: "margin-top:10px", onsubmit: async e => { e.preventDefault(); msg.replaceChildren(); try { await api("/relatos", { method: "POST", body: { titulo: tit.value, data: data.value, loja: lj.value || null, texto: txt.value } }); toast("Relato salvo"); rotear(); } catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); } } },
        h("label", { class: "campo", for: "rl-t" }, "Título", tit), h("div", { class: "linha" }, h("label", { class: "campo", for: "rl-d" }, "Data", data), h("label", { class: "campo", for: "rl-l" }, "Unidade relacionada", lj)),
        h("label", { class: "campo", for: "rl-x" }, "Relato", txt), msg, h("button", { class: "bt prim", text: "Salvar relato" }))));
  }
  main.append(r.relatos.length ? h("div", { class: "lista-pend" }, ...r.relatos.map(x => h("a", { class: "pend", href: `#/relato/${x.id}`, style: "border-left-color:var(--bad)" },
    h("div", { class: "tags" }, h("span", { class: "selo-reservado", text: "Reservado" }), x.loja ? h("span", { class: "pill lima", text: `Loja ${x.loja}` }) : null), h("div", { class: "t", text: x.titulo }), h("div", { class: "m" }, h("span", { text: dataBR(x.data) }), h("span", { text: x.autor }))))) : vazio("Nenhum relato", "Os relatos registrados por Hércules aparecem aqui."));
}
async function telaRelato(main, m) {
  const { relato: x } = await api(`/relatos/${m[1]}`);
  main.append(h("a", { href: "#/relatos", class: "link-bt", text: "‹ Relatos reservados" }), h("article", { class: "caixa" },
    h("div", { class: "tags", style: "display:flex;gap:6px" }, h("span", { class: "selo-reservado" }, svg(IC.cadeado), "Reservado"), x.loja ? h("span", { class: "pill lima", text: `Loja ${x.loja}` }) : null),
    h("h2", { class: "pg-titulo", style: "font-size:1.4rem" }, x.titulo, h("small", { text: `${cap(dataLonga(x.data))} · ${x.autor} · registrado em ${quando(x.criado_em)}` })), h("p", { style: "white-space:pre-wrap", text: x.texto })));
}

/* ---------- usuários e permissões ---------- */
async function telaUsuarios(main) {
  main.append(h("div", { class: "rodape" }, h("h2", { class: "pg-titulo" }, "Usuários e permissões", h("small", { text: "Cadastre e desative contas, vincule gerentes às lojas e envie links de convite ou de nova senha." })), h("button", { class: "bt prim", text: "+ Nova conta", onclick: () => formConta() })));
  main.append(h("div", { class: "aviso info" }, h("span", { text: "O envio automático por e-mail será definido com o Central. Por enquanto, copie o link do convite e envie à pessoa." })));
  const r = await api("/usuarios");
  main.append(h("div", { class: "tabela-wrap" }, h("table", {},
    h("thead", {}, h("tr", {}, ...["Nome", "E-mail", "Perfil", "Loja", "Situação", "Último acesso", ""].map(t => h("th", { text: t })))),
    h("tbody", {}, ...r.usuarios.map(u => h("tr", { style: u.ativo ? "" : "opacity:.55" }, h("td", { text: u.nome }), h("td", { text: u.email }), h("td", { text: PERFIL[u.perfil] }), h("td", { text: u.loja ? `Loja ${u.loja}` : "Todas" }),
      h("td", {}, h("span", { class: "pill " + (u.ativo ? (u.tem_senha ? "ok" : "meio") : "zero"), text: u.ativo ? (u.tem_senha ? "Ativa" : "Convite pendente") : "Desativada" })),
      h("td", { text: u.ultimo_acesso ? quando(u.ultimo_acesso) : "—" }),
      h("td", {}, h("div", { class: "bts", style: "flex-wrap:nowrap" },
        h("button", { class: "bt", text: "Editar", onclick: () => formConta(u) }),
        u.ativo ? h("button", { class: "bt", text: u.tem_senha ? "Nova senha" : "Convite", onclick: async () => { try { const x = await api(`/usuarios/${u.id}/convite`, { method: "POST", body: {} }); mostrarConvite(u, x.convite); } catch (e) { toast(e.message, "erro"); } } }) : null,
        u.id !== S.me.id ? h("button", { class: "bt", text: u.ativo ? "Desativar" : "Reativar", onclick: async () => { try { await api(`/usuarios/${u.id}`, { method: "PATCH", body: { ativo: !u.ativo } }); toast(u.ativo ? "Conta desativada" : "Conta reativada"); rotear(); } catch (e) { toast(e.message, "erro"); } } }) : null))))))));
}
function mostrarConvite(u, c) {
  const url = location.origin + c.link, inp = h("input", { value: url, readonly: true, style: "width:100%", onfocus: e => e.target.select() });
  const d = modal(u.tem_senha ? "Link de nova senha" : "Link de convite", h("div", { class: "form" }, h("p", {}, "Envie este link para ", h("b", { text: u.nome }), ` (${u.email}). Ele vale por ${c.expira} e só pode ser usado uma vez.`),
    h("label", { class: "campo" }, "Link", inp), h("div", { class: "bts" }, h("button", { class: "bt prim", text: "Copiar link", onclick: async () => { try { await navigator.clipboard.writeText(url); toast("Link copiado"); } catch (e) { inp.select(); } } }), h("button", { class: "bt", text: "Fechar", onclick: () => d.close() }))));
}
function formConta(u) {
  const nome = h("input", { id: "u-n", value: u?.nome || "", required: true }), email = h("input", { id: "u-e", type: "email", value: u?.email || "", required: true });
  const perfil = h("select", { id: "u-p" }, ...Object.entries(PERFIL).map(([v, t]) => h("option", { value: v, text: t }))); perfil.value = u?.perfil || "gerente";
  const loja = h("select", { id: "u-l" }, ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` }))); loja.value = String(u?.loja || 1);
  const campoLoja = h("label", { class: "campo", for: "u-l" }, "Loja vinculada", loja);
  const sync = () => campoLoja.hidden = perfil.value !== "gerente"; perfil.addEventListener("change", sync); sync();
  const msg = h("div", { "aria-live": "assertive" });
  const d = modal(u ? "Editar conta" : "Nova conta", h("form", { class: "form", onsubmit: async e => {
    e.preventDefault(); msg.replaceChildren();
    const body = { nome: nome.value, email: email.value, perfil: perfil.value, loja: perfil.value === "gerente" ? Number(loja.value) : null };
    try {
      if (u) { await api(`/usuarios/${u.id}`, { method: "PATCH", body }); d.close(); toast("Conta atualizada"); rotear(); }
      else { const x = await api("/usuarios", { method: "POST", body }); d.close(); rotear(); mostrarConvite({ ...body, tem_senha: false }, x.convite); }
    } catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); }
  } }, h("label", { class: "campo", for: "u-n" }, "Nome", nome), h("label", { class: "campo", for: "u-e" }, "E-mail", email), h("div", { class: "linha" }, h("label", { class: "campo", for: "u-p" }, "Perfil", perfil), campoLoja),
    u ? h("p", { class: "estado", text: "Mudar perfil ou loja encerra as sessões abertas desta conta." }) : h("p", { class: "estado", text: "Depois de salvar, você recebe o link de convite para a pessoa definir a senha." }),
    msg, h("div", { class: "bts" }, h("button", { class: "bt prim", text: u ? "Salvar" : "Criar conta" }), h("button", { class: "bt", type: "button", text: "Cancelar", onclick: () => d.close() }))));
}

/* ---------- guia da rotina ---------- */
async function telaGuia(main) {
  main.append(h("h2", { class: "pg-titulo" }, "Guia da rotina", h("small", { text: "Princípios básicos do dia a dia e os padrões de cada setor." })));
  S.cfg.guia.forEach((g, i) => main.append(h("section", { class: "caixa guia-sec" }, h("h3", { text: g.titulo }), h("ul", {}, ...g.itens.map(t => h("li", { text: t }))))));
}

/* ---------- roteador ---------- */
const TODOS = ["gerente", "geral", "diretoria", "presidencia"], ADM = ["geral", "diretoria", "presidencia"], GER = ["gerente"], TODOS_M = [...TODOS, "rh"];
const ROTAS = [
  [/^\/hoje$/, "hoje", GER, (mn) => telaDia(mn, S.me.loja, S.hoje)],
  [/^\/dia\/(\d{4}-\d{2}-\d{2})$/, "hoje", GER, (mn, m) => telaDia(mn, S.me.loja, m[1])],
  [/^\/semana(?:\/(\d{4}-\d{2}-\d{2}))?$/, "semana", GER, (mn, m) => telaSemana(mn, S.me.loja, m[1] || S.hoje)],
  [/^\/mes(?:\/(\d{4}-\d{2}))?$/, "mes", GER, (mn, m) => telaMes(mn, S.me.loja, m[1] || S.hoje.slice(0, 7))],
  [/^\/calendario(?:\/(ano|mes|semana)\/(\d{4}-\d{2}-\d{2}))?$/, "calendario", GER, (mn, m) => telaCalendario(mn, S.me.loja, m[1] || "mes", m[2] || S.hoje)],
  [/^\/pendencias$/, "pendencias", TODOS, telaPendencias],
  [/^\/pendencia\/(\d+)$/, "pendencias", TODOS, telaPendencia],
  [/^\/relatorios$/, "relatorios", TODOS, telaRelatorios],
  [/^\/notificacoes$/, "", TODOS_M, telaNotificacoes],
  [/^\/painel$/, "painel", ADM, telaPainel],
  [/^\/lojas$/, "lojas", ADM, telaLojas],
  [/^\/loja\/([1-6])(?:\/(dia|semana|mes|calendario|pendencias|anotacoes)(?:\/(.+))?)?$/, "lojas", ADM, telaLojaAdmin],
  [/^\/relatos$/, "relatos", ADM, telaRelatos],
  [/^\/relato\/(\d+)$/, "relatos", ADM, telaRelato],
  [/^\/usuarios$/, "usuarios", ["diretoria", "presidencia"], telaUsuarios],
  [/^\/guia$/, "guia", TODOS_M, telaGuia],
  [/^\/agenda$/, "agenda", TODOS_M, telaAgenda],
  [/^\/ideias$/, "ideias", TODOS_M, telaIdeias],
  [/^\/ideia\/(\d+)$/, "ideias", TODOS_M, telaIdeia],
  [/^\/comunicados$/, "comunicados", TODOS_M, telaComunicados],
  [/^\/comunicado\/(\d+)$/, "comunicados", ["diretoria", "presidencia"], telaComunicadoAcomp],
  [/^\/rh$/, "rh", ["rh", "diretoria", "presidencia"], telaRH],
  [/^\/comercial$/, "comercial", ["geral", "diretoria", "presidencia"], telaComercial]
];
function inicio() {
  if (!S.me) return "#/login";
  if (S.me.perfil === "gerente") return "#/hoje";
  if (S.me.perfil === "rh") return "#/rh";
  return S.me.escopo && S.me.escopo !== "geral" ? `#/loja/${S.me.escopo}` : "#/painel";
}
async function carregarBase() {
  const [me, cfg] = await Promise.all([api("/me"), api("/config")]);
  S.me = { ...me.usuario }; S.hoje = me.hoje; S.naoLidas = me.naoLidas; S.cfg = cfg;
}
let rotaN = 0;
async function rotear() {
  const n = ++rotaN, caminho = (location.hash.slice(1) || "/").split("?")[0];
  let m;
  if ((m = caminho.match(/^\/convite\/(.+)$/))) return telaConvite(m);
  if (caminho === "/esqueci") return telaEsqueci();
  if (!S.me) { try { await carregarBase(); } catch (e) { S.me = null; } }
  if (n !== rotaN) return;
  if (!S.me) return caminho === "/login" ? telaLogin() : (location.hash = "#/login");
  if (caminho === "/login" || caminho === "/" || caminho === "") return (location.hash = inicio());
  try { const me = await api("/me"); S.naoLidas = me.naoLidas; S.hoje = me.hoje; } catch (e) { if (!S.me) return; }
  if (n !== rotaN) return;
  const rota = ROTAS.find(r => (m = caminho.match(r[0])));
  const lojaAtual = m && rota && rota[1] === "lojas" && m[1] ? Number(m[1]) : null;
  const main = casca(rota ? rota[1] : "", { largo: ehAdmin() || S.me.perfil === "rh" || ["agenda", "ideias", "comunicados", "rh", "comercial"].includes(rota && rota[1]), lojaAtual });
  if (!rota) { main.append(acessoRestrito("Página não encontrada.")); return; }
  if (!rota[2].includes(S.me.perfil)) { main.append(acessoRestrito(S.me.perfil === "gerente" ? "Esta área é exclusiva de Hércules e da diretoria." : "Seu perfil não tem acesso a esta área.")); return; }
  window.scrollTo(0, 0);
  try { await rota[3](main, m); }
  catch (e) { main.append(e.status === 403 ? acessoRestrito(e.message) : erroBox(e)); }
  verificarPopups();
}
window.addEventListener("hashchange", rotear);
// Se o app ficar aberto de um dia para o outro, a tela Hoje troca de data sozinha.
setInterval(() => { const hj = hojeLocal(); if (S.me && hj !== S.hoje) { S.hoje = hj; if (/^#\/(hoje|painel)$/.test(location.hash)) rotear(); } }, 60000);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
rotear();
