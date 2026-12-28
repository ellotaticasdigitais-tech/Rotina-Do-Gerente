// Datas sempre no horário de São Paulo. Chaves: dia "2026-11-27", semana ISO "2026-W48", mês "2026-11".
const TZ = "America/Sao_Paulo";
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

const pad = n => String(n).padStart(2, "0");
const reDia = /^\d{4}-\d{2}-\d{2}$/, reSem = /^\d{4}-W\d{2}$/, reMes = /^\d{4}-\d{2}$/;

// ROTINA_HOJE permite fixar a data em testes (ex.: ROTINA_HOJE=2026-11-28).
function hoje() { return process.env.ROTINA_HOJE || fmt.format(new Date()); }
function agora() { return new Date().toISOString(); }
function horaSP(iso) { return fmtHora.format(new Date(iso)); }
function diaSP(iso) { return fmt.format(new Date(iso)); }

const toUTC = k => { const [y, m, d] = k.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fromUTC = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
function addDias(k, n) { const d = toUTC(k); d.setUTCDate(d.getUTCDate() + n); return fromUTC(d); }
function diaSemana(k) { return toUTC(k).getUTCDay(); } // 0 = domingo
function segunda(k) { const wd = diaSemana(k) || 7; return addDias(k, 1 - wd); }
function diasDaSemana(k) { const s = segunda(k); return [0, 1, 2, 3, 4, 5, 6].map(i => addDias(s, i)); }
function chaveSemana(k) {
  const t = toUTC(k); const wd = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - wd);
  const y = t.getUTCFullYear(); const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${pad(w)}`;
}
function segundaDaSemanaISO(sem) { // "2026-W48" -> data da segunda
  const [y, w] = sem.split("-W").map(Number);
  const jan4 = `${y}-01-04`; return addDias(segunda(jan4), (w - 1) * 7);
}
const chaveMes = k => k.slice(0, 7);
function diasDoMes(mes) {
  const [y, m] = mes.split("-").map(Number); const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${mes}-${pad(i + 1)}`);
}
function periodoDe(freq, dia) { return freq === "dia" ? dia : freq === "semana" ? chaveSemana(dia) : chaveMes(dia); }
function periodoValido(freq, p) { return freq === "dia" ? reDia.test(p) : freq === "semana" ? reSem.test(p) : freq === "mes" ? reMes.test(p) : false; }
// Data de referência de um período (para saber quais itens estavam valendo).
function inicioPeriodo(freq, p) { return freq === "dia" ? p : freq === "semana" ? segundaDaSemanaISO(p) : p + "-01"; }

module.exports = { TZ, pad, hoje, agora, horaSP, diaSP, addDias, diaSemana, segunda, diasDaSemana, chaveSemana, segundaDaSemanaISO, chaveMes, diasDoMes, periodoDe, periodoValido, inicioPeriodo, reDia, reSem, reMes };
