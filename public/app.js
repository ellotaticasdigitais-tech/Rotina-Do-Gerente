"use strict";
/* Rotina do Gerente — núcleo, login, checklists, calendário e pendências. */

/* ---------- utilidades ---------- */
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const DIAS3 = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const SIT = { conferir: "A conferir", ok: "Conforme", nok: "Não conforme", na: "Não se aplica", p: "Pendente", b: "Bloqueado" };
const SIT_CURTO = { ok: "Conforme", nok: "Não conforme", na: "N/A", p: "Pendente", b: "Bloqueado" };
const BOTOES = [["ok", "Conforme"], ["nok", "Não conforme"]];
const NAO_CONF = ["nok", "p", "b"];
const STATUS = { concluido: ["Concluído", "✓"], incompleto: ["Incompleto", "!"], sem: ["Sem registro", "–"], futuro: ["Data futura", "·"] };
const PSIT = { aberta: ["Em aberto", "meio"], atrasada: ["Atrasada", "ruim"], resolvida: ["Resolvida", "ok"] };
const PERFIL = { gerente: "Gerente de loja", geral: "Gerente geral ADM", diretoria: "Diretoria ADM", presidencia: "Presidência", rh: "RH" };
const pad = n => String(n).padStart(2, "0");
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const toUTC = k => { const [y, m, d] = k.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fromUTC = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDias = (k, n) => { const d = toUTC(k); d.setUTCDate(d.getUTCDate() + n); return fromUTC(d); };
const diaSemana = k => toUTC(k).getUTCDay();
const segunda = k => addDias(k, 1 - (diaSemana(k) || 7));
const diasDaSemana = k => { const s = segunda(k); return [0, 1, 2, 3, 4, 5, 6].map(i => addDias(s, i)); };
function chaveSemana(k) { const t = toUTC(k); const wd = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - wd); const y = t.getUTCFullYear(); return `${y}-W${pad(Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7))}`; }
const diasDoMes = m => { const [y, mm] = m.split("-").map(Number); const n = new Date(Date.UTC(y, mm, 0)).getUTCDate(); return Array.from({ length: n }, (_, i) => `${m}-${pad(i + 1)}`); };
const addMes = (m, n) => { const [y, mm] = m.split("-").map(Number); const d = new Date(Date.UTC(y, mm - 1 + n, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };
const dataBR = k => k ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : "";
const dataCurta = k => k ? `${k.slice(8, 10)}/${k.slice(5, 7)}` : "";
const dataLonga = k => `${DIAS[diaSemana(k)]}, ${Number(k.slice(8, 10))} de ${MESES[Number(k.slice(5, 7)) - 1]}`;
const mesLongo = m => `${cap(MESES[Number(m.slice(5, 7)) - 1])} de ${m.slice(0, 4)}`;
const fmtSP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
const fmtHoraSP = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const hojeLocal = () => fmtSP.format(new Date());
const diaDe = iso => iso ? fmtSP.format(new Date(iso)) : "";
const horaDe = iso => iso ? fmtHoraSP.format(new Date(iso)) : "";
const quando = iso => iso ? `${dataCurta(diaDe(iso))} às ${horaDe(iso)}` : "";

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v === false || v == null) continue;
    if (k === "text") e.textContent = v;
    else if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "value") e.value = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  kids.flat(9).forEach(c => c != null && c !== false && e.append(c));
  return e;
}
const svg = d => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "2.4"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true"); s.innerHTML = d; return s; };
const IC = {
  ok: '<polyline points="5 12.5 10 17 19 7"/>', fora: '<path d="M12 8v5"/><path d="M12 16.5v.5"/><path d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  conferir: '<circle cx="12" cy="12" r="8"/>', sino: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', cadeado: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'
};

/* ---------- estado e API ---------- */
const S = { me: null, cfg: null, hoje: hojeLocal(), naoLidas: 0, instalar: null };
async function api(caminho, { method = "GET", body } = {}) {
  let r;
  try { r = await fetch("/api" + caminho, { method, credentials: "same-origin", headers: body !== undefined ? { "Content-Type": "application/json", "X-Rotina": "1" } : { "X-Rotina": "1" }, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch (e) { throw Object.assign(new Error("Sem conexão. Verifique a internet e tente de novo."), { status: 0 }); }
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && j.codigo === "sessao") { S.me = null; if (!location.hash.startsWith("#/login")) location.hash = "#/login"; }
  if (!r.ok) throw Object.assign(new Error(j.erro || "Não foi possível concluir agora."), { status: r.status, codigo: j.codigo });
  return j;
}
let toastTimer;
function toast(msg, tipo = "ok") {
  document.querySelectorAll(".toast").forEach(t => t.remove());
  const t = h("div", { class: "toast" + (tipo === "erro" ? " erro" : ""), role: tipo === "erro" ? "alert" : "status" }, tipo === "ok" ? svg(IC.ok) : null, msg);
  document.body.append(t); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), tipo === "erro" ? 6000 : 2600);
}
const ehAdmin = () => S.me && ["geral", "diretoria", "presidencia"].includes(S.me.perfil);
const ehDiretoria = () => S.me && ["diretoria", "presidencia"].includes(S.me.perfil);
const qs = () => new URLSearchParams((location.hash.split("?")[1]) || "");
const irPara = (rota, params) => { const p = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null)).toString() : ""; location.hash = rota + (p ? "?" + p : ""); };
const carregando = () => h("p", { class: "carregando", text: "Carregando…" });
const vazio = (t, p, ...extra) => h("div", { class: "vazio" }, h("h2", { text: t }), p ? h("p", { text: p }) : null, ...extra);
const erroBox = e => h("div", { class: "aviso erro", role: "alert" }, h("span", { text: e.message }));
function modal(titulo, corpo, { aoFechar } = {}) {
  const d = h("dialog", { "aria-label": titulo }, h("div", { class: "modal-in" }, h("h2", { text: titulo }), corpo));
  d.addEventListener("close", () => { d.remove(); aoFechar && aoFechar(); });
  document.body.append(d); d.showModal(); return d;
}

/* ---------- casca: topo, menu e abas ---------- */
const COMUNS = [["agenda", "Agenda", "#/agenda"], ["ideias", "Chuva de Ideias", "#/ideias"], ["comunicados", "Comunicados", "#/comunicados"]];
const MENUS = {
  gerente: [["hoje", "Hoje", "#/hoje"], ["semana", "Semana", "#/semana"], ["mes", "Mês", "#/mes"], ["calendario", "Calendário", "#/calendario"], ["pendencias", "Pendências", "#/pendencias"], ["relatorios", "Relatórios", "#/relatorios"], ...COMUNS, ["guia", "Guia", "#/guia"]],
  geral: [["painel", "Painel geral", "#/painel"], ["lojas", "Lojas", "#/lojas"], ["pendencias", "Pendências", "#/pendencias"], ["relatorios", "Relatórios", "#/relatorios"], ["relatos", "Relatos", "#/relatos"], ...COMUNS, ["guia", "Guia", "#/guia"]],
  rh: [["rh", "Central de RH", "#/rh"], ...COMUNS, ["guia", "Guia", "#/guia"]]
};
MENUS.diretoria = [...MENUS.geral.slice(0, -1), ["rh", "RH", "#/rh"], ["comercial", "Comercial", "#/comercial"], ["usuarios", "Usuários", "#/usuarios"], ["guia", "Guia", "#/guia"]];
MENUS.presidencia = MENUS.diretoria;

function casca(abaAtiva, { largo = false, lojaAtual = null } = {}) {
  document.body.classList.toggle("largo", largo);
  const u = S.me;
  let seletor;
  if (u.perfil === "gerente") seletor = h("span", { class: "loja-tag", text: `Loja ${u.loja}` });
  else if (u.perfil === "rh") seletor = h("span", { class: "loja-tag", text: "RH" });
  else {
    seletor = h("select", { "aria-label": "Loja ou visão geral", onchange: e => location.hash = e.target.value ? `#/loja/${e.target.value}` : "#/painel" },
      h("option", { value: "", text: "Visão geral" }), ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` })));
    seletor.value = lojaAtual ? String(lojaAtual) : "";
  }
  const sino = h("a", { class: "ic-bt", href: "#/notificacoes", "aria-label": `Notificações${S.naoLidas ? `, ${S.naoLidas} não lidas` : ""}` }, svg(IC.sino), S.naoLidas ? h("span", { class: "badge", text: S.naoLidas > 99 ? "99+" : String(S.naoLidas) }) : null);
  const menuBt = h("button", { class: "ic-bt", "aria-label": "Conta", "aria-haspopup": "true", "aria-expanded": "false" }, svg(IC.pessoa));
  const menu = h("div", { class: "menu", hidden: true, role: "menu" },
    h("div", { class: "quem" }, h("b", { text: u.nome }), h("span", { text: `${PERFIL[u.perfil]}${u.loja ? ` · Loja ${u.loja}` : ""}` })),
    h("button", { role: "menuitem", text: "Adicionar à tela inicial", onclick: () => { fecharMenu(); instalarAtalho(); } }),
    h("button", { role: "menuitem", text: "Sair", onclick: async () => { await api("/logout", { method: "POST", body: {} }).catch(() => {}); S.me = null; location.hash = "#/login"; } }));
  const fecharMenu = () => { menu.hidden = true; menuBt.setAttribute("aria-expanded", "false"); };
  menuBt.addEventListener("click", e => { e.stopPropagation(); menu.hidden = !menu.hidden; menuBt.setAttribute("aria-expanded", String(!menu.hidden)); });
  S.fecharMenu = e => { if (!menu.contains(e.target)) fecharMenu(); };
  const abas = h("nav", { class: "abas", "aria-label": "Seções" }, ...MENUS[u.perfil].map(([k, t, href]) => h("a", { class: "aba", href, text: t, "aria-current": k === abaAtiva ? "page" : false })));
  const main = h("main", { id: "conteudo" });
  document.getElementById("raiz").replaceChildren(
    h("header", { class: "topo" }, h("div", { class: "faixa" }), h("div", { class: "topo-in" },
      h("div", { class: "linha1" }, h("a", { class: "marca", href: u.perfil === "gerente" ? "#/hoje" : "#/painel" }, h("span", { text: "Somos Central" }), h("h1", { text: "Rotina do Gerente" })),
        h("div", { class: "topo-acoes", style: "position:relative" }, seletor, sino, menuBt, menu)),
      abas)),
    bannerAtalho(), main);
  const atual = abas.querySelector("[aria-current]"); if (atual) atual.scrollIntoView({ inline: "center", block: "nearest" });
  return main;
}

/* ---------- atalho na tela inicial ---------- */
document.addEventListener("click", e => S.fecharMenu && S.fecharMenu(e));
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); S.instalar = e; atualizarAtalhos(); });
window.addEventListener("appinstalled", () => { S.instalar = null; atualizarAtalhos(); toast("Pronto! A Rotina do Gerente está na tela inicial."); });
const instalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const celular = () => /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent) || matchMedia("(max-width: 760px)").matches;
const CHAVE_ATALHO = "rg-atalho-dispensado";
function atalhoDispensado() { try { return Date.now() - Number(localStorage.getItem(CHAVE_ATALHO) || 0) < 7 * 864e5; } catch { return false; } }
/* faixa "Adicionar à tela inicial": aparece no celular (ou quando o navegador oferece instalar), some se já estiver instalado */
function bannerAtalho() {
  const el = h("div", { class: "atalho-banner", hidden: true, role: "region", "aria-label": "Adicionar à tela inicial" },
    h("div", { class: "atalho-ic", "aria-hidden": "true" }, h("img", { src: "/icones/icone-192.png", alt: "" })),
    h("div", { class: "atalho-txt" }, h("b", { text: "Tenha a Rotina na tela do celular" }), h("span", { text: "Abra com um toque, como um aplicativo." })),
    h("div", { class: "atalho-bts" },
      h("button", { class: "bt prim", text: "Adicionar", onclick: () => instalarAtalho() }),
      h("button", { class: "bt", text: "Agora não", onclick: () => { try { localStorage.setItem(CHAVE_ATALHO, String(Date.now())); } catch {} atualizarAtalhos(); } })));
  setTimeout(atualizarAtalhos, 0);
  return el;
}
function atualizarAtalhos() {
  const mostrar = !instalado() && (celular() || !!S.instalar);
  document.querySelectorAll(".atalho-banner").forEach(b => b.hidden = !mostrar || atalhoDispensado());
  document.querySelectorAll(".atalho-login").forEach(b => b.hidden = !mostrar);
}
async function instalarAtalho() {
  if (instalado()) return toast("O atalho já está na tela inicial.");
  if (S.instalar) { S.instalar.prompt(); await S.instalar.userChoice.catch(() => {}); S.instalar = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const d = modal("Atalho na tela inicial", h("div", { class: "form" },
    h("p", { text: "Assim a Rotina do Gerente abre com um toque, como um aplicativo." }),
    ios ? h("ol", { style: "padding-left:20px;display:flex;flex-direction:column;gap:6px" }, h("li", { text: "No Safari, toque em Compartilhar (quadrado com seta para cima)." }), h("li", { text: "Escolha “Adicionar à Tela de Início”." }), h("li", { text: "Confirme o nome Rotina do Gerente e toque em Adicionar." }))
      : h("ol", { style: "padding-left:20px;display:flex;flex-direction:column;gap:6px" }, h("li", { text: "No Chrome, toque no menu ⋮ no canto superior." }), h("li", { text: "Escolha “Adicionar à tela inicial” ou “Instalar app”." }), h("li", { text: "Confirme o nome Rotina do Gerente." })),
    h("button", { class: "bt prim", text: "Entendi", onclick: () => d.close() })));
}

/* ---------- login, convite e senha ---------- */
async function telaLogin() {
  document.body.classList.remove("largo");
  const escopo = h("select", { id: "l-escopo", required: true }, h("option", { value: "", text: "Selecione" }), ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` })), h("option", { value: "geral", text: "Visão geral" }));
  const email = h("input", { id: "l-email", type: "email", autocomplete: "username", required: true, inputmode: "email" });
  const senha = h("input", { id: "l-senha", type: "password", autocomplete: "current-password", required: true });
  const ver = h("button", { type: "button", text: "Mostrar", "aria-pressed": "false", onclick: () => { const v = senha.type === "password"; senha.type = v ? "text" : "password"; ver.textContent = v ? "Ocultar" : "Mostrar"; ver.setAttribute("aria-pressed", String(v)); } });
  const msg = h("div", { "aria-live": "assertive" });
  const bt = h("button", { class: "bt prim bloco", type: "submit", text: "Entrar" });
  const form = h("form", { class: "form", novalidate: true, onsubmit: async e => {
    e.preventDefault(); msg.replaceChildren();
    if (!escopo.value || !email.value || !senha.value) return msg.append(h("div", { class: "aviso erro", text: "Preencha a loja ou visão geral, o e-mail e a senha." }));
    bt.disabled = true; bt.textContent = "Entrando…";
    try { const r = await api("/login", { method: "POST", body: { escopo: escopo.value, email: email.value.trim(), senha: senha.value } }); S.me = r.usuario; await carregarBase(); location.hash = inicio(); }
    catch (err) { msg.append(h("div", { class: "aviso erro", role: "alert", text: err.message })); bt.disabled = false; bt.textContent = "Entrar"; }
  } },
    h("label", { class: "campo", for: "l-escopo" }, "Loja ou visão geral", escopo),
    h("label", { class: "campo", for: "l-email" }, "E-mail", email),
    h("label", { class: "campo", for: "l-senha" }, "Senha", h("div", { class: "senha" }, senha, ver)),
    msg, bt, h("a", { href: "#/esqueci", style: "text-align:center;font-size:.88rem;font-weight:600", text: "Esqueci minha senha" }),
    h("button", { type: "button", class: "bt bloco atalho-login", hidden: true, onclick: () => instalarAtalho() }, h("img", { src: "/icones/icone-192.png", alt: "", style: "width:22px;height:22px;border-radius:6px" }), " Adicionar à tela inicial do celular"));
  setTimeout(atualizarAtalhos, 0);
  const box = h("div", { class: "login-box" }, form);
  document.getElementById("raiz").replaceChildren(h("div", { class: "login-wrap" },
    h("div", { class: "login-topo" }, h("div", { class: "marca" }, h("span", { text: "Somos Central · Mercadão Central" }), h("h1", { text: "Rotina do Gerente" })), h("p", { text: "Checklist diário, pendências e acompanhamento das seis lojas." })),
    h("div", { class: "faixa", style: "margin:0" }), box));
  try {
    const p = await api("/publico");
    if (p.demo) box.append(h("details", { class: "demo" }, h("summary", { text: "Contas de demonstração" }),
      h("p", { style: "margin-top:6px", text: `Senha de todas: ${p.senha}. Cadastros reais serão feitos na implantação.` }),
      h("table", {}, h("tbody", {}, ...p.contas.map(c => h("tr", { class: "clicavel", onclick: () => { email.value = c.email; senha.value = p.senha; escopo.value = c.loja ? String(c.loja) : "geral"; } },
        h("td", { text: c.loja ? `Loja ${c.loja}` : PERFIL[c.perfil] }), h("td", { text: c.email })))))));
  } catch (e) {}
}

async function telaEsqueci() {
  const email = h("input", { type: "email", id: "e-email", required: true });
  const msg = h("div", { "aria-live": "polite" });
  document.getElementById("raiz").replaceChildren(h("div", { class: "login-wrap" },
    h("div", { class: "login-topo" }, h("div", { class: "marca" }, h("span", { text: "Somos Central" }), h("h1", { text: "Nova senha" }))), h("div", { class: "faixa", style: "margin:0" }),
    h("div", { class: "login-box" }, h("form", { class: "form", onsubmit: async e => {
      e.preventDefault(); msg.replaceChildren();
      try { const r = await api("/senha/esqueci", { method: "POST", body: { email: email.value } }); msg.append(h("div", { class: "aviso info", text: r.mensagem })); }
      catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); }
    } }, h("p", { text: "Informe o e-mail da sua conta. A diretoria recebe o pedido e envia um link para você definir uma nova senha." }),
      h("label", { class: "campo", for: "e-email" }, "E-mail", email), msg, h("button", { class: "bt prim bloco", text: "Pedir nova senha" }), h("a", { href: "#/login", style: "text-align:center;font-weight:600", text: "Voltar ao login" })))));
}

async function telaConvite(m) {
  const raiz = document.getElementById("raiz"), token = m[1];
  const corpo = h("div", { class: "login-box" }, carregando());
  raiz.replaceChildren(h("div", { class: "login-wrap" }, h("div", { class: "login-topo" }, h("div", { class: "marca" }, h("span", { text: "Somos Central" }), h("h1", { text: "Definir senha" }))), h("div", { class: "faixa", style: "margin:0" }), corpo));
  try {
    const c = await api("/convites/" + encodeURIComponent(token));
    const s1 = h("input", { type: "password", id: "c-s1", autocomplete: "new-password", minlength: 8 }), s2 = h("input", { type: "password", id: "c-s2", autocomplete: "new-password" });
    const msg = h("div", { "aria-live": "polite" });
    corpo.replaceChildren(h("form", { class: "form", onsubmit: async e => {
      e.preventDefault(); msg.replaceChildren();
      if (s1.value !== s2.value) return msg.append(h("div", { class: "aviso erro", text: "As senhas não conferem." }));
      try { await api("/convites/" + encodeURIComponent(token), { method: "POST", body: { senha: s1.value } }); corpo.replaceChildren(h("div", { class: "aviso info", text: "Senha definida. Agora é só entrar." }), h("a", { class: "bt prim bloco", href: "#/login", text: "Ir para o login" })); }
      catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); }
    } }, h("p", {}, "Olá, ", h("b", { text: c.nome }), `. ${c.tipo === "convite" ? "Defina a senha de acesso" : "Defina a nova senha"} da conta ${c.email}.`),
      h("label", { class: "campo", for: "c-s1" }, "Nova senha (mín. 8 caracteres, com letras e números)", s1), h("label", { class: "campo", for: "c-s2" }, "Repita a senha", s2), msg, h("button", { class: "bt prim bloco", text: "Salvar senha" })));
  } catch (e) { corpo.replaceChildren(erroBox(e), h("a", { class: "bt bloco", href: "#/login", text: "Ir para o login" })); }
}

/* ---------- rotas de uma loja (gerente ou gestão) ---------- */
function rotasLoja(loja) {
  const adm = ehAdmin(), b = `#/loja/${loja}`;
  return {
    dia: d => adm ? `${b}/dia/${d}` : (d === S.hoje ? "#/hoje" : `#/dia/${d}`),
    semana: d => adm ? `${b}/semana/${d}` : `#/semana/${d}`,
    mes: m => adm ? `${b}/mes/${m}` : `#/mes/${m}`,
    cal: (v, r) => adm ? `${b}/calendario/${v}/${r}` : `#/calendario/${v}/${r}`,
    pend: id => `#/pendencia/${id}`
  };
}
function navPeriodo({ titulo, sub, ant, prox, hoje, proxDesab }) {
  return h("div", { class: "periodo" },
    h("a", { href: ant, "aria-label": "Período anterior", text: "‹" }),
    h("div", { class: "rotulo" }, h("b", { text: titulo }), sub ? h("small", { text: sub }) : null),
    proxDesab ? h("button", { disabled: true, "aria-label": "Próximo período", text: "›" }) : h("a", { href: prox, "aria-label": "Próximo período", text: "›" }),
    hoje ? h("a", { class: "hoje", href: hoje, text: "Hoje" }) : null);
}

async function faixaSemana(loja, dia, R) {
  const dias = diasDaSemana(dia), wrap = h("div", { class: "semana-faixa", role: "group", "aria-label": "Dias da semana" });
  try {
    const r = await api(`/dias?loja=${loja}&inicio=${dias[0]}&fim=${dias[6]}`);
    r.dias.forEach(x => {
      const fut = x.status === "futuro";
      wrap.append(h("a", { class: "dia-bt" + (x.hoje ? " hoje" : "") + (fut ? " futuro" : ""), href: R.dia(x.dia), "aria-current": x.dia === dia ? "date" : false,
        "aria-label": `${cap(dataLonga(x.dia))}${x.hoje ? ", hoje" : ""}: ${fut ? "data futura" : x.pct + "% · " + STATUS[x.status][0]}` },
        h("span", { class: "ds", text: x.hoje ? "Hoje" : DIAS3[diaSemana(x.dia)] }), h("span", { class: "dn", text: String(Number(x.dia.slice(8))) }),
        h("span", { class: "mini" }, h("i", { style: `width:${fut ? 0 : x.pct}%` })), h("span", { class: "dp", text: fut ? "–" : x.pct + "%" })));
    });
  } catch (e) { wrap.replaceWith(erroBox(e)); }
  return wrap;
}

/* ---------- checklist (dia, semana ou mês) ---------- */
async function montarChecklist(main, loja, freq, periodo, { cabecalho, depoisCab = [] } = {}) {
  const area = h("div", { style: "display:contents" }, carregando()); main.append(area);
  let dados;
  try { dados = await api(`/checklist?loja=${loja}&freq=${freq}&periodo=${periodo}`); }
  catch (e) { area.replaceChildren(erroBox(e)); return; }
  const ctx = { loja, freq, periodo, dados, els: {}, abertos: new Set() };
  const cab = h("div", { style: "display:contents" });
  const corpo = h("div", { style: "display:contents" });
  area.replaceChildren(cab, ...depoisCab, corpo);
  ctx.atualizar = () => {
    const regs = dados.registros, ordem = dados.blocos.flatMap(b => b.itens).filter(i => !i.antigo);
    dados.feitos = [...new Set(ordem.map(i => i.reg))].filter(k => regs[k] && regs[k].situacao !== "conferir").length;
    dados.fora = [...new Set(ordem.map(i => i.reg))].filter(k => regs[k] && NAO_CONF.includes(regs[k].situacao)).length;
    const prox = ordem.find(i => !regs[i.reg] || regs[i.reg].situacao === "conferir");
    cab.replaceChildren(cabecalho ? cabecalho(dados, prox, ctx) : resumoSimples(dados));
    corpo.querySelectorAll(".grupo").forEach(g => { const b = dados.blocos.find(x => x.id === g.dataset.bloco); const f = b.itens.filter(i => regs[i.reg] && regs[i.reg].situacao !== "conferir").length; const c = g.querySelector(".contador"); c.textContent = `${f}/${b.itens.length}`; c.classList.toggle("cheio", f === b.itens.length); });
  };
  if (!dados.editavel && dados.motivo) corpo.append(h("div", { class: "aviso" + (S.me.perfil !== "gerente" ? " info" : ""), role: "status" }, h("span", { text: dados.motivo }),
    freq === "dia" && periodo !== dados.hoje && S.me.perfil === "gerente" ? h("a", { href: "#/hoje", text: "Voltar para hoje" }) : null));
  dados.blocos.forEach(b => corpo.append(grupoEl(ctx, b)));
  ctx.atualizar();
  return ctx;
}
function resumoSimples(d) {
  const p = d.total ? Math.round(d.feitos / d.total * 100) : 0;
  return h("section", { class: "cab-dia", "aria-live": "polite" },
    h("div", { class: "l1" }, h("div", {}, h("div", { class: "loja", text: `Loja ${d.loja}` }), h("div", { class: "data", text: `${d.feitos} de ${d.total} itens registrados${d.fora ? ` · ${d.fora} não conforme(s)` : ""}` })), h("div", { class: "pct" }, h("b", { text: p + "%" }))),
    h("div", { class: "barra" }, h("i", { style: `width:${p}%` })));
}
function grupoEl(ctx, b) {
  const el = h("section", { class: "grupo", "data-bloco": b.id }, h("div", { class: "grupo-topo" }, h("h3", {}, b.titulo, b.sub ? h("small", { text: b.sub }) : null), h("span", { class: "contador", text: "" })));
  if (b.id === "abertura") el.append(h("div", { class: "legenda-st" }, h("span", { class: "nota-b", text: "Marque Conforme ou Não conforme e use a observação para detalhar. Não conforme vira pendência, com responsável e prazo." })));
  if (b.conduta) el.append(blocoConduta(ctx.periodo));
  if (b.id === "faturamento") el.append(h("p", { class: "conduta", style: "background:var(--warn-bg);color:var(--warn);font-weight:600" }, "Estes itens afetam o faturamento todos os dias e aparecem como alerta no painel da diretoria e do Hércules."));
  const lista = h("div", { class: "lista" });
  b.itens.forEach(it => { const e = itemEl(ctx, it); (ctx.els[it.reg] = ctx.els[it.reg] || []).push([it, e]); lista.append(e); });
  el.append(lista); return el;
}
function blocoConduta(dia) {
  const wd = diaSemana(dia), C = S.cfg.condutasDetalhe, fds = wd === 0 || wd === 6, c = fds ? null : C[wd - 1];
  const detalhe = x => h("div", { class: "cd-det" },
    h("p", {}, h("b", { text: "O que é: " }), x.oque), h("p", {}, h("b", { text: "Por que importa: " }), x.porque),
    h("div", {}, h("b", { text: "Como fazer:" }), h("ul", {}, ...x.como.map(t => h("li", { text: t })))),
    h("div", { class: "frases" }, h("div", { class: "fr sai" }, h("small", { text: "Frase que sai" }), h("s", { text: x.sai })), h("div", { class: "fr entra" }, h("small", { text: "Frase que entra" }), x.entra)),
    h("p", { class: "ronda" }, h("b", { text: "Na ronda, repare: " }), x.ronda));
  return h("div", { class: "conduta" },
    h("div", { class: "cd-hoje" }, h("span", { class: "cd-n", text: fds ? "S/D" : String(wd) }), h("div", {},
      h("small", { text: fds ? "Sábado e domingo" : `Conduta de ${DIAS[wd]}` }), h("b", { text: fds ? "Repita a conduta que a loja mais precisa" : c.nome }),
      fds ? h("p", { text: "A que você mais viu faltar na ronda da semana." }) : null)),
    c ? h("details", {}, h("summary", { text: "Como conduzir a conduta de hoje" }), detalhe(c)) : null,
    h("details", {}, h("summary", { text: "Roteiro do Minuto Central (5 minutos)" }), h("ol", { class: "roteiro" }, ...S.cfg.roteiroMinuto.map(([t, n, d]) => h("li", {}, h("span", { class: "tempo", text: t }), h("b", { text: n }), h("span", { text: d })))),
      h("p", { class: "nao-vale", text: S.cfg.minutoNaoVale })),
    h("details", {}, h("summary", { text: "As 5 condutas do anfitrião" }), ...C.map((x, i) => h("details", { class: "cd-item" }, h("summary", { text: `${i + 1} · ${["Segunda", "Terça", "Quarta", "Quinta", "Sexta"][i]} · ${x.nome}` }), detalhe(x)))));
}
function redesenharItem(ctx, reg) { ctx.els[reg] = (ctx.els[reg] || []).map(([it, e]) => { const n = itemEl(ctx, it); e.replaceWith(n); return [it, n]; }); }
function itemEl(ctx, it) {
  const d = ctx.dados, r = d.registros[it.reg] || { situacao: "conferir", obs: "" }, pode = d.editavel && !it.antigo;
  const pends = d.pendencias.filter(p => p.item_id === it.reg);
  const sits = h("div", { class: "situacoes", role: "group", "aria-label": `Status: ${it.titulo}` },
    ...BOTOES.map(([v, t]) => h("button", { class: "sit", "data-v": v, "aria-pressed": r.situacao === v ? "true" : "false", disabled: !pode, title: SIT[v],
      "aria-label": `${SIT[v]}${r.situacao === v ? " (toque de novo para desmarcar)" : ""}`,
      onclick: () => mudarSituacao(ctx, it, r.situacao === v ? "conferir" : v) }, svg(IC[v === "ok" ? "ok" : "fora"]), h("b", { text: t }))));
  if (["na", "p", "b"].includes(r.situacao)) sits.append(h("span", { class: "meta", style: "grid-column:1/-1", text: `Registrado como ${SIT[r.situacao]} (status antigo).` }));
  const aberto = ctx.abertos.has(it.reg) || !!r.obs;
  const el = h("div", { class: "item", id: `item-${it.id}`, "data-s": r.situacao },
    h("div", {}, h("div", { class: "nome", text: it.titulo }), it.dica ? h("div", { class: "dica", text: it.dica }) : null,
      it.compartilhado ? h("div", { class: "vinc", text: "Mesmo registro na Abertura e no Minuto Central" }) : null),
    sits);
  const acoes = h("div", { class: "acoes" });
  if (pode && !aberto) acoes.append(h("button", { class: "link-bt", text: "+ Observação", onclick: () => { ctx.abertos.add(it.reg); redesenharItem(ctx, it.reg); setTimeout(() => { const t = document.querySelector(`#item-${it.id} textarea`); t && t.focus(); }, 0); } }));
  if (pode && NAO_CONF.includes(r.situacao) && !pends.some(p => p.situacao === "aberta")) acoes.append(h("button", { class: "link-bt", text: "Registrar pendência", onclick: () => abrirFormPendencia(ctx, it) }));
  pends.forEach(p => acoes.append(h("a", { class: "pill " + PSIT[p.situacao_efetiva][1], href: `#/pendencia/${p.id}`, text: `Pendência #${p.id} · ${PSIT[p.situacao_efetiva][0]}` })));
  if (r.em) acoes.append(h("span", { class: "meta", text: `${SIT[r.situacao]} · ${r.por} · ${ctx.freq === "dia" && diaDe(r.em) === ctx.periodo ? "às " + horaDe(r.em) : quando(r.em)}` }));
  if (acoes.childNodes.length) el.append(acoes);
  if (aberto && pode) {
    const ta = h("textarea", { "aria-label": `Observação: ${it.titulo}`, placeholder: OBS_DICA[it.id] || OBS_DICA[it.reg] || (it.reg.startsWith("st_") ? "O que está faltando ou quebrado?" : "Observação ou comentário") });
    ta.value = r.obs || ""; let tm;
    const enviar = () => { clearTimeout(tm); const v = ta.value.trim(); if (v !== (d.registros[it.reg]?.obs || "")) salvarRegistro(ctx, it, { obs: v }, { silencioso: true }); };
    ta.addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(enviar, 1400); });
    ta.addEventListener("blur", enviar);
    el.append(h("div", { class: "obs" }, ta, h("small", { text: "Salva sozinho quando você para de digitar." })));
  } else if (r.obs) el.append(h("div", { class: "obs-lida" }, h("b", { text: "Observação: " }), r.obs));
  return el;
}
const OBS_DICA = { fa8: "Quantos caixas abertos e em que horário", fa6: "Equipamentos e temperaturas fora da faixa", fa5: "Balanças testadas e as que deram diferença", fa1: "Itens da oferta sem cartaz, splash ou faixa", ac4: "Temperaturas medidas nos balcões", ab9: "Hora da liberação", mc1: "Quem conduziu, conduta nº e exemplo usado", mc2: "Quem conduziu, conduta nº e exemplo usado", bom: "O que aconteceu e quem fez", pico: "O que viu na ronda" };
async function salvarRegistro(ctx, it, patch, { silencioso } = {}) {
  const d = ctx.dados, antes = d.registros[it.reg];
  d.registros[it.reg] = { ...(antes || { situacao: "conferir", obs: "" }), ...patch, por: S.me.nome, em: new Date().toISOString() };
  if (!silencioso) redesenharItem(ctx, it.reg);
  ctx.atualizar();
  try {
    const r = await api("/registros", { method: "PUT", body: { loja: ctx.loja, freq: ctx.freq, periodo: ctx.periodo, item_id: it.id, ...patch } });
    d.registros[r.item_id] = r.registro;
    if (!silencioso) redesenharItem(ctx, it.reg);
    toast(`Salvo às ${horaDe(r.registro.em)}`);
    return true;
  } catch (e) {
    if (antes) d.registros[it.reg] = antes; else delete d.registros[it.reg];
    redesenharItem(ctx, it.reg); ctx.atualizar(); toast(e.message, "erro"); return false;
  }
}
async function mudarSituacao(ctx, it, v) {
  const ok = await salvarRegistro(ctx, it, { situacao: v });
  if (ok && NAO_CONF.includes(v) && !ctx.dados.pendencias.some(p => p.item_id === it.reg && p.situacao === "aberta")) abrirFormPendencia(ctx, it);
}
function abrirFormPendencia(ctx, it) {
  const minimo = S.hoje;
  const desc = h("textarea", { id: "p-desc", required: true, placeholder: "O que aconteceu?" }), acao = h("textarea", { id: "p-acao", required: true, placeholder: "O que precisa ser feito?" });
  const resp = h("input", { id: "p-resp", required: true, placeholder: "Nome ou função" }), prazo = h("input", { id: "p-prazo", type: "date", required: true, min: minimo, value: addDias(minimo, 1) });
  const sug = S.cfg.sugestaoItem[it.reg] || ["Loja geral", "Outros"];
  const setor = h("select", { id: "p-setor" }, ...S.cfg.setores.map(x => h("option", { value: x, text: x }))); setor.value = sug[0];
  const fator = h("select", { id: "p-fator" }, ...S.cfg.fatores.map(x => h("option", { value: x, text: x }))); fator.value = sug[1];
  const msg = h("div", { "aria-live": "assertive" });
  const regAtual = ctx.dados.registros[it.reg]; if (regAtual && regAtual.obs) desc.value = regAtual.obs;
  const d = modal("Registrar pendência", h("form", { class: "form", onsubmit: async e => {
    e.preventDefault(); msg.replaceChildren();
    try {
      const r = await api("/pendencias", { method: "POST", body: { loja: ctx.loja, freq: ctx.freq, periodo: ctx.periodo, item_id: it.id, descricao: desc.value, acao: acao.value, responsavel: resp.value, prazo: prazo.value, setor: setor.value, fator: fator.value } });
      ctx.dados.pendencias.push({ id: r.id, item_id: it.reg, situacao: "aberta", situacao_efetiva: "aberta" });
      d.close(); redesenharItem(ctx, it.reg); toast(`Pendência #${r.id} registrada`);
    } catch (err) { msg.append(h("div", { class: "aviso erro", text: err.message })); }
  } },
    h("div", { class: "fixo" }, h("b", { text: "Loja" }), h("span", { text: `Loja ${ctx.loja}` }), h("b", { text: "Data" }), h("span", { text: dataBR(S.hoje) }), h("b", { text: "Item" }), h("span", { text: it.titulo })),
    h("div", { class: "linha" }, h("label", { class: "campo", for: "p-setor" }, "Setor", setor), h("label", { class: "campo", for: "p-fator" }, "Fator (causa)", fator)),
    h("label", { class: "campo", for: "p-desc" }, "Descrição do problema", desc),
    h("label", { class: "campo", for: "p-acao" }, "Ação necessária", acao),
    h("div", { class: "linha" }, h("label", { class: "campo", for: "p-resp" }, "Responsável", resp), h("label", { class: "campo", for: "p-prazo" }, "Prazo", prazo)),
    msg, h("div", { class: "bts" }, h("button", { class: "bt prim", text: "Registrar pendência" }), h("button", { class: "bt", type: "button", text: "Agora não", onclick: () => d.close() }))));
  setTimeout(() => desc.focus(), 50);
}

/* ---------- Hoje / dia ---------- */
async function telaDia(main, loja, dia) {
  const R = rotasLoja(loja), hj = S.hoje;
  main.append(navPeriodo({ titulo: dia === hj ? "Hoje" : cap(dataLonga(dia)), sub: dia === hj ? cap(dataLonga(dia)) : dia < hj ? "Dia anterior · consulta" : "Data futura", ant: R.dia(addDias(dia, -1)), prox: R.dia(addDias(dia, 1)), hoje: dia !== hj ? R.dia(hj) : null }));
  const faixa = await faixaSemana(loja, dia, R);
  await montarChecklist(main, loja, "dia", dia, { cabecalho: (d, prox) => {
    const p = d.total ? Math.round(d.feitos / d.total * 100) : 0;
    return h("section", { class: "cab-dia", "aria-live": "polite" },
      h("div", { class: "l1" }, h("div", {}, h("div", { class: "loja", text: `Loja ${loja}` }), h("h2", { text: cap(DIAS[diaSemana(dia)]) }), h("div", { class: "data", text: `${Number(dia.slice(8))} de ${MESES[Number(dia.slice(5, 7)) - 1]} de ${dia.slice(0, 4)}` })),
        h("div", { class: "pct" }, h("b", { text: p + "%" }), h("span", { text: `${d.feitos} de ${d.total} itens` }))),
      h("div", { class: "barra", role: "progressbar", "aria-valuenow": p, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": "Progresso da rotina" }, h("i", { style: `width:${p}%` })),
      d.fora ? h("div", { class: "estado alerta", text: `${d.fora} item(ns) não conforme(s)` }) : null,
      dia > hj ? null : prox ? h("div", { class: "proximo" }, h("span", {}, "Próximo: ", h("b", { text: prox.titulo })), d.editavel ? h("button", { class: "bt", text: "Ir", onclick: () => { const e = document.getElementById(`item-${prox.id}`); if (e) { e.scrollIntoView({ behavior: "smooth", block: "center" }); e.classList.add("destaque"); setTimeout(() => e.classList.remove("destaque"), 2000); } } }) : null)
        : h("div", { class: "proximo fim" }, h("b", { text: "Rotina do dia completa." })));
  }, depoisCab: [faixa] });
  if (dia === hj && S.me.perfil === "gerente" && !instalado() && !sessionStorageGet("atalho-ok")) {
    const a = h("div", { class: "aviso info" }, h("span", { text: "Abra a rotina com um toque: adicione o atalho à tela inicial." }), h("div", { class: "bts" }, h("button", { text: "Adicionar", onclick: () => instalarAtalho() }), h("button", { text: "Agora não", onclick: () => { sessionStorageSet("atalho-ok", "1"); a.remove(); } })));
    main.append(a);
  }
}
function sessionStorageGet(k) { try { return localStorage.getItem("rg-" + k); } catch (e) { return null; } }
function sessionStorageSet(k, v) { try { localStorage.setItem("rg-" + k, v); } catch (e) {} }

/* ---------- Semana ---------- */
async function telaSemana(main, loja, ref) {
  const R = rotasLoja(loja), dias = diasDaSemana(ref), atual = chaveSemana(ref) === chaveSemana(S.hoje);
  main.append(navPeriodo({ titulo: `Semana de ${dataCurta(dias[0])} a ${dataCurta(dias[6])}`, sub: atual ? "Esta semana" : dias[0].slice(0, 4), ant: R.semana(addDias(ref, -7)), prox: R.semana(addDias(ref, 7)), hoje: atual ? null : R.semana(S.hoje) }));
  const lista = h("div", { class: "caixa" }, h("h3", { text: "Rotina diária da semana" }), carregando());
  main.append(lista);
  try {
    const r = await api(`/dias?loja=${loja}&inicio=${dias[0]}&fim=${dias[6]}`);
    const tb = h("div", { class: "lista-comp" }, ...r.dias.map(x => h("div", {},
      h("span", {}, h("b", { text: cap(DIAS[diaSemana(x.dia)]) }), ` ${dataCurta(x.dia)}${x.hoje ? " · hoje" : ""}`),
      h("span", { class: "bts", style: "align-items:center" }, statusPill(x), x.status !== "futuro" ? h("span", { class: "meta", text: `${x.pct}%` }) : null,
        h("a", { class: "bt", href: R.dia(x.dia), text: x.status === "futuro" ? "Ver" : "Abrir" })))));
    lista.lastChild.replaceWith(tb);
  } catch (e) { lista.lastChild.replaceWith(erroBox(e)); }
  main.append(h("h2", { class: "sec-titulo", text: "Compromissos da semana" }));
  await montarChecklist(main, loja, "semana", chaveSemana(ref));
}
function statusPill(x) { const [t, i] = STATUS[x.status]; return h("span", { class: "pill " + { concluido: "ok", incompleto: "meio", sem: "zero", futuro: "neutro" }[x.status] }, h("span", { "aria-hidden": "true", text: i }), t); }

/* ---------- Mês ---------- */
async function telaMes(main, loja, mes) {
  const R = rotasLoja(loja), atual = mes === S.hoje.slice(0, 7);
  main.append(navPeriodo({ titulo: mesLongo(mes), sub: atual ? "Este mês" : "", ant: R.mes(addMes(mes, -1)), prox: R.mes(addMes(mes, 1)), hoje: atual ? null : R.mes(S.hoje.slice(0, 7)) }));
  main.append(h("h2", { class: "sec-titulo", text: "Compromissos do mês" }));
  await montarChecklist(main, loja, "mes", mes);
  main.append(h("h2", { class: "sec-titulo", text: "Demandas do mês" }));
  const area = h("div", { style: "display:contents" }, carregando()); main.append(area);
  let filtro = "";
  const desenhar = async () => {
    try {
      const r = await api(`/pendencias?loja=${loja}&mes=${mes}${filtro ? "&situacao=" + filtro : ""}`);
      area.replaceChildren(chipsSituacao(r.contagem, filtro, v => { filtro = v; desenhar(); }), listaPendencias(r.pendencias, "Nenhuma demanda neste mês com este filtro."));
    } catch (e) { area.replaceChildren(erroBox(e)); }
  };
  desenhar();
}

/* ---------- Calendário ---------- */
async function telaCalendario(main, loja, visao, ref) {
  const R = rotasLoja(loja), hj = S.hoje;
  const seg = h("div", { class: "seg", role: "group", "aria-label": "Visão do calendário" }, ...[["ano", "Ano"], ["mes", "Mês"], ["semana", "Semana"]].map(([v, t]) => h("button", { "aria-pressed": v === visao ? "true" : "false", text: t, onclick: () => location.hash = R.cal(v, ref) })));
  let inicio, fim, titulo, ant, prox;
  if (visao === "ano") { const y = ref.slice(0, 4); inicio = `${y}-01-01`; fim = `${y}-12-31`; titulo = y; ant = R.cal("ano", `${Number(y) - 1}-01-01`); prox = R.cal("ano", `${Number(y) + 1}-01-01`); }
  else if (visao === "semana") { const ds = diasDaSemana(ref); inicio = ds[0]; fim = ds[6]; titulo = `Semana de ${dataCurta(inicio)} a ${dataCurta(fim)}`; ant = R.cal("semana", addDias(ref, -7)); prox = R.cal("semana", addDias(ref, 7)); }
  else { const m = ref.slice(0, 7); inicio = segunda(`${m}-01`); fim = addDias(segunda(diasDoMes(m).at(-1)), 6); titulo = mesLongo(m); ant = R.cal("mes", `${addMes(m, -1)}-01`); prox = R.cal("mes", `${addMes(m, 1)}-01`); }
  main.append(h("div", { class: "rodape" }, seg, h("a", { class: "bt", href: R.cal(visao, hj), text: "Hoje" })));
  main.append(navPeriodo({ titulo, ant, prox }));
  main.append(h("div", { class: "legenda", "aria-label": "Legenda" }, ...Object.entries(STATUS).map(([k, [t, i]]) => h("span", {}, h("span", { class: `st-ic st-${k}`, "aria-hidden": "true", text: i }), t))));
  const area = h("div", {}, carregando()); main.append(area);
  try {
    const r = await api(`/dias?loja=${loja}&inicio=${inicio}&fim=${fim}`), por = Object.fromEntries(r.dias.map(x => [x.dia, x]));
    if (visao === "ano") {
      const y = ref.slice(0, 4);
      area.replaceChildren(h("div", { class: "ano" }, ...Array.from({ length: 12 }, (_, i) => {
        const m = `${y}-${pad(i + 1)}`, ds = diasDoMes(m), corr = ds.filter(d => por[d] && por[d].status !== "futuro");
        const conc = corr.filter(d => por[d].status === "concluido").length;
        return h("a", { class: "mes-mini", href: R.cal("mes", `${m}-01`), "aria-label": `${mesLongo(m)}: ${conc} de ${corr.length} dias concluídos` },
          h("b", { text: MESES[i] }), h("div", { class: "g" }, ...Array.from({ length: (diaSemana(ds[0]) || 7) - 1 }, () => h("span")), ...ds.map(d => h("i", { class: `st-${por[d].status}`, title: `${dataCurta(d)}: ${STATUS[por[d].status][0]}`, style: por[d].status === "concluido" ? "background:var(--brand)" : "" }))),
          h("small", { text: corr.length ? `${conc} de ${corr.length} dias concluídos` : "Data futura" }));
      })));
    } else if (visao === "semana") {
      area.replaceChildren(h("div", { class: "caixa" }, h("div", { class: "lista-comp" }, ...r.dias.map(x => h("div", {},
        h("a", { href: R.dia(x.dia), style: "font-weight:600" }, `${cap(dataLonga(x.dia))}${x.hoje ? " · hoje" : ""}`),
        h("span", { class: "bts", style: "align-items:center" }, x.status !== "futuro" ? h("span", { class: "meta", text: `${x.feitos}/${x.total} · ${x.pct}%` }) : null, statusPill(x)))))));
    } else {
      const m = ref.slice(0, 7);
      area.replaceChildren(h("div", { class: "cal" }, ...DIAS3.slice(1).concat(DIAS3[0]).map(d => h("div", { class: "cab", text: d })),
        ...r.dias.map(x => { const [t, i] = STATUS[x.status]; return h("a", { class: (x.hoje ? "hoje " : "") + (x.dia.slice(0, 7) !== m ? "fora-mes" : ""), href: R.dia(x.dia), "aria-label": `${cap(dataLonga(x.dia))}: ${t}${x.status !== "futuro" ? `, ${x.pct}%` : ""}` },
          h("span", { class: "n", text: String(Number(x.dia.slice(8))) }), h("span", { class: "s" }, h("span", { class: `st-ic st-${x.status}`, text: i, "aria-hidden": "true" }), h("span", { class: "txt", text: x.status === "futuro" ? "" : x.status === "concluido" ? "Concluído" : x.status === "sem" ? "Sem registro" : `${x.pct}%` }))); })));
    }
  } catch (e) { area.replaceChildren(erroBox(e)); }
}

/* ---------- pendências ---------- */
function chipsSituacao(cont, atual, aoEscolher) {
  const tot = cont.aberta + cont.atrasada + cont.resolvida;
  return h("div", { class: "chips", role: "group", "aria-label": "Filtrar por situação" }, ...[["", "Todas", tot], ["aberta", "Em aberto", cont.aberta + cont.atrasada], ["atrasada", "Atrasadas", cont.atrasada], ["resolvida", "Resolvidas", cont.resolvida]]
    .map(([v, t, n]) => h("button", { class: "chip", "aria-pressed": v === atual ? "true" : "false", onclick: () => aoEscolher(v) }, t, h("span", { class: "n", text: `(${n})` }))));
}
function cartaoPendencia(p) {
  const [st, cls] = PSIT[p.situacao_efetiva];
  return h("a", { class: "pend " + p.situacao_efetiva, href: `#/pendencia/${p.id}` },
    h("div", { class: "tags" }, h("span", { class: "pill " + cls, text: st }), ehAdmin() ? h("span", { class: "pill lima", text: `Loja ${p.loja}` }) : null,
      p.nao_resolvida_no_dia ? h("span", { class: "pill zero", text: "Não resolvida no dia" }) : null,
      p.setor ? h("span", { class: "pill neutro", text: p.setor }) : null,
      p.aguardando_hercules ? h("span", { class: "pill meio", text: "Aguardando resposta do Hércules" }) : p.respostas_hercules ? h("span", { class: "pill ok", text: "Hércules respondeu" }) : null),
    h("div", { class: "t", text: p.descricao }),
    h("div", { class: "m" }, h("span", { text: `#${p.id} · ${p.item_titulo}${p.fator ? ` · ${p.fator}` : ""}` }), h("span", { text: `Origem ${dataBR(p.data_origem)}` }), h("span", { text: `Resp.: ${p.responsavel}` }),
      h("span", { style: p.situacao_efetiva === "atrasada" ? "color:var(--bad);font-weight:700" : "", text: `Prazo ${dataBR(p.prazo)}` }),
      p.resolvida_em ? h("span", { text: `Resolvida em ${dataBR(p.resolvida_dia)}` }) : null));
}
const listaPendencias = (lista, vazioTxt) => lista.length ? h("div", { class: "lista-pend" }, ...lista.map(cartaoPendencia)) : h("p", { class: "estado", text: vazioTxt });

async function telaPendencias(main) {
  const q = qs(), adm = ehAdmin();
  main.append(h("h2", { class: "pg-titulo" }, "Pendências", h("small", { text: adm ? "Todas as lojas. Filtre por loja, período, situação e responsável." : `Loja ${S.me.loja}. Acompanhe e registre a solução de cada demanda.` })));
  const params = { situacao: q.get("situacao") || "", loja: q.get("loja") || "", inicio: q.get("inicio") || "", fim: q.get("fim") || "", responsavel: q.get("responsavel") || "", mensal: q.get("mensal") || "", setor: q.get("setor") || "", fator: q.get("fator") || "", semResposta: q.get("semResposta") || "" };
  if (adm) {
    const loja = h("select", { id: "f-loja" }, h("option", { value: "", text: "Todas" }), ...[1, 2, 3, 4, 5, 6].map(n => h("option", { value: String(n), text: `Loja ${n}` }))); loja.value = params.loja;
    const ini = h("input", { type: "date", id: "f-ini", value: params.inicio }), fim = h("input", { type: "date", id: "f-fim", value: params.fim });
    const resp = h("input", { id: "f-resp", value: params.responsavel, placeholder: "Nome ou função" });
    const mensal = h("input", { type: "checkbox", id: "f-mensal", checked: params.mensal === "1", style: "min-height:auto;width:20px;height:20px" });
    const setor = h("select", { id: "f-setor" }, h("option", { value: "", text: "Todos" }), ...S.cfg.setores.map(x => h("option", { value: x, text: x }))); setor.value = params.setor;
    const fator = h("select", { id: "f-fator" }, h("option", { value: "", text: "Todos" }), ...S.cfg.fatores.map(x => h("option", { value: x, text: x }))); fator.value = params.fator;
    const semResp = h("input", { type: "checkbox", id: "f-semresp", checked: params.semResposta === "1", style: "min-height:auto;width:20px;height:20px" });
    main.append(h("form", { class: "filtros", onsubmit: e => { e.preventDefault(); irPara("#/pendencias", { ...params, loja: loja.value, inicio: ini.value, fim: fim.value, responsavel: resp.value.trim(), mensal: mensal.checked ? "1" : "", setor: setor.value, fator: fator.value, semResposta: semResp.checked ? "1" : "" }); } },
      h("label", { for: "f-loja" }, "Loja", loja), h("label", { for: "f-ini" }, "Origem de", ini), h("label", { for: "f-fim" }, "até", fim), h("label", { for: "f-resp" }, "Responsável", resp),
      h("label", { for: "f-setor" }, "Setor", setor), h("label", { for: "f-fator" }, "Fator", fator),
      h("label", { for: "f-mensal", style: "flex-direction:row;align-items:center;gap:8px;min-height:44px" }, mensal, "Seguiram para o mês"),
      h("label", { for: "f-semresp", style: "flex-direction:row;align-items:center;gap:8px;min-height:44px" }, semResp, "Sem resposta do Hércules"),
      h("div", { class: "bts" }, h("button", { class: "bt prim", text: "Aplicar" }), h("a", { class: "bt", href: "#/pendencias", text: "Limpar" }))));
  }
  const area = h("div", { style: "display:contents" }, carregando()); main.append(area);
  try {
    const p = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    const r = await api("/pendencias" + (p ? "?" + p : ""));
    const venc = r.pendencias.filter(x => x.situacao_efetiva === "atrasada");
    area.replaceChildren(
      chipsSituacao(r.contagem, params.situacao, v => irPara("#/pendencias", { ...params, situacao: v })),
      r.semResposta && adm && params.semResposta !== "1" ? h("div", { class: "aviso", role: "status" }, h("span", { text: `${r.semResposta} demanda(s) aguardando resposta do Hércules.` }), h("button", { text: S.me.perfil === "geral" ? "Responder agora" : "Ver quais", onclick: () => irPara("#/pendencias", { ...params, semResposta: "1", situacao: "" }) })) : null,
      venc.length && params.situacao !== "atrasada" ? h("div", { class: "aviso erro", role: "status" }, h("span", { text: `${venc.length} pendência(s) com prazo vencido.` }), h("button", { text: "Ver atrasadas", onclick: () => irPara("#/pendencias", { ...params, situacao: "atrasada" }) })) : null,
      listaPendencias(r.pendencias, "Nenhuma pendência com estes filtros."));
  } catch (e) { area.replaceChildren(erroBox(e)); }
}

async function telaPendencia(main, m) {
  let r; try { r = await api(`/pendencias/${m[1]}`); } catch (e) { main.append(e.status === 403 ? acessoRestrito(e.message) : erroBox(e)); return; }
  const p = r.pendencia, [st, cls] = PSIT[p.situacao_efetiva], R = rotasLoja(p.loja);
  const origem = p.freq === "dia" ? R.dia(p.data_origem) : p.freq === "semana" ? R.semana(p.data_origem) : R.mes(p.periodo);
  main.append(h("a", { href: "#/pendencias", class: "link-bt", text: "‹ Pendências" }));
  main.append(h("section", { class: "caixa" },
    h("div", { class: "tags", style: "display:flex;gap:6px;flex-wrap:wrap" }, h("span", { class: "pill " + cls, text: st }), h("span", { class: "pill lima", text: `Loja ${p.loja}` }), p.nao_resolvida_no_dia ? h("span", { class: "pill zero", text: "Não resolvida no dia" }) : null, p.nao_resolvida_no_dia ? h("span", { class: "pill zero", text: "Acompanhamento do mês" }) : null),
    h("h2", { class: "pg-titulo", style: "font-size:1.35rem" }, `Pendência #${p.id}`, h("small", { text: p.descricao })),
    h("dl", { class: "dl" },
      h("dt", { text: "Loja" }), h("dd", { text: `Loja ${p.loja}` }),
      h("dt", { text: "Data de origem" }), h("dd", {}, `${cap(dataLonga(p.data_origem))} · `, h("a", { href: origem, text: "ver checklist de origem" })),
      h("dt", { text: "Item do checklist" }), h("dd", { text: `${p.bloco_titulo} · ${p.item_titulo}` }),
      h("dt", { text: "Setor e fator" }), h("dd", { text: `${p.setor} · ${p.fator}` }),
      h("dt", { text: "Problema" }), h("dd", { text: p.descricao }),
      h("dt", { text: "Ação necessária" }), h("dd", { text: p.acao }),
      h("dt", { text: "Responsável" }), h("dd", { text: p.responsavel }),
      h("dt", { text: "Prazo" }), h("dd", { style: p.situacao_efetiva === "atrasada" ? "color:var(--bad);font-weight:700" : "", text: dataBR(p.prazo) + (p.situacao_efetiva === "atrasada" ? " · vencido" : "") }),
      h("dt", { text: "Registrada por" }), h("dd", { text: `${p.criado_por_nome} em ${quando(p.criado_em)}` }),
      p.resolvida_em ? [h("dt", { text: "Resolução" }), h("dd", {}, h("b", { text: `${dataBR(p.resolvida_dia)} às ${p.resolvida_hora}` }), ` por ${p.resolvida_por_nome}. `, p.solucao)] : null)));
  const respostas = r.historico.filter(x => x.tipo === "resposta_hercules");
  main.append(h("section", { class: "caixa resp-herc" }, h("h3", { text: "Resposta do Hércules" }),
    respostas.length ? h("div", { class: "lista-pend" }, ...respostas.map(x => h("div", { class: "nota" }, x.texto, h("small", { text: `${x.por_nome} · ${dataBR(diaDe(x.em))} às ${horaDe(x.em)}` }))))
      : h("p", { class: "estado alerta", text: p.situacao === "aberta" ? "Ainda sem resposta do Hércules." : "A pendência foi resolvida sem resposta registrada do Hércules." })));
  if (r.podeResponder) {
    const txtR = h("textarea", { id: "h-txt", placeholder: "Direcionamento: o que fazer, quem faz e até quando", style: "min-height:90px" });
    const prazoR = h("input", { type: "date", id: "h-prazo", min: S.hoje, value: "" }), msgR = h("div", { "aria-live": "assertive" });
    main.append(h("form", { class: "caixa form", onsubmit: async e => { e.preventDefault(); msgR.replaceChildren(); try { await api(`/pendencias/${p.id}/resposta`, { method: "POST", body: { texto: txtR.value, prazo: prazoR.value || undefined } }); toast("Resposta registrada"); rotear(); } catch (err) { msgR.append(h("div", { class: "aviso erro", text: err.message })); } } },
      h("h3", { text: respostas.length ? "Nova resposta" : "Responder a demanda" }),
      h("p", { class: "estado", text: "A resposta fica registrada com data e hora, aparece para o gerente da loja e para a diretoria e entra nos relatórios." }),
      h("label", { class: "campo", for: "h-txt" }, "Resposta", txtR),
      p.situacao === "aberta" ? h("label", { class: "campo", for: "h-prazo" }, "Prazo combinado (opcional)", prazoR) : null,
      msgR, h("button", { class: "bt prim", text: "Registrar resposta" })));
  }
  if (r.podeEditar && p.situacao === "aberta") {
    const sol = h("textarea", { id: "r-sol", placeholder: "O que foi feito para resolver?" });
    const msg1 = h("div", { "aria-live": "assertive" });
    main.append(h("form", { class: "caixa form", onsubmit: async e => { e.preventDefault(); msg1.replaceChildren(); try { await api(`/pendencias/${p.id}/resolver`, { method: "POST", body: { solucao: sol.value } }); toast("Solução registrada"); rotear(); } catch (err) { msg1.append(h("div", { class: "aviso erro", text: err.message })); } } },
      h("h3", { text: "Registrar solução" }), h("label", { class: "campo", for: "r-sol" }, "Solução", sol), msg1, h("button", { class: "bt prim", text: "Marcar como resolvida" })));
    const txt = h("textarea", { id: "u-txt", placeholder: "Andamento, contato com fornecedor etc." }), prazo = h("input", { type: "date", id: "u-prazo", min: S.hoje, value: p.prazo >= S.hoje ? p.prazo : "" }), resp = h("input", { id: "u-resp", value: p.responsavel });
    const msg2 = h("div", { "aria-live": "assertive" });
    main.append(h("details", { class: "caixa" }, h("summary", { style: "cursor:pointer;font-weight:700", text: "Registrar andamento, novo prazo ou responsável" }),
      h("form", { class: "form", style: "margin-top:10px", onsubmit: async e => { e.preventDefault(); msg2.replaceChildren(); try { await api(`/pendencias/${p.id}/atualizar`, { method: "POST", body: { texto: txt.value, prazo: prazo.value || undefined, responsavel: resp.value } }); toast("Atualização registrada"); rotear(); } catch (err) { msg2.append(h("div", { class: "aviso erro", text: err.message })); } } },
        h("label", { class: "campo", for: "u-txt" }, "Atualização", txt), h("div", { class: "linha" }, h("label", { class: "campo", for: "u-prazo" }, "Prazo", prazo), h("label", { class: "campo", for: "u-resp" }, "Responsável", resp)), msg2, h("button", { class: "bt", text: "Salvar atualização" }))));
  }
  main.append(h("h2", { class: "sec-titulo", text: "Histórico" }), h("div", { class: "caixa" }, h("div", { class: "tl" }, ...r.historico.map(x => h("div", { class: ["vencida", "nao_resolvida_no_dia"].includes(x.tipo) ? "alerta" : x.tipo === "resposta_hercules" ? "herc" : "" }, x.tipo === "resposta_hercules" ? h("b", { text: "Resposta do Hércules: " }) : null, x.texto, h("small", { text: `${x.por_nome} · ${dataBR(diaDe(x.em))} às ${horaDe(x.em)}` }))))));
}

/* ---------- notificações ---------- */
function acessoRestrito(msg) {
  return h("div", { class: "vazio" }, svg(IC.cadeado), h("h2", { text: "Acesso restrito" }), h("p", { text: msg || "Seu perfil não tem acesso a este conteúdo." }), h("a", { class: "bt prim", href: inicio(), text: "Voltar ao início" }));
}
