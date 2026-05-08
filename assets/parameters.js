/* =============================================================================
 * SIMUL-QUASI — Paramètres fiscaux et sociaux
 * -----------------------------------------------------------------------------
 *  POINT UNIQUE DE MISE À JOUR ANNUELLE.
 *  Pour mettre à jour le logiciel, il suffit de modifier ce fichier.
 *
 *  Sources de référence à reconsulter chaque année :
 *   - PASS / SMIC                     : urssaf.fr, legifrance, JO
 *   - Barème IR & PFU                 : impots.gouv.fr, BOFIP
 *   - IS & taux PME                   : impots.gouv.fr (BOI-IS-LIQ)
 *   - Charges sociales TNS/SSI        : secu-independants.fr / urssaf.fr
 *   - Charges salariales/patronales   : urssaf.fr (taux par tranche)
 *   - Épargne salariale               : code du travail L.3312 et s. / DGT
 *   - PER & Madelin                   : BOFIP-IR-RICI
 *   - Apport-cession 150-0 B ter      : BOFIP-RPPM-PVBMI
 *   - Régime mère-fille / intégration : BOFIP-IS-BASE-10
 *
 *  Toutes les valeurs sont en EUR sauf mention. Année de référence : 2026.
 * =========================================================================== */

const PARAMS = {
  meta: {
    annee: 2026,
    derniereMaj: "2026-05-08",
    avertissement:
      "Simulateur indicatif. Les résultats ne constituent pas un conseil fiscal, social ou patrimonial. " +
      "Consultez un expert-comptable / avocat fiscaliste avant toute décision.",
  },

  // -------------------- Plafonds de base --------------------
  PASS: 47100,                // Plafond Annuel Sécurité Sociale 2026 (à confirmer décret)
  PMSS: 3925,                 // Plafond Mensuel SS = PASS/12
  SMIC_HORAIRE_BRUT: 11.88,   // À actualiser au 1er janvier
  SMIC_MENSUEL_BRUT: 1801.80, // 35h * 52/12 ≈ 151.67h
  SMIC_ANNUEL_BRUT: 21622,

  // -------------------- Impôt sur le revenu (barème progressif) --------------
  // Barème applicable aux revenus 2025, déclarés en 2026.
  IR_BAREME: [
    { jusqua: 11497,   taux: 0.00 },
    { jusqua: 29315,   taux: 0.11 },
    { jusqua: 83823,   taux: 0.30 },
    { jusqua: 180294,  taux: 0.41 },
    { jusqua: Infinity, taux: 0.45 },
  ],
  IR_DECOTE_SEUIL_CELIB: 1964,
  IR_DECOTE_SEUIL_COUPLE: 3248,
  IR_DECOTE_PLAFOND_CELIB: 889,
  IR_DECOTE_PLAFOND_COUPLE: 1470,
  ABATTEMENT_10_SALAIRES_MIN: 504,
  ABATTEMENT_10_SALAIRES_MAX: 14426,
  ABATTEMENT_40_DIVIDENDES: 0.40, // si option barème progressif

  // -------------------- Prélèvements sociaux & PFU --------------
  PFU_TOTAL: 0.30,            // 12.8% IR + 17.2% PS
  PFU_IR: 0.128,
  PFU_PS: 0.172,
  CSG_CRDS_REVENUS_CAPITAUX: 0.172,
  CSG_DEDUCTIBLE_DIVIDENDES_BAREME: 0.068,

  // CSG/CRDS sur revenus d'activité (salaires)
  CSG_CRDS_SALAIRES_TOTAL: 0.097,    // 9.2% CSG + 0.5% CRDS
  CSG_DEDUCTIBLE_SALAIRES: 0.068,

  // -------------------- Impôt sur les sociétés --------------
  IS_TAUX_REDUIT: 0.15,       // jusqu'à 42 500 € de bénéfice (PME éligibles)
  IS_PLAFOND_TAUX_REDUIT: 42500,
  IS_TAUX_NORMAL: 0.25,
  IS_PME_CA_PLAFOND: 10000000,// CA < 10 M€ pour bénéficier du taux réduit
  IS_PME_CAPITAL_LIBERE: true,// Capital libéré + détention 75% pers. physiques

  // -------------------- Charges sociales — Assimilé salarié --------------
  // Approximation taux global appliqué au salaire brut.
  // Pour un calcul fin il faudrait détailler chaque cotisation par tranche.
  ASSIMILE_SALARIE: {
    // Cotisations PATRONALES (~42% du brut, hors réductions)
    patronal_global: 0.42,
    // Cotisations SALARIALES (~22% du brut)
    salarial_global: 0.22,
    // Réduction générale (ex-Fillon) sur bas salaires (jusqu'à 1.6 SMIC) — non appliquée aux dirigeants assimilés non éligibles
    reduction_generale_eligible: false,
    // Pas d'assurance chômage pour le mandataire social
    chomage_inclus: false,
  },

  // -------------------- Charges sociales — TNS (SSI) --------------
  // Taux global approximatif appliqué à la rémunération nette TNS.
  // En réalité barème par cotisation : maladie, retraite base, retraite complémentaire, allocations familiales, CSG/CRDS...
  TNS: {
    // Sur rémunération
    taux_global_remuneration: 0.45,    // ≈ 40-46% selon revenu et activité
    cotisation_minimale: 1200,         // forfait minimum approximatif (maladie + retraite)
    csg_crds: 0.097,
    // Dividendes >10% (capitaux propres + comptes courants + primes émission) soumis à charges sociales TNS (gérant maj. SARL)
    dividendes_seuil_10pc: true,
    dividendes_taux_charges: 0.45,     // appliqué à la fraction excédentaire
  },

  // -------------------- Épargne salariale --------------
  EPARGNE_SALARIALE: {
    // Intéressement
    interessement: {
      plafond_individuel_pct_PASS: 0.75,    // 75% PASS / bénéficiaire / an
      plafond_global_pct_MS: 0.20,          // 20% masse salariale brute
      forfait_social_moins_250: 0.00,       // Loi PACTE : 0% < 250 salariés
      forfait_social_250_plus: 0.20,
    },
    // Participation (RSP - réserve spéciale)
    participation: {
      // Formule légale : RSP = 1/2 × (B - 5%C) × S/VA
      obligatoire_seuil_salaries: 50,
      plafond_individuel_pct_PASS: 0.75,    // 75% PASS / bénéficiaire / an
      forfait_social_moins_50: 0.00,
      forfait_social_50_plus: 0.20,
    },
    // PEE (Plan d'Épargne Entreprise)
    PEE: {
      versement_volontaire_plafond_pct_remu: 0.25,  // 25% rémunération annuelle brute
      abondement_plafond_pct_PASS: 0.08,            // 8% PASS = 3 768 €
      abondement_plafond_absolu: 3768,
      majoration_actions_employeur_pct: 0.80,       // +80% si actionnariat employeur (plafond +80% = 14.4% PASS)
      blocage_ans: 5,
      cas_deblocage_anticipes: [
        "mariage / PACS",
        "naissance / adoption 3e enfant",
        "divorce / séparation / dissolution PACS avec garde",
        "invalidité (titulaire, conjoint, enfants)",
        "décès du salarié ou conjoint",
        "rupture du contrat de travail / fin de mandat",
        "création / reprise d'entreprise",
        "acquisition résidence principale",
        "surendettement",
        "violences conjugales",
        "rénovation énergétique résidence principale (depuis 2024)",
        "véhicule propre (depuis 2024)",
        "aidant familial (depuis 2024)",
      ],
    },
    // PERCOL / PERECO (Plan Épargne Retraite Collectif)
    PERCOL: {
      versement_volontaire_plafond_pct_remu: 0.25,
      abondement_plafond_pct_PASS: 0.16,            // 16% PASS = 7 536 €
      abondement_plafond_absolu: 7536,
      forfait_social_taux_reduit_FCPE: 0.16,        // 16% si ≥10% titres PME/ETI
      sortie_capital_ou_rente: true,
    },
    // Conditions d'éligibilité du dirigeant
    eligibilite_dirigeant: {
      seuil_min_salaries: 1,    // au moins 1 salarié (hors dirigeant) requis pour PEE/PERCOL/Intéressement/Participation
      seuil_max_salaries: 250,  // ≤ 250 salariés pour que le dirigeant en bénéficie
      statuts_eligibles: ["President SAS", "DG SAS", "Gerant SARL", "Gerant EURL", "EI"],
    },
  },

  // -------------------- Plan Épargne Retraite (PER) --------------
  PER: {
    // PER individuel — déduction du revenu net global
    plafond_pct_revenu_pro: 0.10,
    plafond_revenu_pro_max_PASS: 8,           // 10% × (revenu pro plafonné à 8 PASS)
    plafond_minimum_PASS: 0.10,                // 10% PASS plancher
    report_disponible_3_ans: true,
    mutualisation_couple: true,
    // Madelin (PER assimilé pour TNS) — supplément sur fraction > 1 PASS
    madelin_supplement_taux: 0.15,
    madelin_supplement_seuil_PASS: 1,
  },

  // -------------------- Avantages en nature & accessoires --------------
  AVANTAGES: {
    titres_restaurant: {
      valeur_max_exoneree_jour: 7.18,         // contribution patronale max exonérée
      taux_part_employeur_min: 0.50,          // 50% à 60%
      taux_part_employeur_max: 0.60,
      jours_ouvres_an: 220,
    },
    CESU_prefinance: {
      plafond_exoneration_an: 2540,           // par bénéficiaire
    },
    cheques_cadeaux_culture: {
      plafond_evt_pct_PMSS: 0.05,             // 5% PMSS par événement (URSSAF tolérance)
    },
    vehicule_fonction: {
      // Forfait avantage en nature : valeur achat × % selon ancienneté & carburant inclus
      neuf_sans_carburant: 0.09,              // 9% TTC/an
      neuf_avec_carburant: 0.12,
      ancien_sans_carburant: 0.06,            // > 5 ans
      ancien_avec_carburant: 0.09,
      vehicule_electrique_abattement: 0.50,   // 50% jusqu'à 2027 (à reconfirmer)
      vehicule_electrique_plafond_abattement: 2000, // par an
    },
    NDF: {
      forfait_repas_2026: 21.10,              // limite exonération repas hors domicile
      indemnite_km_baremes_disponible: true,  // barème kilométrique impots.gouv
    },
    mutuelle_obligatoire: {
      part_employeur_min: 0.50,
    },
  },

  // -------------------- Stock options / Actions gratuites / BSPCE --------------
  STOCK_PLANS: {
    AGA: {
      duree_acquisition_min_mois: 12,
      duree_conservation_min_mois: 0,         // depuis Macron 2015 / loi PACTE
      regime_fiscal_gain_acq_jusqua_300k: "PFU 30% + abattement 50% IR",
      regime_fiscal_gain_acq_au_dela: "Salaire (TMI + PS 9.7%)",
      contribution_specifique_employeur: 0.20, // sur valeur des AGA (plafond)
      plafond_50pct_PASS_par_salarie: 0.5,
    },
    BSPCE: {
      eligibilite_societe: "JEI ou société < 15 ans, < 150M€ valorisation, capital détenu ≥ 25% par personnes physiques",
      regime_fiscal_si_3ans: "PFU 30% (12.8% IR + 17.2% PS)",
      regime_fiscal_si_moins_3ans: "30% IR + 17.2% PS",
    },
    Stock_Options: {
      ancien_regime_post_2012: "salaire + PS",
    },
  },

  // -------------------- Holding & restructurations --------------
  HOLDING: {
    regime_mere_fille: {
      seuil_detention: 0.05,                  // 5%
      duree_conservation_min_mois: 24,
      quote_part_frais_charges: 0.05,         // 5% des dividendes réintégrés
      taux_effectif_dividendes_filiale: 0.0125, // 5% × 25% IS
    },
    integration_fiscale: {
      seuil_detention: 0.95,
      duree_option_ans: 5,
      neutralisation_dividendes_intra: true,
      quote_part_integration: 0.01,           // 1% au lieu de 5% sur dividendes intragroupe
    },
    apport_cession_150_0_B_ter: {
      report_imposition: true,
      conditions_holding_controlee: "Holding contrôlée par l'apporteur",
      reinvestissement_obligatoire_si_cession_3ans: 0.60, // 60% du produit de cession
      delai_reinvestissement_mois: 24,
      activites_eligibles: [
        "Activité économique opérationnelle",
        "Acquisition contrôle société opérationnelle",
        "Souscription FCPR/FPCI/SLP/SCR éligibles",
      ],
    },
    pacte_dutreil: {
      abattement_dmtg: 0.75,                  // 75% sur transmission titres
      duree_engagement_collectif_ans: 2,
      duree_engagement_individuel_ans: 4,
      seuil_engagement_societe_cotee: 0.20,
      seuil_engagement_societe_non_cotee: 0.17,
    },
    OBO: {
      description: "Owner Buy Out — vente à soi-même via holding",
      avantages: ["Cash-out personnel", "Effet de levier", "Préparation transmission"],
      vigilance_abus_de_droit: true,
    },
  },

  // -------------------- Cotisations forfaitaires & seuils sociaux --------------
  SEUILS_SOCIAUX: {
    franchise_cotisations_TNS_debut_activite: true,
    micro_entrepreneur_plafond_BIC_vente: 188700,
    micro_entrepreneur_plafond_BIC_service: 77700,
    micro_entrepreneur_plafond_BNC: 77700,
  },

  // Petites constantes utiles
  CONST: {
    quotient_familial_plafond_demi_part: 1791, // plafonnement avantage QF par 1/2 part
  },
};

if (typeof module !== "undefined") module.exports = PARAMS;
