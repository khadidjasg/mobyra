# Sécurité et limites connues

Ce document sépare ce qui a été **vérifié** sur le déploiement AWS de ce qui relève d'une **limite assumée**. Rien n'est présenté comme corrigé tant que ce n'est pas en place et prouvé. Les preuves (captures et sorties de commandes) sont rangées hors du dépôt, dans `mobyra-preuves/compte-A/`, et citées par leur nom de fichier.

## 1. Résultats prouvés

| Mesure | Constat | Preuve |
|---|---|---|
| Un seul composant exposé à Internet | `kubectl -n mobyra get svc` : seul `web` est de type `LoadBalancer` et possède une adresse externe ; `api` (`ClusterIP`) et `mongo` (`ClusterIP` sans adresse de cluster) n'ont aucune adresse externe. | `A_J3_27_ports_services.png` |
| API exécutée sans privilèges | `kubectl -n mobyra exec deploy/api -c api -- id` renvoie `uid=10001(app) gid=10001(app)`. Le manifeste impose aussi l'utilisateur 10001 au niveau du pod. | `A_J3_28_api_non_root.png` |
| Aucun secret dans le dépôt | `git grep -n -E "AKIA[0-9A-Z]{16}\|aws_secret_access_key\|BEGIN [A-Z ]*PRIVATE KEY"` ne renvoie aucun résultat. `.gitignore` exclut `backend/.env`, `*.pem`, `*.kubeconfig`, `*.tfstate*` et `*.tfvars`. `frontend/.env` est versionné volontairement : il ne contient que des options de compilation. | `A_J3_29_git_grep_secrets.png` |
| `LabRole` uniquement | Terraform ne crée aucun rôle IAM : le cluster, le groupe de nœuds et la Lambda utilisent `LabRole` (plan du cluster : `role_arn = …:role/LabRole`) ; l'instance Jenkins utilise `LabInstanceProfile`. Aucune clé d'accès AWS n'est présente dans le dépôt, les manifestes ni le secret de l'application : les accès passent par le profil des nœuds. | `A_J3_05_terraform_plan_cluster.png` |
| Accès à Jenkins restreint | Groupe de sécurité `mobyra-jenkins` : port 8080 ouvert à l'adresse de l'administrateur et aux plages d'adresses de GitHub (livraison du webhook) ; port 22 (SSH) ouvert à l'adresse de l'administrateur seule. | `A_J4_groupe_securite_jenkins.png` |
| Droits de Jenkins sur le cluster limités | Le compte de service `jenkins` n'a de droits que dans le namespace `mobyra` : lecture et mise à jour des déploiements, lecture des ReplicaSets et des pods (`k8s/ci/rbac.yaml`). | Fichier `k8s/ci/rbac.yaml` |
| Nettoyage vérifié en fin de séance | Après `scripts/cleanup.sh` : aucun cluster EKS, aucun Load Balancer, aucun volume `available`, instance Jenkins arrêtée. | `A_J3_31_destroy_cluster.png`, `A_J3_32_verification_finale.png`, `A_J6_jenkins_stoppe.png` |

### Mesures techniques supplémentaires en place

Ces mesures sont vérifiées dans le code ou la configuration ; seules les deux premières sont couvertes par les tests automatisés.

- Écritures et statistiques protégées par jeton JWT (signature HS256, expiration de 12 heures par défaut) : test `test_writes_require_authentication`.
- Prix d'achat masqué aux visiteurs : test `test_cost_is_hidden_from_visitors`.
- Blocage après 5 échecs de connexion en 5 minutes pour une même adresse (réponse 429).
- Contrôle des images envoyées : types JPG, PNG ou WEBP, taille maximale de 5 Mo par défaut, vérification de la signature du fichier.
- Métadonnées d'instance en version 2 (jeton obligatoire) sur les nœuds et sur l'instance Jenkins.
- Bucket de rapports : accès public bloqué (Terraform).
- Analyse des images à l'envoi dans ECR activée (`scan_on_push`) et rapport Trivy produit à chaque build.
- Mots de passe et secrets fournis hors dépôt (`backend/.env`, mot de passe Grafana passé en variable d'environnement).

## 2. Limites assumées

Ces limites existent dans le déploiement actuel. Aucune n'est corrigée.

### Données et application

- **Pas de HTTPS.** Le site et l'API sont servis en HTTP par le Load Balancer ; l'interface Jenkins est en HTTP sur le port 8080. Les mots de passe et les jetons transitent en clair.
- **MongoDB sans authentification.** Tout pod du cluster qui peut joindre le service `mongo` peut lire et modifier les données.
- **Aucune politique réseau** (`NetworkPolicy`) : tous les pods du cluster peuvent communiquer entre eux.
- **Une seule instance d'API et de MongoDB**, sans réplication ni sauvegarde automatisée : la perte d'un volume entraîne la perte des données de MongoDB ou des photos.
- **Une vente ne s'exécute pas dans une transaction** : le stock est rétabli par le code en cas d'erreur.
- **Compteur des tentatives de connexion en mémoire**, propre à chaque instance et réinitialisé au redémarrage. Il est calculé par adresse vue par l'API.
- **Photos sur un disque local** (volume EBS) par défaut : incompatible avec plusieurs instances d'API sans stockage partagé ou S3.
- **Tests automatisés limités** : 4 tests sur les règles principales de l'API (écritures protégées, prix d'achat masqué, vente et annulation, vente supérieure au stock).
- **Secrets applicatifs dans un secret Kubernetes** (`mobyra-secrets`, créé à partir de `backend/.env`), injectés dans tous les conteneurs de l'API.
- **`FORWARDED_ALLOW_IPS=*`** : l'API accepte les en-têtes de relais (adresse d'origine, protocole) provenant de n'importe quelle adresse.

### Conteneurs

- **Conteneurs `web` exécutés avec l'utilisateur par défaut de l'image nginx** (le processus principal n'est pas démarré avec un utilisateur non privilégié). Seules l'API et MongoDB reçoivent un utilisateur explicite non root.
- **Aucun système de fichiers en lecture seule** ni restriction de capacités sur les conteneurs.

### Réseau et identité

- **`LabRole` partagé** par tous les composants AWS (cluster, nœuds, Lambda, Jenkins) : contrainte du Learner Lab. Aucun moindre privilège par composant n'est possible.
- **Tout pod peut utiliser les droits des nœuds.** La limite de sauts des métadonnées d'instance est fixée à 2 pour que l'API écrive dans DynamoDB sans clé stockée ; en contrepartie, n'importe quel pod du cluster peut obtenir les identifiants du profil `LabRole` des nœuds.
- **Nœuds dans des sous-réseaux publics avec adresse IP publique** (pas de NAT Gateway) : surface d'exposition plus large qu'en sous-réseaux privés, limitée par les groupes de sécurité gérés par EKS.
- **Point d'accès public de l'API Kubernetes** : l'API du cluster est joignable depuis Internet (authentification requise).
- **Load Balancer ouvert à toutes les adresses** sur le port 80.

### Chaîne de livraison

- **Scan Trivy en mode rapport** : il n'interrompt pas le pipeline (`--exit-code 0`) ; une image comportant des failles `HIGH` ou `CRITICAL` est déployée.
- **Jenkins monte le socket Docker de la machine hôte** : un build peut, de fait, agir avec les droits d'administrateur sur l'instance Jenkins.
- **Jeton du compte de service `jenkins` sans date d'expiration**, enregistré dans l'identifiant `kubeconfig` de Jenkins. Il est régénéré à chaque nouveau cluster, mais il n'expire pas de lui-même pendant la vie d'un cluster.
- **Le port 8080 de Jenkins est ouvert aux plages d'adresses de GitHub** pour le webhook, en plus de l'adresse de l'administrateur.

## 3. Contrôles avant chaque envoi et avant le rendu

```bash
git status
git grep -n -E "AKIA[0-9A-Z]{16}|aws_secret_access_key|BEGIN [A-Z ]*PRIVATE KEY"
```

Aucun résultat attendu pour la seconde commande. Ne jamais versionner `backend/.env`, `*.pem`, `jenkins.kubeconfig`, les identifiants AWS, les mots de passe Grafana et Jenkins ni les jetons GitHub. Avant tout partage d'une capture, masquer le numéro de compte AWS, l'adresse IP personnelle, les mots de passe, jetons et clés.
