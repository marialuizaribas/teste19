// ============================================================
//  app.js — Lógica de interface — Postes PRFV
// ============================================================

const form   = document.getElementById('form-poste');
const secRes = document.getElementById('resultados');

// ------ CONICIDADE (pré-visualização em tempo real) ------
function atualizarConicidade() {
  const D_topo = parseFloat(document.getElementById('D_topo').value);
  const D_base = parseFloat(document.getElementById('D_base').value);
  const altura = parseFloat(document.getElementById('altura').value);
  const campoConicidade = document.getElementById('conicidade');

  if (!isNaN(D_topo) && !isNaN(D_base) && !isNaN(altura) && altura > 0) {
    const conicidade = (D_base - D_topo) / altura;
    campoConicidade.value = conicidade.toFixed(2);
  } else {
    campoConicidade.value = '';
  }
}

['D_topo', 'D_base', 'altura'].forEach(id => {
  document.getElementById(id).addEventListener('input', atualizarConicidade);
});
atualizarConicidade();

// ------ LEITURA DO FORMULÁRIO ------
function lerDados() {
  const num = (id) => parseFloat(document.getElementById(id).value);
  return {
    altura:         num('altura'),
    L_emp:          num('L_emp'),
    D_topo:         num('D_topo'),
    D_base:         num('D_base'),
    F_nom:          num('F_nom'),
    CS_min:         num('CS_min'),
    flecha_max:     num('flecha_max'),
    angulo:         num('angulo'),
    n_fios:         num('n_fios'),
    largura_pente:  num('largura_pente'),
    tex:            num('tex'),
    pct_fibra:      num('pct_fibra'),
    pct_resina:     num('pct_resina'),
    Ef:             num('Ef'),
    nuf:            num('nuf'),
    df:             num('df'),
    Em:             num('Em'),
    num:            num('num'),
    dm:             num('dm'),
    Gm:             num('Gm'),
    sig_t:          num('sig_t'),
    sig_f:          num('sig_f'),
    sig_c:          num('sig_c'),
  };
}

// ------ SUBMIT ------
form.addEventListener('submit', (ev) => {
  ev.preventDefault();

  const dados = lerDados();

  let resultado;
  try {
    resultado = calcularPoste(dados);
  } catch (err) {
    console.error('Erro no cálculo:', err);
    alert('Ocorreu um erro no cálculo. Veja o console (F12) para detalhes.');
    return;
  }

  // Log de depuração segmento a segmento (F12 no navegador)
  console.log('Resultado completo:', resultado);
  console.table(resultado.segmentos.map(s => ({
    'pos (m)':      s.pos,
    'Di (mm)':      s.Di_mm.toFixed(2),
    'De (mm)':      s.De_mm.toFixed(2),
    'n_cam':        s.n_cam,
    'giros':        s.giros_amarre,
    't_fin (mm)':   s.t_fin.toFixed(3),
    'CS_1cam':      s.CS_1cam === null ? '-' : Number(s.CS_1cam).toFixed(2),
    'CS_real':      s.CS_real === null ? '-' : Number(s.CS_real).toFixed(2),
    'w (mm)':       s.w_mm.toFixed(2),
    'peso (kg)':    s.peso_seg.toFixed(2),
    'empotrado':    s.empotrado,
  })));

  renderizarResultados(resultado, dados);
});

// ------ RELATÓRIO FORMAL ------
function renderRelatorio(res, dados) {
  const segs = res.segmentos.slice().sort((a, b) => a.pos - b.pos);
  const segBase = segs[0];              // pos = 0.5 (base do poste)
  const segTopo = segs[segs.length - 1]; // pos = altura (topo do poste)

  // 1. Dados da matéria prima
  const tbodyMP = document.getElementById('rel-materia-prima');
  tbodyMP.innerHTML = '';
  const linhasMP = [
    ['Módulo de elasticidade da fibra', `${dados.Ef} N/mm²`],
    ['Coeficiente de Poisson da fibra', dados.nuf],
    ['Densidade da fibra', `${dados.df} g/cm³`],
    ['Módulo de elasticidade da resina', `${dados.Em} N/mm²`],
    ['Coeficiente de Poisson da resina', dados.num],
    ['Densidade da resina', `${dados.dm} g/cm³`],
  ];
  for (const [label, valor] of linhasMP) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${label}</td><td>${valor}</td>`;
    tbodyMP.appendChild(tr);
  }

  // 2. Dados de entrada do poste
  const tbodyEnt = document.getElementById('rel-dados-entrada');
  tbodyEnt.innerHTML = '';
  const flechaMaxMm = res.flecha_limite;
  const linhasEnt = [
    ['Altura total', `${dados.altura} m`],
    ['Profundidade de engastamento', `${dados.L_emp} m`],
    ['Ø topo', `${dados.D_topo} mm`],
    ['Ø base', `${dados.D_base} mm`],
    ['Esforço nominal', `${dados.F_nom} daN`],
    ['Coeficiente de segurança mínimo exigido', dados.CS_min],
    ['Flecha máxima admitida', `${dados.flecha_max}% (${flechaMaxMm.toFixed(1)} mm)`],
  ];
  for (const [label, valor] of linhasEnt) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${label}</td><td>${valor}</td>`;
    tbodyEnt.appendChild(tr);
  }

  // 3. Resultados
  const tbodyRes = document.getElementById('rel-resultados');
  tbodyRes.innerHTML = '';
  const linhasRes = [
    ['Altura total', `${dados.altura} m`],
    ['Profundidade de engastamento', `${dados.L_emp} m`],
    ['Ø externo final topo', `${segTopo.De_peso_mm.toFixed(1)} mm`],
    ['Ø externo final base', `${segBase.De_peso_mm.toFixed(1)} mm`],
    ['Peso aprox. total', `${res.peso_total.toFixed(1)} kg`],
  ];
  for (const [label, valor] of linhasRes) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${label}</td><td>${valor}</td>`;
    tbodyRes.appendChild(tr);
  }

  const csOk = res.CS_minimo >= dados.CS_min;
  const elCs = document.getElementById('rel-cs-linha');
  elCs.innerHTML = `Coeficiente de segurança mínimo obtido: <strong>${res.CS_minimo.toFixed(2)}</strong> ${csOk ? '&gt;' : '&lt;'} <strong>${dados.CS_min}</strong> (mínimo exigido)`;
  elCs.classList.toggle('ok', csOk);
  elCs.classList.toggle('erro', !csOk);

  const flechaOk = res.flecha_total <= flechaMaxMm;
  const elFlecha = document.getElementById('rel-flecha-linha');
  elFlecha.innerHTML = `Flecha máxima obtida: <strong>${res.flecha_total.toFixed(1)} mm</strong> ${flechaOk ? '&lt;' : '&gt;'} <strong>${flechaMaxMm.toFixed(1)} mm</strong> (máximo permitido)`;
  elFlecha.classList.toggle('ok', flechaOk);
  elFlecha.classList.toggle('erro', !flechaOk);
}

document.getElementById('btn-imprimir').addEventListener('click', () => {
  window.print();
});

// ------ RENDERIZAÇÃO ------
function renderizarResultados(res, dados) {
  secRes.classList.remove('oculto');

  renderRelatorio(res, dados);

  document.getElementById('res-flecha-final').textContent =
    `${res.flecha_total.toFixed(1)} mm`;
  document.getElementById('res-peso-final').textContent =
    `${res.peso_total.toFixed(1)} kg`;

  // Tabela de segmentos: Segmento (m) | Ø externo (mm) | Coeficiente de segurança
  const segsOrdenados = res.segmentos.slice().sort((a, b) => a.pos - b.pos);
  const tbodySeg = document.querySelector('#tabela-segmentos tbody');
  tbodySeg.innerHTML = '';
  segsOrdenados.forEach((s, idx) => {
    const tr = document.createElement('tr');

    let rotuloSeg = s.pos.toFixed(2).replace('.', ',');
    if (Math.abs(s.pos - dados.L_emp) < 0.001) rotuloSeg += ' (engastamento)';
    if (idx === segsOrdenados.length - 1) rotuloSeg += ' (altura total)';

    const csTxt = s.CS_real === null ? '—'
      : (s.CS_real > 9000 ? '—' : Number(s.CS_real).toFixed(2));
    const ok = s.empotrado || (s.CS_real !== null && s.CS_real >= dados.CS_min);

    tr.innerHTML = `
      <td>${rotuloSeg}</td>
      <td>${s.De_peso_mm.toFixed(1)}</td>
      <td class="${s.empotrado ? '' : (ok ? 'ok' : 'erro')}">${csTxt}</td>
    `;
    tbodySeg.appendChild(tr);
  });

  desenharPoste(res, dados);
}

// ------ SVG — POSTE DEFORMADO (gradiente de cor + hachura no engastamento) ------
function desenharPoste(res, dados) {
  const svg = document.getElementById('svg-poste');
  svg.innerHTML = '';
  const svgNS = 'http://www.w3.org/2000/svg';

  const larguraSvg = 320, alturaSvg = 460;
  const margemTopo = 60, margemBase = 60; // espaço p/ setas em cima e rótulo embaixo
  const alturaUtilPx = alturaSvg - margemTopo - margemBase;
  const baseY = margemTopo + alturaUtilPx;
  const centroX = 130;

  const alturaPoste = dados.altura;
  const segs = res.segmentos.slice().sort((a, b) => a.pos - b.pos);

  // Escala de largura: maior diâmetro do poste (base) definido para ~46px na tela
  const deMax = Math.max(...segs.map(s => s.De_peso_mm));
  const escalaDiam = 46 / deMax;

  // Escala horizontal da flecha (deslocamento lateral)
  const escalaFlecha = 55; // px para a flecha total

  // Centro (x,y) e meia-largura em cada segmento, acumulando a flecha
  let acumulado = 0;
  const pontos = segs.map(s => {
    if (!s.empotrado) acumulado += s.w_mm;
    const y = baseY - (s.pos / alturaPoste) * alturaUtilPx;
    const flechaNorm = res.flecha_total > 0 ? acumulado / res.flecha_total : 0;
    const x = centroX + flechaNorm * escalaFlecha;
    const meiaLargura = (s.De_peso_mm * escalaDiam) / 2;
    return { x, y, meiaLargura, empotrado: s.empotrado };
  });

  // Ponto extra na base real do poste (y do fundo do SVG, mesma largura do 1º ponto)
  pontos.unshift({ x: centroX, y: baseY, meiaLargura: pontos[0].meiaLargura, empotrado: true });

  // Constrói o contorno (lado esquerdo subindo, lado direito descendo)
  const esquerda = pontos.map(p => `${(p.x - p.meiaLargura).toFixed(1)},${p.y.toFixed(1)}`);
  const direita  = pontos.slice().reverse().map(p => `${(p.x + p.meiaLargura).toFixed(1)},${p.y.toFixed(1)}`);
  const contorno = [...esquerda, ...direita].join(' ');

  // --- defs: gradiente arco-íris (vermelho na base -> azul no topo) ---
  const defs = document.createElementNS(svgNS, 'defs');
  const grad = document.createElementNS(svgNS, 'linearGradient');
  grad.setAttribute('id', 'gradientePoste');
  grad.setAttribute('x1', '0'); grad.setAttribute('y1', '1');
  grad.setAttribute('x2', '0'); grad.setAttribute('y2', '0');
  const paradas = [
    ['0%',   '#d92626'],
    ['25%',  '#f2c40c'],
    ['50%',  '#2fb84f'],
    ['75%',  '#1fb5c4'],
    ['100%', '#1f4fd9'],
  ];
  for (const [offset, cor] of paradas) {
    const stop = document.createElementNS(svgNS, 'stop');
    stop.setAttribute('offset', offset);
    stop.setAttribute('stop-color', cor);
    grad.appendChild(stop);
  }
  defs.appendChild(grad);

  // Padrão de hachura (trecho engastado)
  const hachura = document.createElementNS(svgNS, 'pattern');
  hachura.setAttribute('id', 'hachuraEngaste');
  hachura.setAttribute('width', '6'); hachura.setAttribute('height', '6');
  hachura.setAttribute('patternUnits', 'userSpaceOnUse');
  hachura.setAttribute('patternTransform', 'rotate(45)');
  const linhaHachura = document.createElementNS(svgNS, 'line');
  linhaHachura.setAttribute('x1', '0'); linhaHachura.setAttribute('y1', '0');
  linhaHachura.setAttribute('x2', '0'); linhaHachura.setAttribute('y2', '6');
  linhaHachura.setAttribute('stroke', '#5c6b67');
  linhaHachura.setAttribute('stroke-width', '2');
  hachura.appendChild(linhaHachura);
  defs.appendChild(hachura);
  svg.appendChild(defs);

  // --- corpo do poste (gradiente) ---
  const corpo = document.createElementNS(svgNS, 'polygon');
  corpo.setAttribute('points', contorno);
  corpo.setAttribute('fill', 'url(#gradientePoste)');
  corpo.setAttribute('stroke', '#1f2b28');
  corpo.setAttribute('stroke-width', '1');
  svg.appendChild(corpo);

  // --- trecho engastado (hachurado, por cima do corpo) ---
  const yEngaste = baseY - (dados.L_emp / alturaPoste) * alturaUtilPx;
  const larguraEngaste = pontos[0].meiaLargura;
  const engaste = document.createElementNS(svgNS, 'rect');
  engaste.setAttribute('x', centroX - larguraEngaste - 6);
  engaste.setAttribute('y', yEngaste);
  engaste.setAttribute('width', (larguraEngaste + 6) * 2);
  engaste.setAttribute('height', baseY - yEngaste);
  engaste.setAttribute('fill', 'url(#hachuraEngaste)');
  svg.appendChild(engaste);

  // --- linha do engastamento + rótulo ---
  const linhaEngaste = document.createElementNS(svgNS, 'line');
  linhaEngaste.setAttribute('x1', 20); linhaEngaste.setAttribute('y1', yEngaste);
  linhaEngaste.setAttribute('x2', larguraSvg - 20); linhaEngaste.setAttribute('y2', yEngaste);
  linhaEngaste.setAttribute('class', 'linha-engaste');
  svg.appendChild(linhaEngaste);

  const rotuloEngaste = document.createElementNS(svgNS, 'text');
  rotuloEngaste.setAttribute('x', centroX + larguraEngaste + 20);
  rotuloEngaste.setAttribute('y', yEngaste + 4);
  rotuloEngaste.setAttribute('class', 'rotulo-engaste');
  rotuloEngaste.textContent = 'LINHA ENGASTAMENTO';
  svg.appendChild(rotuloEngaste);

  // --- setas de carga no topo ---
  const topoPonto = pontos[pontos.length - 1];
  for (let i = 0; i < 3; i++) {
    const ySeta = margemTopo - 14 + i * 16;
    const seta = document.createElementNS(svgNS, 'line');
    seta.setAttribute('x1', topoPonto.x - 55);
    seta.setAttribute('y1', ySeta);
    seta.setAttribute('x2', topoPonto.x - 12);
    seta.setAttribute('y2', ySeta);
    seta.setAttribute('class', 'seta-carga');
    seta.setAttribute('marker-end', 'url(#pontaSeta)');
    svg.appendChild(seta);
  }

  // marcador (ponta da seta)
  const marker = document.createElementNS(svgNS, 'marker');
  marker.setAttribute('id', 'pontaSeta');
  marker.setAttribute('viewBox', '0 0 10 10');
  marker.setAttribute('refX', '8'); marker.setAttribute('refY', '5');
  marker.setAttribute('markerWidth', '6'); marker.setAttribute('markerHeight', '6');
  marker.setAttribute('orient', 'auto-start-reverse');
  const pathSeta = document.createElementNS(svgNS, 'path');
  pathSeta.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
  pathSeta.setAttribute('fill', '#9c27b0');
  marker.appendChild(pathSeta);
  defs.appendChild(marker);

  // --- rótulo da flecha no topo ---
  const rotuloFlecha = document.createElementNS(svgNS, 'text');
  rotuloFlecha.setAttribute('x', topoPonto.x + topoPonto.meiaLargura + 8);
  rotuloFlecha.setAttribute('y', topoPonto.y - 4);
  rotuloFlecha.setAttribute('class', 'rotulo-flecha');
  rotuloFlecha.textContent = `${res.flecha_total.toFixed(0)} mm`;
  svg.appendChild(rotuloFlecha);
}
