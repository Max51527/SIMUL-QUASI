/* =============================================================================
 * SIMUL-QUASI — Moteur de calcul
 * -----------------------------------------------------------------------------
 *  Toutes les fonctions sont pures : (input, PARAMS) -> output.
 *  Précision indicative : ces calculs visent l'ordre de grandeur pour orienter
 *  la décision. Pour un chiffrage définitif, s'appuyer sur l'expert-comptable.
 * =========================================================================== */

const CALC = (function () {
  "use strict";

  /* -------------------- Utilitaires -------------------- */
  const eur = (n) => Math.round(n || 0);
  const pct = (n) => (n * 100).toFixed(2) + "%";
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  /* -------------------- Impôt sur le revenu -------------------- */
  function calculIR(revenuNetImposable, parts = 1, P) {
    if (revenuNetImposable <= 0) return 0;
    const quotient = revenuNetImposable / parts;
    let impot = 0;
    let prevSeuil = 0;
    for (const tranche of P.IR_BAREME) {
      if (quotient > tranche.jusqua) {
        impot += (tranche.jusqua - prevSeuil) * tranche.taux;
        prevSeuil = tranche.jusqua;
      } else {
        impot += (quotient - prevSeuil) * tranche.taux;
        break;
      }
    }
    impot *= parts;

    // Décote (célibataire)
    if (parts === 1 && impot < P.IR_DECOTE_SEUIL_CELIB) {
      const decote = Math.max(0, P.IR_DECOTE_PLAFOND_CELIB - impot * 0.4525);
      impot = Math.max(0, impot - decote);
    } else if (parts >= 2 && impot < P.IR_DECOTE_SEUIL_COUPLE) {
      const decote = Math.max(0, P.IR_DECOTE_PLAFOND_COUPLE - impot * 0.4525);
      impot = Math.max(0, impot - decote);
    }
    return Math.max(0, impot);
  }

  function tauxMarginalIR(revenuNetImposable, parts, P) {
    const quotient = revenuNetImposable / parts;
    for (const tranche of P.IR_BAREME) {
      if (quotient <= tranche.jusqua) return tranche.taux;
    }
    return 0.45;
  }

  /* -------------------- IS -------------------- */
  function calculIS(benefice, P, eligibleTauxReduit = true) {
    if (benefice <= 0) return 0;
    if (!eligibleTauxReduit) return benefice * P.IS_TAUX_NORMAL;
    const baseReduite = Math.min(benefice, P.IS_PLAFOND_TAUX_REDUIT);
    const baseNormale = Math.max(0, benefice - P.IS_PLAFOND_TAUX_REDUIT);
    return baseReduite * P.IS_TAUX_REDUIT + baseNormale * P.IS_TAUX_NORMAL;
  }

  /* -------------------- Salaire — Assimilé salarié -------------------- */
  function remunerationAssimile(brutAnnuel, P) {
    const cotPatronales = brutAnnuel * P.ASSIMILE_SALARIE.patronal_global;
    const cotSalariales = brutAnnuel * P.ASSIMILE_SALARIE.salarial_global;
    const csgNonDeductible = brutAnnuel * 0.98 * (P.CSG_CRDS_SALAIRES_TOTAL - P.CSG_DEDUCTIBLE_SALAIRES);
    const netImposable = brutAnnuel - cotSalariales + csgNonDeductible; // approximation
    const abattement10 = clamp(netImposable * 0.10, P.ABATTEMENT_10_SALAIRES_MIN, P.ABATTEMENT_10_SALAIRES_MAX);
    const netApresAbat = Math.max(0, netImposable - abattement10);
    const coutEmployeur = brutAnnuel + cotPatronales;
    const netVerse = brutAnnuel - cotSalariales;
    return {
      brut: brutAnnuel,
      cotPatronales,
      cotSalariales,
      coutEmployeur,
      netVerse,
      netImposable,
      abattement10,
      netApresAbat,
    };
  }

  /* -------------------- Salaire — TNS -------------------- */
  function remunerationTNS(remunerationNetteCible, P) {
    // Itération inverse simple : la rémunération versée représente la base de charges.
    // En SARL gérance majoritaire, l'assiette = rémunération nette professionnelle + cotisations obligatoires.
    // Approximation : charges = taux × rémunération nette (approche pédagogique).
    const charges = Math.max(P.TNS.cotisation_minimale, remunerationNetteCible * P.TNS.taux_global_remuneration);
    const csg = remunerationNetteCible * P.TNS.csg_crds;
    const coutEntreprise = remunerationNetteCible + charges;
    const netImposable = remunerationNetteCible + (csg * 0.30); // CSG non déductible ≈ 2.9%
    return {
      remunerationVersee: remunerationNetteCible,
      charges,
      csgCrds: csg,
      coutEntreprise,
      netImposable,
    };
  }

  /* -------------------- Dividendes -------------------- */
  function dividendesPFU(distribution, P) {
    return {
      distribution,
      ir: distribution * P.PFU_IR,
      ps: distribution * P.PFU_PS,
      total: distribution * P.PFU_TOTAL,
      net: distribution * (1 - P.PFU_TOTAL),
    };
  }

  function dividendesBareme(distribution, autresRevenus, parts, P) {
    const baseImposable = distribution * (1 - P.ABATTEMENT_40_DIVIDENDES);
    const csgDeductible = distribution * P.CSG_DEDUCTIBLE_DIVIDENDES_BAREME;
    const baseNette = baseImposable - csgDeductible;
    const irSans = calculIR(autresRevenus, parts, P);
    const irAvec = calculIR(autresRevenus + baseNette, parts, P);
    const ir = Math.max(0, irAvec - irSans);
    const ps = distribution * P.PFU_PS;
    return {
      distribution,
      baseImposable: baseNette,
      ir,
      ps,
      total: ir + ps,
      net: distribution - ir - ps,
    };
  }

  function dividendesTNSGerantMaj(distribution, capitauxPropres, P) {
    // Fraction excédant 10% des capitaux propres = soumise aux cotisations TNS
    const seuil = capitauxPropres * 0.10;
    const fractionChargee = Math.max(0, distribution - seuil);
    const fractionPFU = Math.min(distribution, seuil);
    const charges = fractionChargee * P.TNS.dividendes_taux_charges;
    const pfu = dividendesPFU(fractionPFU, P);
    const irSurFractionChargee = fractionChargee * P.PFU_IR; // toujours IR sur cette fraction
    return {
      distribution,
      seuil10pc: seuil,
      fractionPFU,
      fractionTNS: fractionChargee,
      chargesTNS: charges,
      irPFU: pfu.ir + irSurFractionChargee,
      ps: pfu.ps,
      total: pfu.total + charges + irSurFractionChargee,
      net: distribution - (pfu.total + charges + irSurFractionChargee),
    };
  }

  /* -------------------- Comparateur Salaire vs Dividendes -------------------- */
  /**
   * input = {
   *   resultatAvantRemu : EUR (résultat de l'exercice avant rémunération du dirigeant)
   *   statut : "SAS" | "SARL_MAJ" | "SARL_MIN" | "EI"
   *   parts : nb parts fiscales
   *   autresRevenus : EUR (autres revenus du foyer)
   *   capitauxPropres : EUR (pour seuil 10% TNS)
   *   eligibleISReduit : bool
   *   strategie : "tout_salaire" | "tout_dividende" | "mix" | "smic_plus_div"
   *   partSalaire : 0..1 si mix
   * }
   */
  function comparateurRemuneration(input, P) {
    const {
      resultatAvantRemu,
      statut,
      parts = 1,
      autresRevenus = 0,
      capitauxPropres = 10000,
      eligibleISReduit = true,
      strategie = "mix",
      partSalaire = 0.5,
      optionBareme = false,
    } = input;

    const scenarios = {};

    // Stratégie 1 — 100% salaire
    {
      const brut = optimiseBrutPourEpuiserResultat(resultatAvantRemu, statut, P);
      scenarios.tout_salaire = computeScenario(brut, 0, statut, parts, autresRevenus, capitauxPropres, eligibleISReduit, optionBareme, P, resultatAvantRemu);
    }

    // Stratégie 2 — 100% dividendes (rémunération nulle = pas conseillé en SARL/SAS, mais comparable)
    {
      scenarios.tout_dividende = computeScenario(0, resultatAvantRemu, statut, parts, autresRevenus, capitauxPropres, eligibleISReduit, optionBareme, P, resultatAvantRemu);
    }

    // Stratégie 3 — SMIC + dividendes (couverture sociale minimale)
    {
      const smic = P.SMIC_ANNUEL_BRUT;
      const coutSmic = statut === "SAS" || statut === "SARL_MIN"
        ? smic * (1 + P.ASSIMILE_SALARIE.patronal_global)
        : smic + smic * P.TNS.taux_global_remuneration;
      const reste = Math.max(0, resultatAvantRemu - coutSmic);
      scenarios.smic_plus_div = computeScenario(smic, reste, statut, parts, autresRevenus, capitauxPropres, eligibleISReduit, optionBareme, P, resultatAvantRemu);
    }

    // Stratégie 4 — Mix paramétrable
    {
      const brutCible = resultatAvantRemu * partSalaire;
      const coutBrut = statut === "SAS" || statut === "SARL_MIN"
        ? brutCible * (1 + P.ASSIMILE_SALARIE.patronal_global)
        : brutCible + brutCible * P.TNS.taux_global_remuneration;
      const reste = Math.max(0, resultatAvantRemu - coutBrut);
      scenarios.mix = computeScenario(brutCible, reste, statut, parts, autresRevenus, capitauxPropres, eligibleISReduit, optionBareme, P, resultatAvantRemu);
    }

    return scenarios;
  }

  function optimiseBrutPourEpuiserResultat(resultat, statut, P) {
    if (statut === "SAS" || statut === "SARL_MIN") {
      // brut + brut * patronal = resultat → brut = resultat / (1 + patronal)
      return resultat / (1 + P.ASSIMILE_SALARIE.patronal_global);
    } else if (statut === "SARL_MAJ" || statut === "EURL_TNS") {
      return resultat / (1 + P.TNS.taux_global_remuneration);
    } else {
      return resultat; // EI : pas de distinction
    }
  }

  function computeScenario(brutOuRemu, distributionVisee, statut, parts, autresRevenus, capitauxPropres, eligibleISReduit, optionBareme, P, resultatTotal) {
    let coutEntreprise = 0;
    let netImposablePerso = 0;
    let netVersePerso = 0;
    let chargesSociales = 0;
    let detail = {};

    if (statut === "SAS" || statut === "SARL_MIN") {
      const r = remunerationAssimile(brutOuRemu, P);
      coutEntreprise = r.coutEmployeur;
      netImposablePerso = r.netApresAbat;
      netVersePerso = r.netVerse;
      chargesSociales = r.cotPatronales + r.cotSalariales;
      detail.salaire = r;
    } else if (statut === "SARL_MAJ" || statut === "EURL_TNS") {
      const r = remunerationTNS(brutOuRemu, P);
      coutEntreprise = r.coutEntreprise;
      netImposablePerso = r.netImposable;
      netVersePerso = r.remunerationVersee;
      chargesSociales = r.charges + r.csgCrds;
      detail.tns = r;
    } else if (statut === "EI") {
      // EI à l'IR : tout le bénéfice est imposable au barème (pas d'IS), charges TNS
      const charges = brutOuRemu * P.TNS.taux_global_remuneration;
      coutEntreprise = brutOuRemu + charges;
      netImposablePerso = brutOuRemu;
      netVersePerso = brutOuRemu - charges;
      chargesSociales = charges;
      detail.ei = { remuneration: brutOuRemu, charges };
    }

    // Bénéfice imposable IS = résultat - coût rémunération
    const beneficeAvantIS = Math.max(0, resultatTotal - coutEntreprise);
    const isPaye = (statut === "EI") ? 0 : calculIS(beneficeAvantIS, P, eligibleISReduit);
    const beneficeApresIS = beneficeAvantIS - isPaye;
    const distributionEffective = Math.min(distributionVisee, beneficeApresIS);
    const tresorerieRestante = beneficeApresIS - distributionEffective;

    // Fiscalité dividendes
    let divResult = { distribution: 0, ir: 0, ps: 0, total: 0, net: 0, chargesTNS: 0 };
    if (distributionEffective > 0 && statut !== "EI") {
      if (statut === "SARL_MAJ") {
        divResult = dividendesTNSGerantMaj(distributionEffective, capitauxPropres, P);
      } else if (optionBareme) {
        divResult = dividendesBareme(distributionEffective, netImposablePerso + autresRevenus, parts, P);
      } else {
        divResult = dividendesPFU(distributionEffective, P);
      }
    }

    // IR sur revenus du dirigeant
    const irSalaire = calculIR(netImposablePerso + autresRevenus, parts, P) - calculIR(autresRevenus, parts, P);
    const tmi = tauxMarginalIR(netImposablePerso + autresRevenus, parts, P);

    const totalImpotsTaxes = isPaye + irSalaire + divResult.total + (divResult.chargesTNS || 0);
    const netEnPoche = netVersePerso - irSalaire + (divResult.net || 0);
    const efficaciteFiscale = resultatTotal > 0 ? netEnPoche / resultatTotal : 0;

    return {
      brutOuRemu,
      distribution: distributionEffective,
      coutEntreprise,
      chargesSociales,
      beneficeAvantIS,
      isPaye,
      beneficeApresIS,
      tresorerieRestante,
      irSalaire,
      tmi,
      dividendes: divResult,
      netImposablePerso,
      netVersePerso,
      totalImpotsTaxes,
      netEnPoche,
      efficaciteFiscale,
      detail,
    };
  }

  /* -------------------- Épargne salariale -------------------- */
  /**
   * Calcule l'enveloppe maximum d'épargne salariale du dirigeant.
   * Hypothèses : effectif éligible (≥1 salarié hors dirigeant, ≤250 salariés)
   *              accord d'intéressement / participation / PEE / PERCOL en place
   */
  function epargneSalarialeMax(input, P) {
    const {
      remunerationBrute,
      effectif = 1,
      hasInteressement = true,
      hasParticipation = false,
      hasPEE = true,
      hasPERCOL = true,
      masseSalarialeBrute = 0,
      beneficeNet = 0,
      capitauxPropres = 0,
      valeurAjoutee = 0,
      salaires = 0,
    } = input;

    const ES = P.EPARGNE_SALARIALE;

    // Intéressement
    let interessementMax = 0;
    if (hasInteressement && effectif >= 1) {
      const cap_individuel = ES.interessement.plafond_individuel_pct_PASS * P.PASS;
      const cap_collectif = masseSalarialeBrute * ES.interessement.plafond_global_pct_MS;
      interessementMax = Math.min(cap_individuel, cap_collectif);
    }

    // Participation (formule légale RSP)
    let participationLegale = 0;
    if (hasParticipation && capitauxPropres > 0 && valeurAjoutee > 0 && salaires > 0) {
      const B = beneficeNet;
      const C = capitauxPropres;
      const S = salaires;
      const VA = valeurAjoutee;
      const RSP = 0.5 * Math.max(0, B - 0.05 * C) * (S / VA);
      const part_dirigeant = (S > 0) ? RSP * (remunerationBrute / S) : 0;
      const cap_indiv = ES.participation.plafond_individuel_pct_PASS * P.PASS;
      participationLegale = Math.min(part_dirigeant, cap_indiv);
    }

    // PEE — versement volontaire + abondement
    let peeVersementMax = 0;
    let peeAbondementMax = 0;
    if (hasPEE) {
      peeVersementMax = remunerationBrute * ES.PEE.versement_volontaire_plafond_pct_remu;
      peeAbondementMax = Math.min(
        ES.PEE.abondement_plafond_pct_PASS * P.PASS,
        ES.PEE.abondement_plafond_absolu
      );
    }

    // PERCOL — versement volontaire + abondement
    let percolVersementMax = 0;
    let percolAbondementMax = 0;
    if (hasPERCOL) {
      percolVersementMax = remunerationBrute * ES.PERCOL.versement_volontaire_plafond_pct_remu;
      percolAbondementMax = Math.min(
        ES.PERCOL.abondement_plafond_pct_PASS * P.PASS,
        ES.PERCOL.abondement_plafond_absolu
      );
    }

    // Forfait social (pour l'entreprise)
    const forfaitSocialInteressement = effectif >= 250
      ? ES.interessement.forfait_social_250_plus
      : ES.interessement.forfait_social_moins_250;
    const forfaitSocialParticipation = effectif >= 50
      ? ES.participation.forfait_social_50_plus
      : ES.participation.forfait_social_moins_50;

    const totalDistribuable = interessementMax + participationLegale + peeAbondementMax + percolAbondementMax;
    const economieIRApprox = totalDistribuable * 0.30; // hypothèse TMI 30% (à raffiner)
    const economieChargesPatronales = (interessementMax + participationLegale + peeAbondementMax + percolAbondementMax)
      * P.ASSIMILE_SALARIE.patronal_global;

    return {
      interessement: { max: interessementMax, forfaitSocial: forfaitSocialInteressement },
      participation: { max: participationLegale, forfaitSocial: forfaitSocialParticipation },
      pee: { versementVolontaire: peeVersementMax, abondement: peeAbondementMax },
      percol: { versementVolontaire: percolVersementMax, abondement: percolAbondementMax },
      totalDistribuable,
      gainSocialEstime: economieChargesPatronales,
      economieIRApprox,
    };
  }

  /* -------------------- PER -------------------- */
  function plafondPER(revenuPro, P) {
    const plancher = P.PASS * P.PER.plafond_minimum_PASS;
    const plafondHaut = Math.min(revenuPro, P.PASS * P.PER.plafond_revenu_pro_max_PASS) * P.PER.plafond_pct_revenu_pro;
    return Math.max(plancher, plafondHaut);
  }

  function gainPER(versement, tmi, P) {
    return {
      versement,
      tmi,
      economieIR: versement * tmi,
      coutNet: versement * (1 - tmi),
    };
  }

  /* -------------------- Holding & restructurations -------------------- */
  function regimeMereFille(dividendesRemontes, P, integration = false) {
    const qpfc = integration ? P.HOLDING.integration_fiscale.quote_part_integration : P.HOLDING.regime_mere_fille.quote_part_frais_charges;
    const baseImposable = dividendesRemontes * qpfc;
    const isHolding = baseImposable * P.IS_TAUX_NORMAL;
    return {
      dividendesRemontes,
      quotePart: qpfc,
      baseImposable,
      isHolding,
      tauxEffectif: isHolding / dividendesRemontes,
      netRemonte: dividendesRemontes - isHolding,
    };
  }

  function apportCession(prixCession, plusValueLatente, P) {
    const reportIR = plusValueLatente * P.PFU_IR;
    const reportPS = plusValueLatente * P.PFU_PS;
    const reinvestObligatoireSi3ans = prixCession * P.HOLDING.apport_cession_150_0_B_ter.reinvestissement_obligatoire_si_cession_3ans;
    return {
      plusValueLatente,
      reportIR,
      reportPS,
      reportTotal: reportIR + reportPS,
      reinvestObligatoireSi3ans,
      delaiReinvestMois: P.HOLDING.apport_cession_150_0_B_ter.delai_reinvestissement_mois,
    };
  }

  function dutreil(valeurTitres, abattementTaux, P) {
    const abat = valeurTitres * P.HOLDING.pacte_dutreil.abattement_dmtg;
    const baseTaxable = valeurTitres - abat;
    return {
      valeurTitres,
      abattement: abat,
      baseTaxable,
      economieEstimeeAbat: abat * 0.20, // hypothèse marginale 20%
    };
  }

  /* -------------------- Avantages en nature -------------------- */
  function avantageVehicule(valeurAchat, ancien, carburantInclus, electrique, P) {
    const A = P.AVANTAGES.vehicule_fonction;
    let taux;
    if (ancien) taux = carburantInclus ? A.ancien_avec_carburant : A.ancien_sans_carburant;
    else taux = carburantInclus ? A.neuf_avec_carburant : A.neuf_sans_carburant;
    let aen = valeurAchat * taux;
    if (electrique) {
      const abat = Math.min(aen * A.vehicule_electrique_abattement, A.vehicule_electrique_plafond_abattement);
      aen -= abat;
    }
    return { tauxApplique: taux, avantageAnnuel: aen };
  }

  function titresRestaurant(joursTravailles, valeurFaciale, partEmployeur, P) {
    const T = P.AVANTAGES.titres_restaurant;
    const partEmp = Math.min(valeurFaciale * partEmployeur, T.valeur_max_exoneree_jour);
    const totalAnnuel = partEmp * joursTravailles;
    return { partEmployeurExoneree: partEmp, totalExonereAnnuel: totalAnnuel };
  }

  /* -------------------- API publique -------------------- */
  return {
    eur, pct, clamp,
    calculIR, tauxMarginalIR, calculIS,
    remunerationAssimile, remunerationTNS,
    dividendesPFU, dividendesBareme, dividendesTNSGerantMaj,
    comparateurRemuneration,
    epargneSalarialeMax,
    plafondPER, gainPER,
    regimeMereFille, apportCession, dutreil,
    avantageVehicule, titresRestaurant,
  };
})();
