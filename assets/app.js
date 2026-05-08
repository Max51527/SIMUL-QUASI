/* =============================================================================
 * SIMUL-QUASI — Contrôleur UI
 * =========================================================================== */

(function () {
  "use strict";

  const fmtEUR = new Intl.NumberFormat("fr-FR", {
    style: "currency", currency: "EUR", maximumFractionDigits: 0,
  });
  const fmtPct = (n) => (n * 100).toFixed(2) + " %";
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);
  const num = (id) => parseFloat(document.getElementById(id).value) || 0;
  const val = (id) => document.getElementById(id).value;
  const checked = (id) => document.getElementById(id).checked;

  /* -------------------- Onglets -------------------- */
  function setupTabs() {
    $$(".tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.dataset.target;
        $$(".tab").forEach((t) => t.classList.remove("active"));
        $$(".panel").forEach((p) => p.classList.remove("active"));
        tab.classList.add("active");
        document.getElementById(target).classList.add("active");
      });
    });
  }

  /* -------------------- Banner meta -------------------- */
  function renderBanner() {
    $("#meta-annee").textContent = PARAMS.meta.annee;
    $("#meta-pass").textContent = fmtEUR.format(PARAMS.PASS);
    $("#meta-smic").textContent = fmtEUR.format(PARAMS.SMIC_ANNUEL_BRUT);
    $("#meta-maj").textContent = PARAMS.meta.derniereMaj;
  }

  /* -------------------- Profil & comparateur -------------------- */
  function readProfil() {
    return {
      statut: val("statut"),
      resultatAvantRemu: num("resultat"),
      parts: num("parts") || 1,
      autresRevenus: num("autresRevenus"),
      capitauxPropres: num("capitauxPropres"),
      eligibleISReduit: checked("isReduit"),
      partSalaire: num("partSalaire") / 100,
      optionBareme: checked("optionBareme"),
      effectif: num("effectif"),
      age: num("age"),
      anneesActivite: num("anneesActivite"),
      dispositifsEnPlace: [
        ...(checked("hasInteressement") ? ["interessement"] : []),
        ...(checked("hasParticipation") ? ["participation"] : []),
        ...(checked("hasPEE") ? ["pee"] : []),
        ...(checked("hasPERCOL") ? ["percol"] : []),
      ],
    };
  }

  function renderComparateur(profil) {
    const scenarios = CALC.comparateurRemuneration(profil, PARAMS);
    const container = $("#scenarios-grid");
    container.innerHTML = "";

    const labels = {
      tout_salaire: { titre: "100% Salaire / Rémunération", emoji: "S" },
      tout_dividende: { titre: "100% Dividendes (rémun. nulle)", emoji: "D" },
      smic_plus_div: { titre: "SMIC + Dividendes", emoji: "M" },
      mix: { titre: `Mix paramétré (${(profil.partSalaire*100).toFixed(0)}% salaire)`, emoji: "X" },
    };

    Object.entries(scenarios).forEach(([key, s]) => {
      const card = document.createElement("div");
      card.className = "scenario-card";
      card.innerHTML = `
        <div class="scenario-header">
          <span class="scenario-tag">${labels[key].emoji}</span>
          <h3>${labels[key].titre}</h3>
        </div>
        <div class="scenario-body">
          <div class="row"><span>Rémunération versée</span><strong>${fmtEUR.format(s.brutOuRemu)}</strong></div>
          <div class="row"><span>Dividendes distribués</span><strong>${fmtEUR.format(s.distribution)}</strong></div>
          <div class="row"><span>Coût total entreprise</span><strong>${fmtEUR.format(s.coutEntreprise)}</strong></div>
          <div class="row"><span>Charges sociales</span><strong>${fmtEUR.format(s.chargesSociales)}</strong></div>
          <div class="row"><span>IS payé</span><strong>${fmtEUR.format(s.isPaye)}</strong></div>
          <div class="row"><span>IR (rémunération)</span><strong>${fmtEUR.format(s.irSalaire)}</strong></div>
          <div class="row"><span>PFU/charges dividendes</span><strong>${fmtEUR.format(s.dividendes.total + (s.dividendes.chargesTNS||0))}</strong></div>
          <div class="row total"><span>Total impôts & taxes</span><strong>${fmtEUR.format(s.totalImpotsTaxes)}</strong></div>
          <div class="row total green"><span>Net en poche dirigeant</span><strong>${fmtEUR.format(s.netEnPoche)}</strong></div>
          <div class="row"><span>Trésorerie restante en société</span><strong>${fmtEUR.format(s.tresorerieRestante)}</strong></div>
          <div class="bar"><div class="bar-fill" style="width:${Math.min(100, Math.max(0, s.efficaciteFiscale*100)).toFixed(0)}%"></div></div>
          <div class="bar-label">Efficacité fiscale : ${fmtPct(s.efficaciteFiscale)}</div>
        </div>`;
      container.appendChild(card);
    });

    return scenarios;
  }

  /* -------------------- Épargne salariale -------------------- */
  function renderEpargne(profil) {
    const input = {
      remunerationBrute: num("esBrut") || profil.resultatAvantRemu * 0.3,
      effectif: profil.effectif,
      hasInteressement: profil.dispositifsEnPlace.includes("interessement"),
      hasParticipation: profil.dispositifsEnPlace.includes("participation"),
      hasPEE: profil.dispositifsEnPlace.includes("pee"),
      hasPERCOL: profil.dispositifsEnPlace.includes("percol"),
      masseSalarialeBrute: num("masseSalariale"),
      beneficeNet: num("beneficeNetES"),
      capitauxPropres: profil.capitauxPropres,
      valeurAjoutee: num("valeurAjoutee"),
      salaires: num("salairesES"),
    };
    const e = CALC.epargneSalarialeMax(input, PARAMS);
    const c = $("#epargne-result");
    c.innerHTML = `
      <div class="es-grid">
        <div class="es-card"><h4>Intéressement</h4><p class="big">${fmtEUR.format(e.interessement.max)}</p><small>Forfait social ${fmtPct(e.interessement.forfaitSocial)}</small></div>
        <div class="es-card"><h4>Participation</h4><p class="big">${fmtEUR.format(e.participation.max)}</p><small>RSP légale</small></div>
        <div class="es-card"><h4>PEE — Abondement</h4><p class="big">${fmtEUR.format(e.pee.abondement)}</p><small>Versement vol. : ${fmtEUR.format(e.pee.versementVolontaire)}</small></div>
        <div class="es-card"><h4>PERCOL — Abondement</h4><p class="big">${fmtEUR.format(e.percol.abondement)}</p><small>Versement vol. : ${fmtEUR.format(e.percol.versementVolontaire)}</small></div>
        <div class="es-card highlight"><h4>Total distribuable</h4><p class="big">${fmtEUR.format(e.totalDistribuable)}</p><small>Économie charges patronales estimée : ${fmtEUR.format(e.gainSocialEstime)}</small></div>
      </div>
      <div class="info-box">
        <strong>Cas de déblocage anticipé du PEE :</strong>
        <ul>${PARAMS.EPARGNE_SALARIALE.PEE.cas_deblocage_anticipes.map(c => `<li>${c}</li>`).join("")}</ul>
      </div>`;
    return e;
  }

  /* -------------------- PER -------------------- */
  function renderPER() {
    const revenuPro = num("perRevenuPro");
    const tmi = num("perTMI") / 100;
    const versement = num("perVersement");
    const plafond = CALC.plafondPER(revenuPro, PARAMS);
    const gain = CALC.gainPER(Math.min(versement, plafond), tmi, PARAMS);
    $("#per-result").innerHTML = `
      <div class="es-grid">
        <div class="es-card"><h4>Plafond PER calculé</h4><p class="big">${fmtEUR.format(plafond)}</p></div>
        <div class="es-card"><h4>Versement retenu</h4><p class="big">${fmtEUR.format(gain.versement)}</p></div>
        <div class="es-card"><h4>Économie d'IR</h4><p class="big green">${fmtEUR.format(gain.economieIR)}</p></div>
        <div class="es-card"><h4>Coût net effectif</h4><p class="big">${fmtEUR.format(gain.coutNet)}</p></div>
      </div>
      <div class="info-box">Le PER se déduit du revenu net global, à l'entrée. À la sortie, le capital est imposé à l'IR (sauf option PFU pour les versements déductibles, plus-values en PFU). Reportable 3 ans, mutualisable couple.</div>`;
  }

  /* -------------------- Avantages -------------------- */
  function renderAvantages() {
    const valVeh = num("vehValeur");
    const ancien = checked("vehAncien");
    const carb = checked("vehCarb");
    const elec = checked("vehElec");
    const veh = CALC.avantageVehicule(valVeh, ancien, carb, elec, PARAMS);

    const tr = CALC.titresRestaurant(num("trJours"), num("trValeur"), num("trPart")/100, PARAMS);

    $("#avantages-result").innerHTML = `
      <div class="es-grid">
        <div class="es-card"><h4>Véhicule fonction (AEN)</h4><p class="big">${fmtEUR.format(veh.avantageAnnuel)}/an</p><small>Taux ${(veh.tauxApplique*100).toFixed(1)}%</small></div>
        <div class="es-card"><h4>Titres restaurant</h4><p class="big">${fmtEUR.format(tr.totalExonereAnnuel)}/an</p><small>Part employeur exonérée : ${fmtEUR.format(tr.partEmployeurExoneree)}/jour</small></div>
        <div class="es-card"><h4>CESU préfinancé</h4><p class="big">${fmtEUR.format(PARAMS.AVANTAGES.CESU_prefinance.plafond_exoneration_an)}/an</p><small>Plafond exo / bénéficiaire</small></div>
        <div class="es-card"><h4>Chèques cadeaux / culture</h4><p class="big">${fmtEUR.format(PARAMS.PMSS * PARAMS.AVANTAGES.cheques_cadeaux_culture.plafond_evt_pct_PMSS)}</p><small>Par événement (5% PMSS)</small></div>
      </div>
      <div class="info-box">
        Articles 83 (retraite supplémentaire collective) et prévoyance lourde sont déductibles dans certaines limites — à compléter en fonction du contrat existant.
      </div>`;
  }

  /* -------------------- Holding -------------------- */
  function renderHolding() {
    const div = num("holdDiv");
    const integration = checked("holdIntegration");
    const r = CALC.regimeMereFille(div, PARAMS, integration);

    const cession = num("acPrix");
    const pv = num("acPV");
    const a = CALC.apportCession(cession, pv, PARAMS);

    const valTitres = num("dutreilValeur");
    const d = CALC.dutreil(valTitres, 0.75, PARAMS);

    $("#holding-result").innerHTML = `
      <h3>Régime mère-fille / intégration</h3>
      <div class="es-grid">
        <div class="es-card"><h4>Dividendes remontés</h4><p class="big">${fmtEUR.format(r.dividendesRemontes)}</p></div>
        <div class="es-card"><h4>Quote-part imposable</h4><p class="big">${fmtPct(r.quotePart)}</p></div>
        <div class="es-card"><h4>IS holding</h4><p class="big">${fmtEUR.format(r.isHolding)}</p><small>Taux effectif ${fmtPct(r.tauxEffectif)}</small></div>
        <div class="es-card highlight"><h4>Net remonté holding</h4><p class="big green">${fmtEUR.format(r.netRemonte)}</p></div>
      </div>
      <h3>Apport-cession 150-0 B ter</h3>
      <div class="es-grid">
        <div class="es-card"><h4>Plus-value en report</h4><p class="big">${fmtEUR.format(a.plusValueLatente)}</p></div>
        <div class="es-card"><h4>Imposition reportée</h4><p class="big green">${fmtEUR.format(a.reportTotal)}</p><small>IR ${fmtEUR.format(a.reportIR)} + PS ${fmtEUR.format(a.reportPS)}</small></div>
        <div class="es-card"><h4>Réinvestissement obligatoire si cession <3 ans</h4><p class="big">${fmtEUR.format(a.reinvestObligatoireSi3ans)}</p><small>Délai ${a.delaiReinvestMois} mois — 60% du prix</small></div>
      </div>
      <h3>Pacte Dutreil — transmission</h3>
      <div class="es-grid">
        <div class="es-card"><h4>Valeur transmise</h4><p class="big">${fmtEUR.format(d.valeurTitres)}</p></div>
        <div class="es-card"><h4>Abattement 75% DMTG</h4><p class="big green">${fmtEUR.format(d.abattement)}</p></div>
        <div class="es-card"><h4>Base taxable</h4><p class="big">${fmtEUR.format(d.baseTaxable)}</p></div>
      </div>
      <div class="info-box">
        <strong>Changement de structure :</strong> les bascules SARL→SAS, EI→société, ou apport en holding se réalisent à fiscalité maîtrisée
        (régime de faveur 210 A/B, apport-cession, sursis d'imposition). Un audit pré-opération est indispensable pour calibrer
        l'effet sur le résultat distribuable, la rémunération et les engagements collectifs (Dutreil, droits d'enregistrement).
      </div>`;
  }

  /* -------------------- Pistes -------------------- */
  function renderInsights(profil, scenarios, epargne) {
    const out = INSIGHTS.generer(profil, scenarios, epargne, PARAMS);
    const c = $("#insights-list");
    c.innerHTML = "";
    out.forEach(i => {
      const div = document.createElement("div");
      div.className = `insight insight-${i.niveau}`;
      div.innerHTML = `
        <div class="insight-head">
          <span class="insight-cat">${i.categorie}</span>
          <span class="insight-niveau">${i.niveau}</span>
        </div>
        <h4>${i.titre}</h4>
        <p>${i.message}</p>
        ${i.action ? `<p class="insight-action">→ ${i.action}</p>` : ""}`;
      c.appendChild(div);
    });
  }

  /* -------------------- Recompute global -------------------- */
  function recompute() {
    const profil = readProfil();
    const scenarios = renderComparateur(profil);
    const epargne = renderEpargne(profil);
    renderPER();
    renderAvantages();
    renderHolding();
    renderInsights(profil, scenarios, epargne);
  }

  /* -------------------- Init -------------------- */
  document.addEventListener("DOMContentLoaded", () => {
    setupTabs();
    renderBanner();
    // Bind tous les inputs au recalcul
    $$("input, select").forEach(el => {
      el.addEventListener("input", recompute);
      el.addEventListener("change", recompute);
    });
    // Slider partSalaire : afficher la valeur
    const sliderPS = $("#partSalaire");
    const sliderLabel = $("#partSalaireLabel");
    const updateSlider = () => sliderLabel.textContent = sliderPS.value + " %";
    sliderPS.addEventListener("input", updateSlider);
    updateSlider();
    recompute();
  });
})();
