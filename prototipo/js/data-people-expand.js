'use strict';

/* ============================================================
   Expansão da base compacta do SISS
   ============================================================
   Usada tanto pelo arquivo local de teste quanto pela base
   importada dentro do app. Lê LARGE_PATIENTS_COMPACT (linhas
   compactas) e devolve as fichas completas usadas pelas telas.
   ============================================================ */

function normalizeCompactSex(value) {
  const text = String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\.$/, '');
  if (['m', 'masc', 'masculino'].includes(text)) return 'M';
  if (['f', 'fem', 'feminino'].includes(text)) return 'F';
  return '';
}

function expandLargePatients() {
  const source = typeof LARGE_PATIENTS_COMPACT !== 'undefined' && Array.isArray(LARGE_PATIENTS_COMPACT)
    ? LARGE_PATIENTS_COMPACT
    : [];
  const result = new Array(source.length);
  for (let index = 0; index < source.length; index += 1) {
    /* Linhas antigas têm 15 ou 16 campos; o sexo entrou como 17º campo. */
    const [name, birth, cns, cpf, street, number, neighborhood, team, microarea, flagsText, incomplete, phone, cadastro, complement, cep, mae, sexRaw] = source[index];
    const sex = normalizeCompactSex(sexRaw);
    const flags = flagsText ? flagsText.split('|') : [];
    const conditions = [];
    const tags = [];
    if (flags.includes('Gestante')) { tags.push(['Gestante', 'clay']); conditions.push('gestante'); }
    if (flags.includes('Domiciliado') || flags.includes('Acamado')) conditions.push('domiciliado');
    if (flags.includes('Acamado')) tags.push(['Acamado', 'purple']);
    else if (flags.includes('Domiciliado')) tags.push(['Domiciliado', 'blue']);
    if (flags.includes('Hipertensão')) tags.push(['Hipertensão', 'red']);
    if (flags.includes('Diabetes')) tags.push(['Diabetes', 'amber']);
    if (flags.includes('Doença cardíaca')) tags.push(['Doença cardíaca', 'clay']);
    if (flags.includes('Doença respiratória')) tags.push(['Doença respiratória', 'blue']);
    if (flags.includes('Doença renal')) tags.push(['Doença renal', 'amber']);
    if (flags.includes('Câncer')) tags.push(['Câncer', 'purple']);
    if (flags.includes('AVC') || flags.includes('Infarto')) tags.push(['Evento cardiovascular', 'red']);
    if (flags.includes('Tuberculose')) tags.push(['Tuberculose', 'amber']);
    if (flags.includes('Hanseníase')) tags.push(['Hanseníase', 'purple']);
    if (flags.includes('Saúde mental')) tags.push(['Saúde mental', 'purple']);
  if (flags.includes('Tabagista')) tags.push(['Tabagista', 'clay']);
  if (flags.includes('Uso de álcool')) tags.push(['Uso de álcool', 'amber']);
  if (flags.includes('Uso de drogas')) tags.push(['Uso de drogas', 'purple']);
    if (flags.includes('Criança')) tags.push(['Criança', 'amber']);
    if (flags.some(item => ['Hipertensão', 'Diabetes', 'Doença cardíaca', 'Doença respiratória', 'Doença renal', 'Câncer', 'AVC', 'Infarto', 'Tuberculose', 'Hanseníase'].includes(item))) conditions.push('cronico');
    if (flags.includes('Saúde mental')) conditions.push('mental');
    if (flags.includes('Criança')) conditions.push('infantil');
    if (!tags.length) tags.push(['Cadastro ativo', 'gray']);
    const chronic = conditions.includes('cronico');
    const risk = conditions.includes('domiciliado') || conditions.includes('gestante') ? 'Alto' : chronic ? 'Médio' : 'Baixo';
    const fullAddress = [street, number, complement].filter(Boolean).join(', ');
    const alerts = [];
    if (incomplete === '1') alerts.push({ tone: 'warning', icon: 'alert-triangle', title: 'Cadastro incompleto no SISS', detail: 'Confira identificação, endereço ou vínculo de equipe antes de usar a ficha.' });
    if (!phone) alerts.push({ tone: 'info', icon: 'message', title: 'Sem telefone no cadastro', detail: 'A comunicação depende do número atualizado em Contas e canais.' });
    /* Sem aviso automático de importação: a ficha só mostra alertas que
       realmente pedem uma ação da equipe. */
    result[index] = {
      id: 'pr' + (index + 1),
      /* O número do cadastro só existe quando o relatório "Cadastros
         Detalhados" (cidadão) chegou. O CNS não é o cadastro: usar um pelo
         outro fazia os grupos e a ficha mostrarem o cartão do SUS no lugar
         do prontuário. Bases antigas que gravaram o CNS nesse campo são
         limpas aqui. */
      cadastro: String(cadastro || '').replace(/\D/g, '') === String(cns || '').replace(/\D/g, '') ? '' : (cadastro || ''),
      name,
      cpf,
      cns,
      birth,
      sex,
      sexo: sex,
      phone,
      phone2: '',
      mae: mae || '',
      address: fullAddress || 'Endereço não informado',
      neighborhood,
      city: 'Jundiaí — SP',
      team,
      microarea,
      tags,
      conditions,
      incomplete: incomplete === '1',
      lastVisit: '',
      nextVisit: '',
      risk,
      summary: (tags.map(tag => tag[0]).join(', ') || 'Cadastro ativo') + '. Cadastro real importado dos relatórios do SISS. O histórico de visitas e consultas aparece quando a agenda e o Acompanhamento de Consultas forem sincronizados.',
      alerts,
      programs: [{ name: conditions.includes('gestante') ? 'Pré-natal' : conditions.includes('domiciliado') ? 'Visita em Dia' : conditions.includes('infantil') ? 'Puericultura' : 'Acompanhamento', detail: 'Base real do SISS', progress: 50, tone: 'green', icon: 'activity' }],
      history: [],
      household: [],
      notesList: []
    };
  }
  return result;
}
