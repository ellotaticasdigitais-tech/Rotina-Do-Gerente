const { chromium, devices } = require('playwright');
const B = 'http://localhost:3000';
(async () => {
  const b = await chromium.launch();
  const erros = [];
  async function sessao(opts, escopo, email) {
    const ctx = await b.newContext(opts); const p = await ctx.newPage();
    p.on('pageerror', e => erros.push(email + ' pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/fonts|Failed to load resource/.test(m.text())) erros.push(email + ' console: ' + m.text()); });
    await p.goto(B + '/#/login'); await p.waitForSelector('#l-escopo');
    await p.selectOption('#l-escopo', escopo); await p.fill('#l-email', email); await p.fill('#l-senha', 'Central@2026');
    await p.click('button[type=submit]'); await p.waitForTimeout(1500);
    // pop-ups do primeiro acesso: comunicado oficial (obrigatório) e avisos da agenda
    for (let k = 0; k < 4; k++) {
      if (await p.isVisible('.dlg-comunicado')) { await p.click('.dlg-comunicado .bt.prim'); await p.waitForTimeout(700); continue; }
      if (await p.isVisible('dialog[open] >> text=Depois')) { await p.click('dialog[open] >> text=Depois'); await p.waitForTimeout(500); continue; }
      break;
    }
    return p;
  }
  const cel = devices['iPhone 13'];
  // Gerente Loja 2 no celular
  let p = await sessao({ ...cel }, '2', 'gerente.loja2@central.demo');
  console.log('URL gerente:', p.url());
  await p.screenshot({ path: '/tmp/g-hoje.png', fullPage: false });
  // marca concluído no 1º item, fora no 3º
  await p.click('#item-ab1 .sit[data-v=ok]'); await p.waitForTimeout(500);
  await p.click('#item-ab3 .sit[data-v=nok]'); await p.waitForSelector('dialog');
  await p.screenshot({ path: '/tmp/g-modal.png' });
  await p.fill('#p-desc', 'Balcão frio do açougue desligou.'); await p.fill('#p-acao', 'Chamar técnico'); await p.fill('#p-resp', 'Líder do açougue');
  await p.click('dialog .bt.prim'); await p.waitForTimeout(800);
  await p.click('#item-mc1 .sit[data-v=ok]'); await p.waitForTimeout(600);
  console.log('ab8 espelha mc1:', await p.getAttribute('#item-ab8', 'data-s'));
  await p.screenshot({ path: '/tmp/g-hoje2.png', fullPage: true });
  await p.goto(B + '/#/dia/2026-11-26'); await p.waitForTimeout(900);
  console.log('ontem botões desabilitados:', await p.locator('.sit:disabled').count(), '/', await p.locator('.sit').count());
  await p.screenshot({ path: '/tmp/g-ontem.png' });
  for (const r of ['semana', 'mes', 'calendario', 'pendencias', 'relatorios']) { await p.goto(B + '/#/' + r); await p.waitForTimeout(900); await p.screenshot({ path: `/tmp/g-${r}.png`, fullPage: true }); }
  await p.goto(B + '/#/relatorios?tipo=completo&escopo=rede'); await p.waitForTimeout(800); console.log('gerente rel completo:', (await p.textContent('main')).slice(0, 80));
  await p.goto(B + '/#/relatos'); await p.waitForTimeout(800); console.log('gerente relatos:', (await p.textContent('main')).slice(0, 80));
  await p.goto(B + '/#/pendencia/3'); await p.waitForTimeout(800); console.log('gerente pend outra loja:', (await p.textContent('main')).slice(0, 80));
  // Hércules no computador
  p = await sessao({ viewport: { width: 1360, height: 900 } }, 'geral', 'hercules@central.demo');
  console.log('URL hercules:', p.url());
  await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/h-painel.png', fullPage: true });
  await p.goto(B + '/#/loja/6/anotacoes'); await p.waitForTimeout(800);
  await p.fill('#an-txt', 'Conversar com o gerente sobre a escala do fim de semana.'); await p.click('form .bt.prim'); await p.waitForTimeout(800);
  await p.screenshot({ path: '/tmp/h-anot.png', fullPage: true });
  await p.goto(B + '/#/relatos'); await p.waitForTimeout(800); await p.click('details:has(#rl-t) summary');
  await p.fill('#rl-t', 'Conversa com fornecedor'); await p.fill('#rl-x', 'Relato de teste.'); await p.click('details .bt.prim'); await p.waitForTimeout(800);
  await p.screenshot({ path: '/tmp/h-relatos.png' });
  await p.goto(B + '/#/notificacoes'); await p.waitForTimeout(800); await p.screenshot({ path: '/tmp/h-notif.png' });
  await p.goto(B + '/#/relatorios'); await p.waitForTimeout(1200); await p.screenshot({ path: '/tmp/h-rel.png', fullPage: true });
  await p.goto(B + '/#/relatorios?tipo=completo&escopo=1&visao=semanal'); await p.waitForTimeout(1200); await p.screenshot({ path: '/tmp/h-rel1.png', fullPage: true });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('text=Exportar PDF')]); await dl.saveAs('/tmp/rel.pdf'); console.log('pdf ok');
  await p.goto(B + '/#/loja/3/calendario/ano/2026-11-27'); await p.waitForTimeout(1000); await p.screenshot({ path: '/tmp/h-cal.png', fullPage: true });
  await p.goto(B + '/#/usuarios'); await p.waitForTimeout(800); console.log('hercules usuarios:', (await p.textContent('main')).slice(0, 60));
  // Diretoria
  p = await sessao({ viewport: { width: 1360, height: 900 } }, 'geral', 'diretoria1@central.demo');
  await p.goto(B + '/#/usuarios'); await p.waitForTimeout(800); await p.screenshot({ path: '/tmp/d-usu.png', fullPage: true });
  await p.goto(B + '/#/painel?data=2026-10-15'); await p.waitForTimeout(1000); await p.screenshot({ path: '/tmp/d-painel-out.png' });
  await p.goto(B + '/#/relatorios?ano=2026&mes=10&escopo=4&tipo=completo'); await p.waitForTimeout(1000); await p.screenshot({ path: '/tmp/d-rel-out.png', fullPage: true });
  await p.goto(B + '/#/relatos'); await p.waitForTimeout(800); console.log('diretoria relatos:', (await p.textContent('main')).slice(0, 140));
  console.log('ERROS:', erros.length ? erros : 'nenhum');
  await b.close();
})();
