# Star Citizen Controller

Tableau de bord communautaire non officiel pour la télémétrie de Star Citizen. Ce projet n'est pas affilié à Cloud Imperium Games.

## Démarrage

Installer Node.js 20.19 ou une version compatible avec Nuxt, puis :

```sh
npm install
npm run dev
```

Ouvrir l'adresse locale affichée par Nuxt, généralement `http://127.0.0.1:3000`. Démarrer le jeu et entrer dans l'univers, puis activer **Game Telemetry** dans **Options > Comms, FOIP, VR & Head Tracking**. Copier **Game Telemetry Passphrase** depuis ce même écran.

Le bouton **Test**, en haut à gauche de l'écran de connexion, ouvre la page de test sans connexion au jeu.

Chaque onglet dispose d'une adresse permanente : `/telemetry`, `/actions`, `/hybrid`, `/mining`, `/test` ou `/options`. La page `/test` est indépendante et ne lance pas de connexion ; les autres onglets s'affichent après connexion. Une session active est rétablie au retour dans l'application.

La page de test recherche les lieux dans les données publiques de [Loot Verse](https://loot-verse.com/map/) et estime leur heure solaire locale à partir de son modèle temporel. Les données sont conservées sur le serveur pendant 24 h dans `.data/world-cache`, même après un redémarrage. Après expiration, une connexion Internet est nécessaire pour vérifier le fichier, via l'ETag si disponible ; les champs `game` et `made` des données mises à jour sont comparés aux précédents. L'heure est indiquée comme indisponible pour les lieux spatiaux ou lorsque les données nécessaires manquent, et dépend de l'horloge système.

Elle affiche aussi le temps réel restant avant le prochain passage au jour ou à la nuit. Le calcul ne prend pas en compte le relief ni l'atmosphère ; certains lieux n'ont pas de transition prévue par ce modèle.

### Avec Docker

```sh
docker compose up --build
```

Ouvrir `http://127.0.0.1:3000`. Compose publie le port uniquement sur l’interface de boucle locale de la machine. Le cache des données est conservé dans le volume Docker `sc-controller-data`.

L'adresse par défaut est `127.0.0.1:2942` ; seules les adresses `127.0.0.1` sont acceptées. Saisir la phrase secrète et cliquer sur **Se connecter**. Le flux gRPC reste ouvert jusqu'à la déconnexion ou la fermeture de l'onglet. Les valeurs sont mises à jour en direct ; un tiret indique une donnée non disponible. Certaines données ne sont présentes qu'en jeu, dans un véhicule ou lorsqu'un contrat est suivi. Pour les FPS et la latence, activer également **Game Telemetry Debug Info** dans le jeu.

Après connexion, le panneau disparaît automatiquement. **Connexion**, à côté de l'état dans l'en-tête, permet de le rouvrir et d'accéder à **Se déconnecter**.

Après F5, l'onglet rétablit le flux et la section ouverte automatiquement. Cette reconnexion ouvre un nouveau flux : le jeu doit toujours être accessible et la phrase secrète valide. En cas d'erreur temporaire au démarrage, une nouvelle tentative est effectuée, puis la reconnexion s'arrête après deux échecs. Si le flux échoue, la session reste disponible pour un nouvel essai après F5 ; le message affiché indique la cause. **Se déconnecter** ou **Oublier la phrase secrète** annule la reconnexion automatique.

La reconnexion après F5 conserve l'adresse et la phrase secrète en clair dans le stockage de session de l'onglet, même si la case de mémorisation est décochée. La case **Mémoriser sur cet appareil** enregistre en plus la phrase secrète en clair dans le stockage local du navigateur pour les prochaines visites. Ces données sont accessibles aux personnes et extensions ayant accès à ce profil ; ne pas utiliser cette fonction sur un ordinateur partagé. Pour supprimer la phrase secrète, utiliser **Oublier la phrase secrète**. La phrase secrète est transmise au serveur Nuxt local puis au jeu, mais n'est pas enregistrée par le serveur.

## Actions et personnalisation

L'onglet **Minage** affiche les signatures des matériaux dans trois tableaux : minerais, minage véhicule et minage FPS. Les matériaux compatibles avec le ROC et le minage FPS figurent dans les deux tableaux ; pour le ROC, leur signature FPS est affichée en priorité, sinon la signature au sol. Un tiret indique une signature absente des données. Il utilise les données LIVE de [SCMDB](https://scmdb.net/). Le serveur les conserve pendant 24 h dans `.data/kv/mining-cache`, y compris après redémarrage. À expiration, il vérifie la version publiée et utilise l'ETag du fichier si disponible pour éviter un téléchargement inutile.

L'onglet **Télémétrie** affiche les modules partie, joueur, signes vitaux, environnement, véhicule, contrat, performances, armement, tourelle, retour de force et événements. Chaque carte indique la condition générale et si ses données sont présentes dans la dernière trame ; le filtre permet d'afficher tous les modules, seulement les modules disponibles ou ceux en attente. La présence effective dépend des données transmises par le jeu, et non uniquement de la position du joueur. Les événements ponctuels sont conservés dans un historique local des 20 derniers événements pendant la connexion.

Les cartes de synthèse proposent **Toutes les données du module** pour consulter les champs supplémentaires reçus du SDK. Les autres cartes affichent directement ces champs. Les valeurs techniques, notamment les codes numériques d'état, sont les valeurs brutes du SDK ; les champs optionnels absents ne sont pas inventés.

L'onglet **Actions** charge les actions disponibles auprès du jeu et les regroupe par catégorie. Cliquer sur une catégorie permet de la replier ou de l'ouvrir ; son état est conservé dans le navigateur, y compris pendant une recherche. Les actions connues ont un libellé français ; les autres affichent une version lisible de leur nom. L'identifiant gRPC reste visible et la recherche accepte les deux. Activer **Game Telemetry Actions** dans les options du jeu pour les déclencher. Chaque bouton nécessite un clic explicite ; pour les actions compatibles, une durée de maintien entre 0 et 10 000 ms peut être indiquée. Le résultat ou refus du jeu est affiché sous l'action. **Actualiser** recharge la liste.

Les cartes d'action et les profils se réorganisent directement par glisser-déposer (souris, ou appui long sur écran tactile) ; **Échap** annule. Dans chaque onglet, **Personnaliser** permet aussi de déplacer les cartes avec les flèches et de les afficher ou masquer. Pour les actions, les boutons de déplacement et de suppression apparaissent lors de la navigation au clavier. En mode debug, une action peut être déplacée vers une autre catégorie en la glissant sur une carte ou sur le titre de la catégorie, même repliée. Ce classement est local et ne modifie pas la catégorie du jeu ; le bouton **Rétablir la catégorie** annule ce déplacement. Les valeurs de télémétrie peuvent également être réorganisées ou masquées à l'intérieur de leur carte. Les préférences sont conservées dans le navigateur.

Dans **Actions**, le mode édition affiche à gauche toutes les actions triées par identifiant, avec une recherche. Glissez une action vers le panneau de droite pour l'ajouter au profil sélectionné, sans la retirer des autres profils. Sur écran tactile, effectuez un appui long sur sa poignée. En mode debug, déposez-la sur une carte ou une catégorie pour modifier son classement.

Pour retirer une action du profil sélectionné, glissez sa carte dans la poubelle en bas du panneau ou utilisez son bouton de suppression. Elle reste disponible dans le catalogue et les autres profils.

Pour en retirer plusieurs, sélectionnez-les avec **Maj+clic**, avec leurs cases de sélection ou en traçant un rectangle depuis un espace vide de la grille. Glissez ensuite une carte sélectionnée dans la poubelle, utilisez le bouton de suppression groupée ou appuyez sur **Suppr**.

En mode édition, la croix d'un profil d'actions le retire de la barre. Il faut conserver au moins un profil ; les profils retirés peuvent être rétablis dans les options, avec leurs réglages.

Dans **Options**, les profils de disposition, les couleurs des profils d'actions visibles et les préférences générales sont regroupés séparément. Les couleurs suivent l'ordre de la barre des profils ; les profils retirés réapparaissent après restauration.

Dans les profils de disposition, **Réinitialiser tous les profils** remet à zéro toutes les dispositions enregistrées ainsi que les actions, couleurs, ordre et visibilité des profils d'actions. Les noms des profils de disposition sont conservés. Choisir **Par défaut** dans la liste active et réinitialise seulement la disposition par défaut, sans réinitialiser les profils enregistrés ni les couleurs.

Le service gRPC du jeu n'est pas chiffré. Ne pas exposer cette application ou le service de télémétrie sur le réseau. L'application doit rester accessible uniquement sur `127.0.0.1`.

Le décodeur utilise le schéma de télémétrie SDK v1 ; les schémas peuvent changer avec le jeu. Voir la [documentation du service](https://github.com/cig-oss/starcitizen-sdk/blob/main/docs/telemetry-service.md) et les [conditions du SDK](https://github.com/cig-oss/starcitizen-sdk/blob/main/LICENSE).

## Structure

| Emplacement                   | Contenu                                                               |
| ----------------------------- | --------------------------------------------------------------------- |
| `app.vue` et `layouts/`       | Assemblage : écran de connexion, barre latérale, onglet actif         |
| `config/`                     | Titre, onglets, profils d'actions et cartes de télémétrie             |
| `components/tabs/`            | Un composant par onglet                                               |
| `pages/`                      | Routes des onglets                                                    |
| `components/layout/`          | Barre latérale, choix de la langue, « À propos »                      |
| `components/connection/`      | Écran de connexion                                                    |
| `components/telemetry/`       | Cartes et valeurs de télémétrie                                       |
| `components/actions/`         | Cartes et barre des profils d'actions                                 |
| `components/layout-profiles/` | Gestion des profils de disposition                                    |
| `composables/`                | Logique et état ; `useAppState()` les rend accessibles aux composants |

Pour ajouter un onglet, créer son composant puis une ligne dans `config/tabs.ts`. Un profil d'actions s'ajoute dans `config/action-profiles.ts`.

## Langues (FR / EN)

Le texte français sert de clé : écrire `t('Mon texte')` (de `i18n/`), puis ajouter sa traduction dans `i18n/en.ts`. Les requêtes transmettent la langue sélectionnée dans l'en-tête `X-App-Language` (`fr` ou `en`) pour traduire les erreurs du serveur ; sans cet en-tête, elles sont en français. Les noms des actions du jeu sont dans `utils/action-labels.mjs` (une ligne `[identifiant, français, anglais]`). `npm test` signale les traductions manquantes des textes écrits directement dans le code.

## Vérification

```sh
npm test
npm run lint
npm run build
```
