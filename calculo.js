// ============================================================
//  calculo.js — Motor de cálculo — Postes PRFV
// ============================================================

function calcularPoste(dados) {

  const altura      = dados.altura; // m
  const L_emp       = dados.L_emp;  // m
  const D_topo_mm   = dados.D_topo; // mm
  const D_base_mm   = dados.D_base; // mm
  const F_daN       = dados.F_nom;  // daN
  const CS_min      = dados.CS_min;
  const flecha_max_pct = dados.flecha_max; // %

  const angulo_graus = dados.angulo; // graus
  const n_fios       = dados.n_fios;
  const larg_pente   = dados.largura_pente; // mm
  const tex          = dados.tex; // g/km
  const pct_fibra    = dados.pct_fibra  / 100; // %
  const pct_resina   = dados.pct_resina / 100; // %

  const Ef = dados.Ef;   // N/mm²
  const nuf = dados.nuf; // poisson fibra adimensional
  const df = dados.df;   // g/cm³
  const Em = dados.Em;   // N/mm²
  const num = dados.num; // poisson resina adimensional
  const dm = dados.dm;   // g/cm³
  const Gm = dados.Gm;   // N/mm²

  const sig_t = dados.sig_t; // resistência a tração do compósito em MPa
  const sig_f = dados.sig_f; // resistência a flexão do compósito em MPa
  const sig_c = dados.sig_c; // resistência a compressão do compósito em MPa

  const conicidade_mm = (D_base_mm - D_topo_mm) / altura; // mm/m — calculada a partir dos diâmetros
  const L_util     = altura - L_emp;
  const flecha_lim = (flecha_max_pct / 100) * altura * 1000; // cálculo da flecha em mm
  const angulo_rad = angulo_graus * Math.PI / 180; // conversão do ângulo para radianos

  // ------ PASSO 1: Módulos ------
  const vol_m = pct_resina / (dm*1000); // volume de resina em gramas, em 1g de composito
  const vol_f = pct_fibra  / (df*1000); // volume de fibra em gramas, em 1g de composito
  const vol_T = vol_f + vol_m;
  const Vf = vol_f / vol_T;  // volume de fibra %
  const Vm = vol_m / vol_T;  // volume de resina %

  const E1  = Vf*Ef + Vm*Em; // N/mm²
  const E2  = (Em/(1-(num*num)))*(1+0.85*(Vf*Vf)) /
              ((Math.pow(1-Vf,1.25)+(Em/Ef)*Vf/(1-(num*num)))); // N/mm²
  const n12 = Vf*nuf + Vm*num;
  const n21 = n12*E2/E1;
  const G12 = Gm*(1+0.6*Math.pow(Vf,0.5)) /
              (Math.pow(1-Vf,1.25)+Vf/(1-num*num));
  const dens = Vf*df + Vm*dm; // densidade do laminado em g/cm³

  // ------ PASSO 2: Matriz de rigidez global Q123 ------
  const dQ=1-n12*n21;
  const Q11=E1/dQ; const Q12=n21*E1/dQ;
  const Q22=E2/dQ; const Q66=G12;

  // ------ PASSO 3: Matrizes de rigidez locais Qxy± e Qxy total ------
  function calcQxy(th) {
    const c=Math.cos(th),s=Math.sin(th),c2=c*c,s2=s*s;
    return {
      xx: Q11*c2*c2+2*(Q12+2*Q66)*s2*c2+Q22*s2*s2,
      yy: Q11*s2*s2+2*(Q12+2*Q66)*s2*c2+Q22*c2*c2,
      xy: (Q11+Q22-4*Q66)*s2*c2+Q12*(s2*s2+c2*c2),
      zz: (Q11+Q22-2*Q12-2*Q66)*s2*c2+Q66*(s2*s2+c2*c2),
      xz: (Q11-Q12-2*Q66)*s*c2*c - (Q22-Q12-2*Q66)*s*s2*c,
      yz: (Q11-Q12-2*Q66)*s2*s*c - (Q22-Q12-2*Q66)*c2*s*c,
    };
  }
  const Qp=calcQxy(angulo_rad), Qn=calcQxy(-angulo_rad);
  const Qxy={xx:Qp.xx+Qn.xx, yy:Qp.yy+Qn.yy, xy:Qp.xy+Qn.xy, zz:Qp.zz+Qn.zz};

  // E1_seg e E2_seg são CONSTANTES (o t se cancela na conta: multiplicar
  // por t/2 e depois dividir por t dá sempre o mesmo resultado), então
  // calculamos uma vez só aqui, em vez de repetir a conta em cada segmento.
  //   E1 = Qxx/2 - Qxy²/(2×Qyy)      (Qxx, Qxy, Qyy = soma das camadas +/-)
  //   E2 = Qyy/2 - Qxy²/(2×Qxx)
  const E1_seg_laminado = Qxy.xx/2 - (Qxy.xy*Qxy.xy)/(2*Qxy.yy);
  const E2_seg_laminado = Qxy.yy/2 - (Qxy.xy*Qxy.xy)/(2*Qxy.xx);

  // ------ PASSO 4: Número de hélices ------
  // ARRED.CIMA(Øbase_mm × π / largura_pente)
  // n_helices calculado com Di da base real (igual à planilha)
  const n_helices = Math.ceil(D_base_mm * Math.PI / larg_pente);

  // ------ PASSO 5: Espessura por camada ------
  // Fórmula exata da planilha (célula D, E, K, L, F):
  //   ld [mm] = (Di × π / n_hel) × cos(θ)
  //   C       = 2 × n_fios × TEX / (ld / 1000)   ← fator 2 (ida+volta) em g/m³
  //   t_fibra  = C / (df × 1e6)
  //   t_resina = C × (pct_r / pct_f) / dm / 1e6
  //   t_cam    = t_fibra + t_resina
  // t_final do segmento = n_cam × t_cam + 0.34 × n_cam   (giros de amarre)
  function espessuraCamada(Di_mm) {
    const ld      = (Di_mm * Math.PI / n_helices) * Math.cos(angulo_rad);
    const C       = 2 * n_fios * tex / (ld / 1000);
    const t_f     = C / (df * 1e6);
    const t_r     = C * (pct_resina / pct_fibra) / dm / 1e6;
    return { t: t_f + t_r, C, ld };
  }

  // ------ SEGMENTOS ------
  // Fórmula exata da planilha (células B89:B126):
  //   B89 = 0.5 (fixo)
  //   B90 = L_emp (fixo)
  //   B91 = CEILING(B90 + 0.5 ; 0.5)   <- primeiro segmento livre "regular"
  //   B92, B93... = IF(B_ant+0.5 < altura ; B_ant+0.5 ; altura)
  const segs_pos = [0.5, parseFloat(L_emp.toFixed(3))];
  let p = Math.ceil((L_emp + 0.5) / 0.5 - 1e-9) * 0.5; // CEILING(L_emp+0.5, 0.5)
  segs_pos.push(parseFloat(p.toFixed(3)));
  while (p < altura - 1e-9) {
    p = (p + 0.5 < altura - 1e-9) ? p + 0.5 : altura;
    segs_pos.push(parseFloat(p.toFixed(3)));
  }
  const segs_unicos = [...new Set(segs_pos)].sort((a,b) => a-b);

  // Di de cada segmento calculado pela conicidade (igual à planilha)

  // ------ FUNÇÃO calcSeg ------
  // t_total     = n_cam × t_camada, SEM giros de amarre (planilha: coluna H)
  //               — é o que entra em TODOS os cálculos estruturais.
  // dist_prox_m = distância (m) até o próximo segmento, usada no cálculo
  //               de flambagem (A_flamb e σ_cr_flamb — planilha usa "dx",
  //               a distância até o segmento seguinte, não até o topo).
  function calcSeg(pos, t_total, Di_mm, dist_prox_m) {
    const De_mm = Di_mm + 2 * t_total; // diâmetro externo ESTRUTURAL (sem giros)
    const De_cm = De_mm / 10, Di_cm = Di_mm / 10;

    // E1_seg e E2_seg são constantes (calculadas uma vez, fora desta função)
    const E1_seg = E1_seg_laminado;
    const E2_seg = E2_seg_laminado;
    const I_cm4 = (Math.PI/64)*(Math.pow(De_cm,4)-Math.pow(Di_cm,4));

    // Só o segmento fixo de 0,5m (sempre o primeiro) é considerado
    // "engastado" e fica fora da conta de flecha/CS. O segmento no próprio
    // comprimento de engastamento (pos == L_emp) já é tratado como o
    // primeiro ponto livre do balanço, igual à planilha.
    if (pos < L_emp) {
      return { pos, Di_mm, De_mm, t_total, I_cm4, E1_seg, E2_seg,
               empotrado:true, w_mm:0, M_daNcm:0, W_cm3:0, S_MPa:0, CS:null };
    }

    // Deflexão — fórmula exata da planilha (célula AK):
    // w = (F[daN] × 0.5²) / ((6 × E1_seg[N/mm²] × I[cm⁴])*(3*pos-0,5)*1e7)
    const w_mm = (F_daN * 0.25 * (3*pos - 0.5) * 1e7) / (6 * E1_seg * I_cm4);

    // Momento — distância do topo ao segmento (em cm, pois F está em daN)
    const dist_topo_cm = (altura - pos) * 100;
    const dist_topo_m = dist_topo_cm/100;
    const M_daNcm = F_daN * dist_topo_cm;
    const M_Nmm = M_daNcm / 10;

    // Módulo resistente W (cm³) — a partir do diâmetro estrutural (sem giros)
    const W_cm3 = (Math.PI/32)*(Math.pow(De_cm,4)-Math.pow(Di_cm,4))/De_cm;

    // Tensão (S em kgf/cm², fator 1,01972 igual à planilha AO) → MPa
    const S_kgf = W_cm3 > 0 ? M_daNcm * 1.01972 / W_cm3 : 0;
    const S_MPa = S_kgf * 0.0981;
    const CS_tensao = S_MPa > 0 ? sig_f / S_MPa : 9999;

    // k (x) — planilha AP: M_Nmm / (E2_seg × I_cm4)
    const kx = M_Nmm/(E2_seg*I_cm4);

    // δ (x) — planilha AQ: M_Nmm / (E2_seg × t_total × t_total)
    // pois (AI-C91)/2 = t_total (o próprio H91 usado como segundo fator)
    const deltax = M_Nmm/(E2_seg*t_total*t_total);

    // Ieff_cm4 — planilha AR: subtrai δx (em mm) do diâmetro em mm,
    // só depois converte para cm⁴ (÷10000)
    const Ieff_cm4 = (Math.PI/64)*(Math.pow(De_mm-deltax,4)-Math.pow(Di_mm-deltax,4))/10000;

    // Módulo resistente efetivo Weff (cm³) — planilha AS
    const De_eff_cm = (De_mm-deltax)/10, Di_eff_cm = (Di_mm-deltax)/10;
    const Weff_cm3 = (Math.PI/32)*(Math.pow(De_eff_cm,4)-Math.pow(Di_eff_cm,4))/De_eff_cm;

    // Momento efetivo — planilha AT: usa E1_seg (não o E1 global do material)
    const Meff_daNcm = E1_seg*Ieff_cm4*kx+M_daNcm;

    // Tensão efetiva (Seff em kgf/cm²) — planilha AU
    const Seff = Meff_daNcm / Weff_cm3;

    // Tensão efetiva (Seff em MPa) — planilha AV
    const Seff_MPa = Seff*0.098;

    // P cr flamb. (N) — planilha AW: informativo, usa distância até o TOPO
    // e E2_seg (não entra no CS final)
    const P_N = (Math.PI)*E2_seg*(Ieff_cm4*10000) / (Math.pow(2*dist_topo_m*1000, 2));

    // A flamb (mm²) — planilha AX: diâmetro estrutural × distância até o
    // PRÓXIMO segmento (dx), não até o topo
    const Af_mm = De_mm * dist_prox_m * 1000;

    // r — raio de giração (planilha AZ)
    const r = Math.pow(Ieff_cm4*10000/Af_mm, 0.5);

    // Tensão crítica de flambagem (MPa) — planilha BA: usa a distância até
    // o PRÓXIMO segmento (dx), não até o topo, e usa E1_seg
    const sigma_cr_flamb = Math.pow(Math.PI, 2)*E1_seg / Math.pow(2*dist_prox_m*1000/r, 2);

    // σ crítica considerada — planilha BF: o menor entre a tensão crítica
    // de flambagem e a tensão máxima de flexão do material
    const sigma_cr_considerada = Math.min(sigma_cr_flamb, sig_f);

    // CS — planilha BG
    const CS = sigma_cr_considerada/Seff_MPa;

    return { pos, Di_mm, De_mm, t_total, I_cm4, E1_seg, E2_seg,
             empotrado:false, w_mm, M_daNcm, W_cm3, S_MPa, CS_tensao,
             kx, deltax, Ieff_cm4, Weff_cm3, Meff_daNcm, Seff, Seff_MPa,
             P_N, Af_mm, r, sigma_cr_flamb, sigma_cr_considerada, CS };
  }

  // ------ LOOP PRINCIPAL ------
  const resultados = [];
  let peso_total = 0;

  let n_cam_anterior = -1; // para controle dos giros de amarre

  for (let i = 0; i < segs_unicos.length; i++) {
    const pos    = segs_unicos[i];
    // Di calculado igual à planilha:
    // - seg 0.5 (base): usa pos=0 (Di máximo = base real do poste)
    // - demais segs: usa a própria posição do segmento
    const pos_di = (i === 0) ? 0 : pos;
    const Di_mm  = D_topo_mm + conicidade_mm * (altura - pos_di);

    // distância até o próximo segmento (para A_flamb); último segmento
    // usa a distância remanescente até o topo do poste
    const dist_prox_m = (i < segs_unicos.length - 1)
      ? (segs_unicos[i+1] - pos)
      : (altura - pos);

    const esp = espessuraCamada(Di_mm);
    const t1  = esp.t;   // espessura de 1 camada (sem amarre)
    const s1  = calcSeg(pos, t1, Di_mm, dist_prox_m); // CS com 1 camada (referência/registro)

    let n_cam, s_final;
    const N_CAM_MAX = 50; // teto de segurança para nunca travar o navegador

    if (s1.empotrado) {
      n_cam = 2;
    } else {
      // ------ BUSCA ITERATIVA DE n_cam ------
      // Começa com 1 camada e vai somando 1 camada por vez, recalculando
      // o CS a cada passo, até atingir CS >= CS_min (ou o teto de segurança).
      // Isso substitui a estimativa por proporção direta, que só é válida
      // se o CS crescesse linearmente com a espessura — o que não é o caso
      // no cálculo de flambagem (De, I e W mudam de forma não linear).
      n_cam = 1;
      let s_tentativa = s1;
      while (s_tentativa.CS < CS_min && n_cam < N_CAM_MAX) {
        n_cam++;
        s_tentativa = calcSeg(pos, n_cam * t1, Di_mm, dist_prox_m);
      }
      n_cam = Math.max(n_cam, 2);
    }

    // ------ GIROS DE AMARRE ------
    // Igual à planilha: giros = n_cam SOMENTE quando n_cam muda entre segmentos
    const giros_amarre = (n_cam !== n_cam_anterior) ? n_cam : 0;
    n_cam_anterior = n_cam;

    // t_total = usado em TODOS os cálculos estruturais (sem giros de amarre)
    // t_final = usado SÓ no peso (com giros de amarre, SEM multiplicar por
    //           n_helices — planilha: J89 = H89 + 0,34×I89)
    const t_total = n_cam * t1;
    const t_final = t_total + 0.34 * giros_amarre;
    s_final = calcSeg(pos, t_total, Di_mm, dist_prox_m);

    // ------ PESO ------
    // Volume = (π/4 × (De_cm² − Di_cm²)) × comp_cm  [cm³]
    // Peso   = Volume × dens [g/cm³] / 1000           [kg]
    // Usa o diâmetro externo COM giros de amarre (De_peso), só para o peso
    const pos_ant   = i > 0 ? segs_unicos[i-1] : 0;
    const comp_cm   = (pos - pos_ant) * 100;
    const De_peso_mm = Di_mm + 2 * t_final;
    const De_fc     = De_peso_mm / 10;
    const Di_fc     = Di_mm / 10;
    const peso_seg  = (Math.PI/4 * (De_fc*De_fc - Di_fc*Di_fc)) * comp_cm * dens / 1000;
    peso_total += peso_seg;

    resultados.push({
      pos, Di_mm,
      De_mm:         s_final.De_mm,     // diâmetro estrutural (sem giros)
      De_peso_mm,                        // diâmetro usado no peso (com giros)
      t_cam:         t1,
      n_cam,
      giros_amarre,
      t_fin:         t_final,
      dist_prox_m,
      CS_1cam:       s1.CS,
      CS_real:       s_final.CS,
      w_mm:          s_final.empotrado ? 0 : s_final.w_mm,
      M_daNcm:       s_final.M_daNcm,
      W_cm3:         s_final.W_cm3,
      S_MPa:         s_final.S_MPa,
      I_cm4:         s_final.I_cm4,
      E1_seg:        s_final.E1_seg,
      E2_seg:        s_final.E2_seg,
      empotrado:     s_final.empotrado,
      peso_seg,
    });
  }

  // ------ ITERAÇÃO PARA FLECHA ------
  // Com todos os segmentos já validados pelo critério de CS (fase acima),
  // verifica a flecha total. Se estiver acima do limite, adiciona 1 camada
  // em TODOS os segmentos livres de uma vez (não só no mais crítico),
  // recalcula flecha e CS de todos, e repete até a flecha ficar dentro
  // do limite admissível.
  let flecha_iter = resultados.filter(r => !r.empotrado).reduce((s, r) => s + r.w_mm, 0);
  let iter = 0;
  const ITER_FLECHA_MAX = 100; // teto de segurança

  while (flecha_iter > flecha_lim && iter < ITER_FLECHA_MAX) {
    iter++;

    for (let i = 0; i < resultados.length; i++) {
      const r = resultados[i];
      if (r.empotrado) continue;

      // Adiciona 1 camada neste segmento
      r.n_cam += 1;

      const esp = espessuraCamada(r.Di_mm);
      const t1  = esp.t;
      const t_total_novo = r.n_cam * t1;
      r.t_fin = t_total_novo + 0.34 * r.giros_amarre; // t_final (peso), sem n_helices
      r.t_cam = t1;

      const s_novo = calcSeg(r.pos, t_total_novo, r.Di_mm, r.dist_prox_m);
      r.De_mm   = s_novo.De_mm; // diâmetro estrutural
      r.CS_real = s_novo.CS;
      r.w_mm    = s_novo.w_mm;
      r.I_cm4   = s_novo.I_cm4;
      r.E1_seg  = s_novo.E1_seg;
      r.E2_seg  = s_novo.E2_seg;

      // Recalcula peso do segmento (usa diâmetro COM giros de amarre)
      const pos_ant = i > 0 ? segs_unicos[i-1] : 0;
      const comp_cm = (r.pos - pos_ant) * 100;
      r.De_peso_mm  = r.Di_mm + 2 * r.t_fin;
      const De_fc   = r.De_peso_mm / 10;
      const Di_fc   = r.Di_mm / 10;
      const peso_novo = (Math.PI/4 * (De_fc*De_fc - Di_fc*Di_fc)) * comp_cm * dens / 1000;
      r.peso_seg = peso_novo;
    }

    // Recalcula flecha total e peso total
    flecha_iter = resultados.filter(r => !r.empotrado).reduce((s, r) => s + r.w_mm, 0);
    peso_total = resultados.reduce((s, r) => s + r.peso_seg, 0);
  }

  // ------ PASSO 9: Resultados ------
  // Flecha total = SOMA de todos os w_seg (conforme planilha SUM(AK132:AK169))
  const segs_livres   = resultados.filter(r => !r.empotrado);
  const flecha_total  = segs_livres.reduce((s, r) => s + r.w_mm, 0);
  const flecha_pct    = (flecha_total / (altura * 1000)) * 100;
  const flecha_ok     = flecha_total <= flecha_lim;

  const cs_vals  = segs_livres.filter(r => r.CS_real !== null && r.CS_real < 9000).map(r => r.CS_real);
  const CS_minimo = cs_vals.length ? Math.min(...cs_vals) : 0;
  const todos_ok  = cs_vals.every(cs => cs >= CS_min);

  const consumo_fibra   = peso_total * pct_fibra;
  const consumo_resina  = peso_total * pct_resina;
  const consumo_catalis = consumo_resina * 0.03;

  const n_cam_vals = segs_livres.map(r => r.n_cam);
  const cam_min = n_cam_vals.length ? Math.min(...n_cam_vals) : 0;
  const cam_max = n_cam_vals.length ? Math.max(...n_cam_vals) : 0;

  return {
    Vf, Vm, E1, E2, n12, n21, G12, dens, n_helices, conicidade_mm,
    flecha_total, flecha_pct, flecha_ok, flecha_limite: flecha_lim,
    CS_minimo, todos_ok,
    peso_total, consumo_fibra, consumo_resina, consumo_catalis,
    cam_min, cam_max,
    segmentos: resultados,
    params: dados,
  };
}
