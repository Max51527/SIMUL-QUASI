/* =============================================================================
 * SIMUL-QUASI — Moteur de pistes de réflexion
 * -----------------------------------------------------------------------------
 *  Émet des recommandations contextualisées en fonction du profil saisi.
 *  Format de sortie : { categorie, niveau, titre, message, action? }
 *  niveau : "info" | "opportunite" | "vigilance" | "alerte"
 * =========================================================================== */

const INSIGHTS = (function () {
  "use strict";

  function generer(profil, scenarios, epargne, P) {
    const out = [];
    const { statut, resultatAvantRemu, capitauxPropres, effectif, parts, autresRevenus, age, anneesActivite, dispositifsEnPlace } = profil;

    /* ---------- Avertissement général ---------- */
    out.push({
      categorie: "Cadre",
      niveau: "info",
      titre: "Outil indicatif",
      message: P.meta.avertissement,
    });

    /* ---------- Choix du statut ---------- */
    if (statut === "SARL_MAJ") {
      out.push({
        categorie: "Statut",
        niveau: "vigilance",
        titre: "Dividendes >10% capitaux propres soumis aux charges TNS",
        message: `Vos capitaux propres déclarés sont de ${fmt(capitauxPropres)} €. La fraction de dividendes au-delà de ${fmt(capitauxPropres * 0.10)} € (10%) supporte ~45% de cotisations TNS. Levier : renforcer les capitaux propres (mise en réserve, primes d'apport) pour relever le seuil non chargé.`,
        action: "Comparer avec une bascule en SAS si la stratégie est dividendes lourds."
      });
    }
    if (statut === "SAS" || statut === "SARL_MIN") {
      out.push({
        categorie: "Statut",
        niveau: "info",
        titre: "Régime assimilé salarié",
        message: "Couverture sociale alignée sur le régime général (sauf chômage). Aucun seuil 10% sur les dividendes : intégralement en PFU 30% (ou option barème si TMI faible)."
      });
    }
    if (statut === "EI") {
      out.push({
        categorie: "Statut",
        niveau: "opportunite",
        titre: "Option IS depuis 2022",
        message: "Vous pouvez opter pour l'IS (assimilation à EURL) afin de piloter la rémunération vs. dividendes et lisser l'imposition. Option irrévocable au bout de 5 ans : à ne pas activer sans simulation."
      });
    }

    /* ---------- Dividendes ---------- */
    const sceMix = scenarios?.mix;
    if (sceMix && sceMix.dividendes && sceMix.dividendes.distribution > 0) {
      // Option barème vs PFU
      if (sceMix.tmi <= 0.11) {
        out.push({
          categorie: "Fiscalité dividendes",
          niveau: "opportunite",
          titre: "Option barème probablement plus favorable que PFU",
          message: `Votre TMI est ${(sceMix.tmi*100).toFixed(0)}%. Avec l'abattement 40% et la CSG déductible, le barème peut surclasser le PFU (30%). À chiffrer précisément.`
        });
      }
    }

    /* ---------- Épargne salariale (cœur du module) ---------- */
    if (effectif < 1) {
      out.push({
        categorie: "Épargne salariale",
        niveau: "alerte",
        titre: "Aucun salarié — épargne salariale inaccessible",
        message: "Le dirigeant ne peut bénéficier de l'épargne salariale (intéressement, participation, PEE, PERCOL) que si l'entreprise compte au moins 1 salarié (hors dirigeant). Embauche d'un conjoint salarié ou d'un alternant : levier fréquent."
      });
    } else if (effectif <= 250) {
      out.push({
        categorie: "Épargne salariale",
        niveau: "opportunite",
        titre: "Effectif éligible : déployer le triptyque Intéressement + PEE + PERCOL",
        message: `Vous êtes dans la cible parfaite (1-250 salariés). Mettez en place : (1) accord d'intéressement (forfait social 0%), (2) PEE avec abondement jusqu'à ${fmt(P.EPARGNE_SALARIALE.PEE.abondement_plafond_absolu)} €/an, (3) PERCOL avec abondement jusqu'à ${fmt(P.EPARGNE_SALARIALE.PERCOL.abondement_plafond_absolu)} €/an. Le dirigeant en bénéficie comme tout salarié.`,
        action: "Modèle d'accord d'intéressement DGT à dupliquer (≤8 ans)."
      });
    }

    if (epargne && epargne.totalDistribuable > 0) {
      out.push({
        categorie: "Épargne salariale",
        niveau: "opportunite",
        titre: "Enveloppe maximum théorique calculée",
        message: `Cumul intéressement + participation + abondement PEE + abondement PERCOL = ${fmt(epargne.totalDistribuable)} €. Économie de charges patronales estimée : ${fmt(epargne.gainSocialEstime)} €. Sortie en franchise d'IR (sauf CSG/CRDS 9,7% à la sortie).`
      });
    }

    if (effectif < 50 && dispositifsEnPlace?.includes("participation")) {
      out.push({
        categorie: "Participation",
        niveau: "vigilance",
        titre: "Participation volontaire : forfait social 0%",
        message: "Vous êtes sous le seuil obligatoire de 50 salariés. Profitez du forfait social à 0% pour mettre en place une participation volontaire avec formule dérogatoire (plus généreuse que la formule légale)."
      });
    }
    if (effectif >= 50 && !dispositifsEnPlace?.includes("participation")) {
      out.push({
        categorie: "Participation",
        niveau: "alerte",
        titre: "Participation OBLIGATOIRE",
        message: "Effectif ≥ 50 salariés sur 5 années consécutives = participation obligatoire. Vérifier la mise en place de l'accord et le calcul RSP."
      });
    }

    /* ---------- PER ---------- */
    if (statut === "SARL_MAJ" || statut === "EI") {
      out.push({
        categorie: "PER",
        niveau: "opportunite",
        titre: "PER + supplément Madelin pour les TNS",
        message: `Plafond TNS : 10% du revenu pro (limité à 8 PASS = ${fmt(8*P.PASS)} €) + 15% sur la fraction > 1 PASS. Cumul possible jusqu'à ~85 000 €/an. Versement déductible à la TMI.`
      });
    } else {
      out.push({
        categorie: "PER",
        niveau: "info",
        titre: "Plafond PER salarié",
        message: `10% des revenus pro plafonnés à 8 PASS, soit jusqu'à ${fmt(8*P.PASS*0.10)} € de versement déductible. Reportable 3 ans. Mutualisable entre époux/pacsés.`
      });
    }

    /* ---------- Holding & restructurations ---------- */
    if (resultatAvantRemu > 100000) {
      out.push({
        categorie: "Structuration",
        niveau: "opportunite",
        titre: "Holding patrimoniale + régime mère-fille",
        message: "Au-delà de 100 k€ de résultat récurrent, étudier l'interposition d'une holding : remontée de dividendes en quasi-franchise (taux effectif 1,25% sur 95% des div), capitalisation pour réinvestir / racheter d'autres sociétés / OBO. Détention min 5%, conservation 24 mois."
      });
    }
    if (resultatAvantRemu > 500000) {
      out.push({
        categorie: "Structuration",
        niveau: "opportunite",
        titre: "Intégration fiscale (≥95% détention)",
        message: "Holding détenant ≥95% : compensation des résultats, neutralisation des div intra-groupe (quote-part 1% au lieu de 5%). Engagement 5 ans."
      });
    }

    if (anneesActivite >= 5 && resultatAvantRemu > 200000) {
      out.push({
        categorie: "Cession future",
        niveau: "opportunite",
        titre: "Anticiper l'apport-cession 150-0 B ter",
        message: "Apporter les titres à une holding AVANT la cession : la plus-value est en report d'imposition tant que la holding détient les titres apportés. Si cession <3 ans, réinvestir 60% du produit dans une activité économique sous 24 mois."
      });
    }

    if (age && age >= 55) {
      out.push({
        categorie: "Transmission",
        niveau: "opportunite",
        titre: "Pacte Dutreil — abattement 75% DMTG",
        message: "Préparer la transmission familiale via Pacte Dutreil : -75% sur l'assiette des droits de donation/succession. Engagement collectif 2 ans + individuel 4 ans + fonctions de direction 3 ans après."
      });
    }

    /* ---------- Avantages annexes ---------- */
    out.push({
      categorie: "Périphériques",
      niveau: "opportunite",
      titre: "Levier non négligeable des avantages exonérés",
      message: `Cumul indicatif/an : titres restaurant ~${fmt(P.AVANTAGES.titres_restaurant.valeur_max_exoneree_jour * P.AVANTAGES.titres_restaurant.jours_ouvres_an)} €, CESU préfinancé ${fmt(P.AVANTAGES.CESU_prefinance.plafond_exoneration_an)} €, chèques cadeaux/culture, mutuelle 50% employeur, prévoyance Article 83. À chiffrer en complément du salaire net imposable.`
    });

    /* ---------- Vigilance acte anormal de gestion ---------- */
    if (sceMix && sceMix.brutOuRemu < 6000 && resultatAvantRemu > 50000) {
      out.push({
        categorie: "Vigilance",
        niveau: "vigilance",
        titre: "Rémunération très faible vs. résultat",
        message: "Une rémunération de dirigeant manifestement faible alors que la société dégage un résultat élevé peut soulever (i) un risque d'abus de droit en présence de dividendes massifs, (ii) un défaut de couverture sociale (retraite, indemnités). Garder une cohérence économique."
      });
    }

    if (statut === "SARL_MAJ" && capitauxPropres < 50000 && resultatAvantRemu > 100000) {
      out.push({
        categorie: "Vigilance",
        niveau: "vigilance",
        titre: "Renforcer les capitaux propres",
        message: "Capitaux propres faibles + résultat élevé = seuil 10% vite atteint, dividendes lourdement chargés en SARL maj. Mises en réserve, incorporation au capital, primes d'émission : autant de leviers pour relever le seuil non chargé."
      });
    }

    return out;
  }

  function fmt(n) {
    return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(n || 0));
  }

  return { generer };
})();
