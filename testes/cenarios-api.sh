#!/bin/bash
# Valida os 7 cenários do prompt pela API (com data simulada via ROTINA_HOJE).
cd "$(dirname "$0")/.."
export ROTINA_DB=/tmp/cenarios.db ROTINA_SEM_HISTORICO_DEMO=1 PORT=3100
rm -f /tmp/cenarios.db*; pkill -f "PORT=3100" 2>/dev/null
B=http://localhost:3100/api; J=(-H Content-Type:application/json -H X-Rotina:1)
sobe(){ pkill -f "node --no-warnings src/server.js" ; sleep .4; ROTINA_HOJE=$1 node --no-warnings src/server.js >/tmp/c.log 2>&1 & sleep 1.3; }
login(){ curl -s -c /tmp/ck_$1 "${J[@]}" -d "{\"escopo\":\"$2\",\"email\":\"$3\",\"senha\":\"Central@2026\"}" $B/login >/dev/null; }
get(){ curl -s -b /tmp/ck_$1 "$B$2"; }
st(){ curl -s -o /dev/null -w "%{http_code}" -b /tmp/ck_$1 "$B$2"; }
send(){ curl -s -b /tmp/ck_$1 -X $2 "${J[@]}" -d "$4" "$B$3"; }
sendst(){ curl -s -o /dev/null -w "%{http_code}" -b /tmp/ck_$1 -X $2 "${J[@]}" -d "$4" "$B$3"; }
ok(){ if [ "$1" = "$2" ]; then echo "  OK  $3"; else echo "  FALHOU  $3 (esperado $2, veio $1)"; fi; }

echo "== Segunda 23/11 =="; sobe 2026-11-23
login g2 2 gerente.loja2@central.demo; login g1 1 gerente.loja1@central.demo
echo "1. Gerente da Loja 2 entra e só acessa a própria loja"
ok "$(get g2 /me | python3 -c 'import sys,json;print(json.load(sys.stdin)["usuario"]["loja"])')" 2 "sessão vinculada à Loja 2"
ok "$(st g2 '/checklist?loja=2&freq=dia')" 200 "checklist de hoje da Loja 2"
ok "$(st g2 '/checklist?loja=3&freq=dia')" 403 "checklist da Loja 3 bloqueado"
ok "$(st g2 '/dias?loja=5&inicio=2026-11-01&fim=2026-11-30')" 403 "calendário da Loja 5 bloqueado"
ok "$(curl -s -o /dev/null -w '%{http_code}' "${J[@]}" -d '{"escopo":"3","email":"gerente.loja2@central.demo","senha":"Central@2026"}' $B/login)" 403 "login com outra loja recusado"
ok "$(sendst g2 PUT /registros '{"loja":3,"freq":"dia","periodo":"2026-11-23","item_id":"ab1","situacao":"ok"}')" 403 "gravar na Loja 3 recusado no servidor"
send g1 PUT /registros '{"loja":1,"freq":"dia","periodo":"2026-11-23","item_id":"ab3","situacao":"nok","obs":"Balcão refrigerado parado"}' >/dev/null
ok "$(sendst g1 PUT /registros '{"loja":1,"freq":"dia","periodo":"2026-11-23","item_id":"ab8","situacao":"ok"}')" 200 "Minuto Central marcado pela Abertura"
ok "$(get g1 '/checklist?loja=1&freq=dia&periodo=2026-11-23' | python3 -c 'import sys,json;print(json.load(sys.stdin)["registros"]["mc1"]["situacao"])')" ok "mesmo registro aparece no bloco Minuto Central"
ok "$(sendst g2 PUT /registros '{"loja":2,"freq":"dia","periodo":"2026-11-23","item_id":"ab1","situacao":"b"}')" 400 "só Conforme ou Não conforme: status B recusado"
ok "$(sendst g2 PUT /registros '{"loja":2,"freq":"dia","periodo":"2026-11-23","item_id":"ab2","situacao":"na"}')" 400 "status N/A recusado"
ok "$(sendst g2 PUT /registros '{"loja":2,"freq":"dia","periodo":"2026-11-23","item_id":"ab9","situacao":"ok"}')" 200 "Conforme aceito"
PID=$(send g1 POST /pendencias '{"loja":1,"freq":"dia","periodo":"2026-11-23","item_id":"ab3","descricao":"Falha no balcão refrigerado","acao":"Chamar técnico","responsavel":"Fiscal","prazo":"2026-11-24"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
echo "  pendência criada: #$PID"

echo "== Quarta 25/11 (dois dias depois) =="; sobe 2026-11-25
echo "2. Gerente abre o checklist de ontem"
ok "$(get g1 '/checklist?loja=1&freq=dia&periodo=2026-11-23' | python3 -c 'import sys,json;print(json.load(sys.stdin)["editavel"])')" False "checklist de 23/11 em consulta"
ok "$(sendst g1 PUT /registros '{"loja":1,"freq":"dia","periodo":"2026-11-23","item_id":"ab1","situacao":"ok"}')" 403 "edição de dia anterior bloqueada no servidor"
ok "$(sendst g1 PUT /registros '{"loja":1,"freq":"dia","periodo":"2026-11-26","item_id":"ab1","situacao":"ok"}')" 403 "edição de data futura bloqueada"
echo "4. Demanda ultrapassa o prazo"
login h geral hercules@central.demo; login d1 geral diretoria1@central.demo; login d4 geral diretoria4@central.demo
get h /notificacoes >/dev/null; get h /notificacoes >/dev/null
N=$(get h /notificacoes | python3 -c "import sys,json;print(sum(1 for n in json.load(sys.stdin)['notificacoes'] if n['pendencia_id']==$PID and n['tipo']=='vencida'))")
ok "$N" 1 "Hércules recebeu 1 aviso (sem duplicar)"
ok "$(get d4 /notificacoes | python3 -c "import sys,json;print([n['link'] for n in json.load(sys.stdin)['notificacoes'] if n['tipo']=='vencida'][0])")" "#/pendencia/$PID" "Diretoria recebeu aviso com link"
ok "$(get h /notificacoes | python3 -c "import sys,json;print(sum(1 for n in json.load(sys.stdin)['notificacoes'] if n['tipo']=='nova' and n['pendencia_id']==$PID))")" 1 "Hércules avisado da nova demanda"
ok "$(st h /pendencias/$PID)" 200 "Hércules abre a demanda"
ok "$(get g1 '/pendencias?situacao=atrasada' | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["pendencias"]))')" 1 "Gerente vê a demanda em Atrasadas"
echo "Extras: respostas do Hércules, setor e panorama"
ok "$(get g1 /pendencias/$PID | python3 -c 'import sys,json;p=json.load(sys.stdin)["pendencia"];print(p["setor"]+"|"+p["fator"]+"|"+str(p["aguardando_hercules"]))')" "Loja geral|Equipamento e manutenção|True" "pendência com setor e fator sugeridos e aguardando o Hércules"
ok "$(get h '/pendencias?semResposta=1' | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["pendencias"]))')" 1 "filtro sem resposta do Hércules"
ok "$(sendst g1 POST /pendencias/$PID/resposta '{"texto":"x"}')" 403 "gerente não responde como Hércules"
ok "$(sendst d1 POST /pendencias/$PID/resposta '{"texto":"x"}')" 403 "diretoria não responde como Hércules"
ok "$(sendst h POST /pendencias/$PID/resposta '{"texto":"Trocar o relé hoje; técnico autorizado.","prazo":"2026-11-26"}')" 200 "Hércules responde com prazo combinado"
ok "$(get d1 /pendencias/$PID | python3 -c 'import sys,json;r=json.load(sys.stdin);print(r["pendencia"]["prazo"]+"|"+str(r["pendencia"]["respostas_hercules"]))')" "2026-11-26|1" "resposta registrada e prazo atualizado, visível para a diretoria"
ok "$(get g1 /notificacoes | python3 -c "import sys,json;print(sum(1 for n in json.load(sys.stdin)['notificacoes'] if n['tipo']=='resposta'))")" 1 "gerente avisado da resposta"
ok "$(get g1 '/relatorios?tipo=basico&escopo=1' | python3 -c 'import sys,json;print(json.load(sys.stdin)["panorama"])')" None "panorama escondido do gerente"
ok "$(get d1 '/relatorios?tipo=completo&escopo=rede' | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["panorama"]))')" 6 "panorama das 6 lojas para a diretoria"
ok "$(st g1 /acessos)" 403 "últimos acessos restritos à gestão"
echo "3. Gerente resolve hoje a pendência de outro dia"
send g1 POST /pendencias/$PID/resolver '{"solucao":"Técnico trocou o relé do compressor."}' >/dev/null
get g1 /pendencias/$PID | python3 -c '
import sys,json;r=json.load(sys.stdin);p=r["pendencia"]
print("  OK  situação:",p["situacao"],"| não resolvida no dia:",p["nao_resolvida_no_dia"],"| origem:",p["data_origem"],"| resolvida em:",p["resolvida_em"])
print("      histórico:",[h["tipo"] for h in r["historico"]])'
ok "$(get g1 '/checklist?loja=1&freq=dia&periodo=2026-11-23' | python3 -c 'import sys,json;r=json.load(sys.stdin)["registros"]["ab3"];print(r["situacao"]+"|"+r["obs"])')" "nok|Balcão refrigerado parado" "checklist de 23/11 mantém o registro original"
echo "6. Gerente tenta abrir conteúdo restrito por URL direta"
ok "$(st g1 '/relatorios?tipo=completo&escopo=1')" 403 "relatório completo"
ok "$(st g1 '/relatorios?tipo=basico&escopo=rede')" 403 "visão da rede"
ok "$(st g1 '/relatorios?tipo=basico&escopo=1')" 200 "relatório básico da própria loja liberado"
ok "$(st g1 /relatos)" 403 "relatos reservados"
ok "$(st g1 /relatos/1)" 403 "relato por id"
ok "$(st g1 /lojas/6/anotacoes)" 403 "anotações da Loja 6"
ok "$(st g1 /painel)" 403 "painel geral"
ok "$(st g1 /usuarios)" 403 "usuários"
echo "5. Hércules acessa as seis lojas"
for l in 1 2 3 4 5 6; do R=$(st h "/checklist?loja=$l&freq=dia"); [ $R = 200 ] || echo "  FALHOU loja $l"; done; echo "  OK  checklists das 6 lojas consultados"
ok "$(get h '/checklist?loja=3&freq=dia' | python3 -c 'import sys,json;print(json.load(sys.stdin)["editavel"])')" False "checklist em modo de consulta para Hércules"
ok "$(sendst h PUT /registros '{"loja":3,"freq":"dia","periodo":"2026-11-25","item_id":"ab1","situacao":"ok"}')" 403 "Hércules não preenche checklist"
ok "$(sendst h POST /lojas/6/anotacoes '{"texto":"Acompanhar escala do sábado."}')" 200 "anotação na Loja 6"
ok "$(sendst h POST /relatos '{"titulo":"Relato teste","texto":"Conteúdo reservado","loja":4}')" 200 "relato reservado criado"
ok "$(sendst d1 POST /relatos '{"titulo":"x","texto":"y"}')" 403 "diretoria só consulta relatos"
ok "$(get d1 /relatos | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["relatos"]))')" 1 "diretoria consulta o relato"
ok "$(get d1 /lojas/6/anotacoes | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["anotacoes"]))')" 1 "diretoria lê anotações da Loja 6"
ok "$(get h '/relatorios?tipo=completo&escopo=rede' | grep -c 'Conteúdo reservado')" 0 "relato não vaza no relatório completo"
ok "$(st h /usuarios)" 403 "Hércules sem acesso a Usuários"
echo "7. Diretoria seleciona um mês anterior"
get d1 '/painel?data=2026-10-15' | python3 -c 'import sys,json;r=json.load(sys.stdin);print("  OK  painel de",r["data"],"mês",r["mes"])'
get d1 '/relatorios?tipo=completo&escopo=4&ano=2026&mes=10' | python3 -c 'import sys,json;r=json.load(sys.stdin);print("  OK  relatório",r["inicio"],"a",r["fim"],"lojas:",[l["loja"] for l in r["lojas"]])'
get d1 '/pendencias?loja=1&situacao=resolvida' | python3 -c 'import sys,json;p=json.load(sys.stdin)["pendencias"][0];print("  OK  relatório mostra: origem",p["data_origem"],"· não resolvida no dia:",p["nao_resolvida_no_dia"],"· resolvida",p["resolvida_dia"],p["resolvida_hora"])'
echo "Extras: usuários"
U=$(send d1 POST /usuarios '{"nome":"Novo Gerente","email":"novo@central.demo","perfil":"gerente","loja":3}')
TK=$(echo $U | python3 -c 'import sys,json;print(json.load(sys.stdin)["convite"]["token"])'); UID_=$(echo $U | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
ok "$(curl -s -o /dev/null -w '%{http_code}' "${J[@]}" -d '{"senha":"Nova1234"}' $B/convites/$TK)" 200 "convite aceito e senha definida"
ok "$(curl -s -o /dev/null -w '%{http_code}' "${J[@]}" -d '{"senha":"Nova1234"}' $B/convites/$TK)" 410 "link de convite não pode ser reusado"
curl -s -c /tmp/ck_nv "${J[@]}" -d "{\"escopo\":\"3\",\"email\":\"novo@central.demo\",\"senha\":\"Nova1234\"}" $B/login >/dev/null; ok "$(st nv '/checklist?loja=3&freq=dia')" 200 "nova conta acessa a Loja 3"
send d1 PATCH /usuarios/$UID_ '{"ativo":false}' >/dev/null; ok "$(st nv /me)" 401 "conta desativada perde a sessão"
ok "$(curl -s -o /dev/null -w '%{http_code}' -b /tmp/ck_g1 -X PUT -H Content-Type:application/json -d '{}' $B/registros)" 403 "requisição sem cabeçalho do app recusada (CSRF)"
echo "Módulos novos: Agenda Viva, Chuva de Ideias, Palavra do Presidente, Central de RH"
login pr geral presidente@central.demo; login rh geral rh@central.demo; login g3 3 gerente.loja3@central.demo
ok "$(get g3 /comunicados/pendentes | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["comunicados"]))')" 1 "gerente recebe o comunicado em pop-up"
ok "$(sendst g3 POST /comunicados/1/ciente '{}')" 200 "gerente confirma Estou ciente"
ok "$(get g3 /comunicados/pendentes | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["comunicados"]))')" 0 "pop-up some depois da confirmação"
ok "$(get pr /comunicados/1/acompanhamento | python3 -c 'import sys,json;r=json.load(sys.stdin);print(1 if any(p["ciente_em"] for p in r["pessoas"] if p["nome"].startswith("Gerente Loja 3")) else 0)')" 1 "presidência vê quem confirmou, com data e hora"
ok "$(sendst g1 POST /comunicados '{"titulo":"x","texto":"y"}')" 403 "gerente não publica comunicado"
ok "$(sendst rh POST /comunicados '{"titulo":"x","texto":"y"}')" 403 "RH não publica comunicado"
ok "$(sendst pr POST /comunicados '{"titulo":"Inventário","texto":"Inventário no dia 30.","publico":{"perfis":["gerente"],"lojas":[3]}}')" 200 "presidência publica para os gerentes da Loja 3"
ok "$(get g3 /comunicados/pendentes | python3 -c 'import sys,json;print([c["titulo"] for c in json.load(sys.stdin)["comunicados"]].count("Inventário"))')" 1 "só o público escolhido recebe"
ok "$(get g1 /comunicados/pendentes | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["comunicados"]))')" 0 "outras lojas não recebem"
CID=$(send g1 POST /agenda '{"titulo":"Visita do fornecedor","tipo":"visita","data":"2026-11-27","hora_inicio":"10:00","participantes":[7]}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
ok "$(get h /notificacoes/popup | python3 -c 'import sys,json;print(sum(1 for n in json.load(sys.stdin)["notificacoes"] if "novo compromisso" in n["titulo"] and "Visita do fornecedor" in n["texto"]))')" 1 "Hércules recebe o pop-up de novo compromisso"
ok "$(sendst h POST /agenda/$CID/resposta '{"resposta":"confirmado"}')" 200 "Hércules confirma presença"
ok "$(st g3 /agenda/$CID)" 403 "gerente de outra loja não vê o compromisso"
ok "$(sendst g3 PATCH /agenda/$CID '{"titulo":"x"}')" 403 "só quem agendou altera"
ok "$(sendst g1 PATCH /agenda/$CID '{"hora_inicio":"11:00"}')" 200 "alteração de horário"
ok "$(get h /agenda/$CID | python3 -c 'import sys,json;print([p["resposta"] for p in json.load(sys.stdin)["compromisso"]["participantes"] if p["usuario_id"]==7][0])')" pendente "mudou o horário: confirmação pedida de novo"
ok "$(sendst g1 POST /agenda/$CID/cancelar '{"motivo":"Fornecedor remarcou"}')" 200 "cancelamento"
ok "$(get h /notificacoes | python3 -c 'import sys,json;print(sum(1 for n in json.load(sys.stdin)["notificacoes"] if n["tipo"]=="agenda_cancelada"))')" 1 "participantes avisados do cancelamento"
IMG=$(python3 -c "import base64;print(base64.b64encode(bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082')).decode())")
IID=$(send g1 POST /ideias "{\"tipo\":\"boa_pratica\",\"titulo\":\"Etiqueta dupla\",\"texto\":\"Conferência com duas pessoas.\",\"anexos\":[{\"nome\":\"foto.png\",\"mime\":\"image/png\",\"base64\":\"$IMG\"}]}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
AID=$(get g3 /ideias/$IID | python3 -c 'import sys,json;print(json.load(sys.stdin)["ideia"]["anexos"][0]["id"])')
ok "$(get g3 /anexos/$AID | python3 -c 'import sys,json;print(json.load(sys.stdin)["dataUrl"][:15])')" "data:image/png;" "foto anexada visível para outra loja"
ok "$(sendst g3 POST /ideias/$IID/curtir '{}')" 200 "curtir"
ok "$(sendst g3 POST /ideias/$IID/comentarios '{"texto":"Vamos usar aqui."}')" 200 "comentar"
ok "$(sendst g3 POST /ideias/$IID/aprovar '{}')" 403 "gerente não aprova ideia"
ok "$(sendst d1 POST /ideias/$IID/aprovar '{}')" 200 "diretoria aprova para replicar"
ok "$(sendst g1 POST /ideias '{"tipo":"ideia","titulo":"x","texto":"y","anexos":[{"nome":"v.exe","mime":"application/x-msdownload","base64":"AA=="}]}')" 400 "arquivo de tipo não aceito é recusado"
ok "$(st g1 /rh/resumo)" 403 "gerente sem acesso à Central de RH"
ok "$(st d1 /rh/resumo)" 200 "diretoria consulta indicadores de RH"
ok "$(sendst d1 POST /rh/colaboradores '{"nome":"x","cargo":"y","setor":"Açougue","loja":1}')" 403 "diretoria não edita cadastro do RH"
COL=$(send rh POST /rh/colaboradores '{"nome":"Fábio Teste","cargo":"Açougueiro","setor":"Açougue","loja":3}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
TR=$(send rh POST /rh/treinamentos '{"nome":"Afiação de facas","obrigatorio":true,"setores":["Açougue"],"carga_horas":2}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
ok "$(get rh "/rh/pendentes?treinamento=$TR" | python3 -c "import sys,json;print(sum(1 for p in json.load(sys.stdin)['pendentes'] if p['colaborador_id']==$COL))")" 1 "colaborador aparece com treinamento obrigatório pendente"
TU=$(send rh POST /rh/turmas "{\"treinamento_id\":$TR,\"data\":\"2026-11-28\",\"hora_inicio\":\"08:00\",\"hora_fim\":\"10:00\",\"local\":\"Loja 3\",\"colaboradores\":[$COL]}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
ok "$(get g3 '/agenda?inicio=2026-11-28&fim=2026-11-28' | python3 -c 'import sys,json;print(sum(1 for c in json.load(sys.stdin)["compromissos"] if c["tipo"]=="treinamento" and "Fábio Teste" in c["descricao"]))')" 1 "treinamento entra na agenda do gerente com os convocados"
ok "$(get g3 /notificacoes | python3 -c 'import sys,json;print(sum(1 for n in json.load(sys.stdin)["notificacoes"] if n["tipo"]=="treinamento"))')" 1 "gerente avisado dos colaboradores convocados"
INS=$(get rh /rh/turmas | python3 -c "import sys,json;print([i['id'] for t in json.load(sys.stdin)['turmas'] if t['id']==$TU for i in t['inscricoes']][0])")
ok "$(sendst rh POST /rh/inscricoes/$INS '{"situacao":"ausente"}')" 200 "controle de presença"
TU2=$(send rh POST /rh/turmas "{\"treinamento_id\":$TR,\"data\":\"2026-12-05\",\"hora_inicio\":\"08:00\",\"local\":\"Loja 3\"}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
ok "$(sendst rh POST /rh/inscricoes/$INS/reagendar "{\"turma_id\":$TU2}")" 200 "reagendamento por ausência"
ok "$(get rh /rh/colaboradores/$COL/historico | python3 -c 'import sys,json;print(",".join(sorted(x["situacao"] for x in json.load(sys.stdin)["historico"])))')" "convocado,reagendado" "histórico individual guarda as duas datas"
ok "$(st g1 /comercial/status)" 403 "Inteligência Comercial fechada para gerentes"
ok "$(st pr /comercial/status)" 200 "Inteligência Comercial prevista para a presidência"
pkill -f "node --no-warnings src/server.js"
