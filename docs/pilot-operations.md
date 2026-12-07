# Jadis — procédure de recette et d’exploitation du pilote

Cette procédure s’exerce avec des comptes fictifs sur une cible isolée. Le banc local et la recette hébergée ont chacun leur preuve. Avant les essais hébergés, l’exploitant consigne le projet autorisé et vérifie que l’URL du site assemblé, Auth, REST et les outils d’administration ciblent cette même instance. [Configuration de la version candidate](pilot-readiness.md#configuration-de-la-version-candidate)

## Ouvrir la fiche de recette

Consigner dans un espace habilité le commit candidat, la référence et la région du projet isolé, l’origine HTTPS du site, le périmètre des établissements, l’emplacement des preuves et le canal d’escalade. Le registre associe aux rôles suivants une personne, un contact et une délégation approuvée. Reporter comme ouverts les rôles ou moyens encore indisponibles.

| Fonction à confirmer | Capacité à vérifier |
| --- | --- |
| Responsable du traitement et contact droits | Approuver le registre, la notice, la conservation et le périmètre. Recevoir les demandes de droits et décider du traitement d’une violation. |
| Exploitant et suppléant | Administrer la cible isolée avec des comptes nominatifs et MFA. Vérifier la récupération d’accès, les sauvegardes, la limitation et le rétablissement. |
| Référent Auth et messagerie | Accéder aux paramètres Auth et SMTP de recette. Trier les échecs de livraison, assurer la rotation des identifiants de test et confirmer les redirections. |
| Modération et suppléance | Recevoir les alertes, accéder aux seuls éléments utiles, décider selon le périmètre autorisé et transmettre les cas hors délégation. |
| Responsable de décision d’ouverture | Recueillir les preuves et les validations du porteur, de l’exploitant et du responsable du traitement avant la décision. |

Ne mettre dans les tickets publics que le scénario fictif, son résultat et une référence au dossier habilité. Conserver les liens d’email, clés privilégiées, journaux de compte et pièces de signalement dans leur canal prévu. [Pilotage et décisions](pilot-plan.md)

## Vérifier l’instance hébergée et le courrier

1. Confirmer dans le Dashboard de la cible isolée les rôles projet, les comptes nominatifs, la MFA et l’accès de secours. Vérifier les schémas exposés par la Data API. La recette attend uniquement les routes clientes nécessaires, avec les tables privées inaccessibles. Comparer les droits effectifs d’`anon`, d’`authenticated` et de l’opérateur aux règles documentées. [Matrice et contrôles de sécurité](pilot-security.md)
2. Sur un build scolaire isolé, exécuter `python3 scripts/check-pilot-target.py` après injection de `JADIS_SUPABASE_URL` et `JADIS_SUPABASE_PUBLISHABLE_KEY` par la configuration de recette. Conserver les statuts attendus, `200` pour Auth et `401` ou `403` pour la lecture anonyme des adhésions. Vérifier ensuite un compte non invité, deux membres fictifs et une session anonyme. Contrôler que les anciens RPC et écritures restent refusés et que les actions prévues par le périmètre restent possibles. [Recette par rôle](pilot-product.md) · [Périmètre minimal](pilot-minimum-data.md)
3. Dans Auth, afficher la configuration des URL. Confirmer la `Site URL` de recette et l’autorisation du chemin exact de retour vers `beta.html` sur HTTPS. Comparer l’origine de la page, celle des appels Auth et la destination après le clic. [Redirections Supabase](https://supabase.com/docs/guides/auth/redirect-urls)
4. Relever le fournisseur SMTP autorisé, l’expéditeur, la couverture des boîtes de test et les limites observées. Le SMTP Supabase par défaut livre aux membres de l’équipe. Pour tester un destinataire fictif hors équipe, disposer d’un fournisseur de test approuvé. Si aucun n’est disponible, classer ce scénario comme non exécuté. Tester confirmation, récupération, refus du réemploi d’une invitation et accès après expiration ou révocation. Relever horodatage, statut de réception, motif d’échec éventuel et destination du retour en masquant les paramètres du lien. [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp)

Avant ces vérifications hébergées, rejouer `bash scripts/test-db.sh --browser-school` sur le banc jetable. Le récepteur Mailpit de ce banc valide le trajet SMTP local. [Exécution et prérequis](pilot-readiness.md#banc-de-test-avant-pilote)

## Exercer une restauration isolée

1. Préparer sur la cible d’essai une petite référence d’établissements, un compte fictif actif et un autre à effacer. Enregistrer des totaux de référence pour le lot, les comptes, les parcours et les admissions. Relever le commit, la version de PostgreSQL, les migrations appliquées et les droits des rôles.
2. Choisir le mécanisme de sauvegarde disponible dans le plan de la cible. Relever sa couverture des données applicatives, d’Auth, des rôles et des configurations. Pour un plan gratuit, Supabase recommande d’exporter régulièrement avec `supabase db dump`. Valider avec l’exploitant les options, le stockage habilité et l’expiration de la copie d’essai. [Sauvegardes Supabase](https://supabase.com/docs/guides/platform/backups)
3. Restaurer sur une seconde cible isolée et mesurer du début de l’exercice au retour de la recette. Relever le dernier événement récupérable et l’écart avec la source d’essai. Comparer les totaux, les migrations et les droits, puis rejouer un accès Auth, une écriture du titulaire et le refus d’accès par un tiers. Noter les réglages à reconstituer séparément, notamment SMTP, redirections et secrets.
4. Si la copie précède l’effacement fictif, appliquer de nouveau l’effacement sur la cible de restauration avant tout accès utilisateur. Vérifier que le compte et ses données actives restent indisponibles. Jeter les copies de recette selon la procédure retenue. Comparer la durée et la perte observées aux objectifs que l’exploitant aura fait approuver. [Effacement et sauvegardes](pilot-privacy.md#conservation-et-demandes-de-droits)

Le banc jetable exerce déjà une restauration PostgreSQL et la vérification des lots fictifs. L’exercice ci-dessus établit ce qui est récupérable sur le projet hébergé et mesure sa reprise.

## Limiter ou arrêter le pilote

| Déclencheur à exercer sur la cible isolée | Action de l’exploitant ou de la modération | Preuve |
| --- | --- | --- |
| Erreurs SMTP répétées, quota atteint, capacité ou support insuffisants | Suspendre l’émission des invitations. Vérifier la limite dans l’outil concerné et confirmer le seuil de reprise avec son responsable. Si nécessaire, fermer les nouvelles inscriptions dans Auth et neutraliser les invitations de test encore actives. | Un nouvel essai est refusé pour la raison attendue. Les comptes existants suivent le périmètre de service retenu. |
| Lecture hors périmètre, doute sur l’isolement ou violation suspectée | Fermer l’accès public à la préversion, isoler les routes concernées et suspendre les nouveaux accès. Vérifier le refus côté serveur avec une session de test déjà ouverte. Une fermeture de l’interface seule laisse potentiellement l’API accessible. | Horaires de détection et d’endiguement, résultat par route et rôle, périmètre connu et personne chargée de la suite. |
| Écart dans le lot ou promotion contestée | Suspendre toute promotion et utiliser la procédure de retour de l’annuaire sur la cible jetable. Vérifier qu’aucun nouveau candidat exclu ne peut être retenu et qu’aucun parcours existant n’a été modifié. | Lot utilisé, décompte avant et après retour, décision de reprise ou maintien en attente. [Procédure d’annuaire](pilot-directory.md) |
| Signalement de harcèlement, usurpation, suspicion de minorité ou menace | Ouvrir une fiche restreinte et transmettre à la personne de permanence. Appliquer la suspension prévue par sa délégation, ou escalader. Demander l’évaluation du responsable du traitement en cas d’atteinte possible aux données. | Heure, référence, priorité, mesure retenue, personne responsable, suites et délai de réexamen. [Traitement des signalements](pilot-privacy.md#réception-et-traitement-des-signalements) |

Pour exercer l’arrêt complet des opérations de données sur le projet isolé, relever l’état de **Enable Data API** dans **Integrations → Data API → Overview**, puis désactiver la Data API. Vérifier le refus des routes de parcours, de découverte et de messagerie avec une session fictive déjà ouverte. Contrôler Auth séparément et suspendre les nouvelles inscriptions au besoin. Réactiver la Data API uniquement après validation de la reprise de l’exercice. [Arrêt de la Data API](https://supabase.com/docs/guides/api/securing-your-api#disable-the-data-api)

Une fois l’écart corrigé, faire vérifier à nouveau les scénarios refusés et autorisés. Contrôler l’état des sessions avant reprise. Réouvrir seulement les accès consignés dans la décision de reprise. Les limites de service, les délais de traitement et les moyens précis de suspension doivent être approuvés et exercés avant l’ouverture réelle.

## Revue des preuves RGPD et décision

Le responsable du traitement vérifie les versions du registre, de la notice et du périmètre scolaire. Il fait documenter les destinataires, contrats, transferts, durées et limites des preuves. Il consigne le résultat de l’examen AIPD et les recettes fictives de retrait de visibilité, d’accès et d’effacement. L’exercice de signalement doit inclure son escalade, puis distinguer une décision de modération d’une décision de notification de violation. [Dossier protection des données](pilot-privacy.md)

Pour clôturer une preuve, renseigner **contrôle, cible, commit, date, intervenant, statut, lien vers le résultat et action restante**. Distinguer une validation sur le banc jetable, une observation hébergée et une décision opérateur. Maintenir le pilote sur comptes fictifs tant que les validations d’isolement, de restauration, de modération ou de protection des données nécessaires au périmètre sont ouvertes. [Décision de lancement](pilot-plan.md#ordre-des-étapes)
