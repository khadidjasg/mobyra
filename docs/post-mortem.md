# Annexe B — Journal des Incidents et Résolutions (Post-Mortem)

Ce document recense l'ensemble des incidents techniques rencontrés lors du déploiement et de l'exploitation de l'infrastructure Mobyra sur AWS, accompagnés de leur diagnostic, de leur cause racine, de la solution appliquée et des captures d'écran associées lorsqu'elles sont disponibles.

---

## Incident 1 — Refus d'accès SCP sur la création du bucket S3 des rapports (`aws_s3_bucket.reports`)

* **Symptôme :** Les commandes `terraform apply` et `terraform import` échouent sur la ressource `aws_s3_bucket.reports` avec une erreur `AccessDenied`.
* **Diagnostic :** Le message d'erreur détaillé indique un refus explicite imposé par une *Service Control Policy* (SCP) sur l'action `s3:GetBucketObjectLockConfiguration`.
* **Cause :** Limitation intrinsèque de l'environnement AWS Learner Lab (`LabRole`) : le fournisseur Terraform AWS tente systématiquement de lire la configuration *Object Lock* lors de chaque opération de rafraîchissement d'état (*refresh*), ce qui est bloqué par la politique de sécurité du Lab.
* **Solution :** Déléguer la création du bucket S3 au script d'amorçage (`bootstrap.sh`) via l'AWS CLI (de manière similaire au bucket d'état Terraform). Terraform ne gère plus que la référence du nom et le blocage de l'accès public, tandis que `cleanup.sh --all` assure sa suppression complète.
* **Capture associée :** *Aucune capture requise.*

---

## Incident 2 — Verrou d'état Terraform bloqué (`Error acquiring the state lock`)

* **Symptôme :** Échec immédiat au lancement du script `cluster-up.sh` avec l'erreur `Error acquiring the state lock` sur le fichier d'état `cluster.tfstate`.
* **Diagnostic :** L'inspection du verrou indique une opération résiduelle de nettoyage (*destroy*) restée active, alors que la vérification des processus locaux (`tasklist | grep -i terraform`) confirme qu'aucune instance Terraform n'est en cours d'exécution.
* **Cause :** Une interruption brutale du script de nettoyage (`cleanup.sh`) lors d'une session précédente a empêché Terraform de libérer le verrou dans la table DynamoDB.
* **Solution :** Déverrouillage manuel forcé de l'état via la commande `terraform force-unlock <LOCK_ID>`, suivi de la relance normale de `cluster-up.sh` pour recréer les ressources manquantes.
* **Capture associée :** *Aucune capture disponible dans les fichiers fournis.*

---

## Incident 3 — Échec de connexion Jenkins au dépôt GitHub (`HTTP 403`)

* **Symptôme :** Le pipeline Jenkins échoue dès l'étape de récupération du code source avec le message `Failed to connect to repository` et `git ls-remote` retourne une erreur `403 (Write access to repository not granted)`.
* **Diagnostic :** Le test de l'URL distante en ligne de commande locale avec le même jeton reproduit exactement l'erreur `403`.
* **Cause :** Le jeton d'accès personnel GitHub (*fine-grained token*) configuré dans Jenkins ne disposait pas de la permission de lecture (`Contents: Read`) sur le dépôt `mobyra`.
* **Solution :** Génération d'un nouveau jeton GitHub restreint au dépôt `mobyra` avec la permission `Contents: Read-only`, puis mise à jour de l'identifiant (`github-token`) dans le gestionnaire d'identifiants de Jenkins.
* **Capture associée :** `annexe/3.png` — Jenkins affiche l'échec de connexion au dépôt GitHub avec le statut HTTP 403.

![Capture — erreur GitHub 403 dans Jenkins](annexe/3.png)

---

## Incident 4 — Permission refusée lors de la régénération du fichier `jenkins.kubeconfig`

* **Symptôme :** L'exécution de `bash scripts/jenkins-kubeconfig.sh` échoue à deux reprises avec l'erreur `line 8: jenkins.kubeconfig: Permission denied`.
* **Diagnostic :** L'inspection des droits du fichier (`ls -la jenkins.kubeconfig`) révèle des permissions en lecture seule (`-r--r--r--`) sur un fichier résiduel datant d'une session précédente.
* **Cause :** Le fichier `jenkins.kubeconfig` ayant été généré en lecture seule lors d'une exécution antérieure, le script ne disposait pas des droits d'écriture nécessaires pour l'écraser.
* **Solution :** Ajout du droit d'écriture au propriétaire via `chmod u+w jenkins.kubeconfig`, puis relance de `bash scripts/jenkins-kubeconfig.sh` jusqu'à confirmation (`Fichier créé : jenkins.kubeconfig`).
* **Capture associée :** `annexe/Capture d'écran 2026-12-10 140843.png` — le terminal montre les échecs `Permission denied`, la correction des droits, puis la création réussie du fichier.

![Capture — correction des droits de jenkins.kubeconfig](annexe/Capture%20d'écran%202026-12-10%20140843.png)

---

## Incident 5 — Échec de l'étape *Deploy EKS* dans Jenkins (`no such host`)

* **Symptôme :** Le Build #4 dans Jenkins échoue lors de l'étape *Deploy EKS* avec une erreur de résolution DNS `no such host` sur l'endpoint du cluster EKS (`FF1EADAA...`).
* **Diagnostic :** La vérification de l'état du cluster actuel (`aws eks describe-cluster --name eks-mobyra`) montre que l'adresse du serveur API a changé suite à la recréation du cluster.
* **Cause :** L'identifiant `kubeconfig` stocké dans Jenkins pointait toujours vers l'endpoint de l'ancien cluster EKS détruit lors d'un nettoyage précédent.
* **Solution :** Régénération d'un fichier `jenkins.kubeconfig` à jour, remplacement de l'identifiant secret dans Jenkins, puis relance d'un nouveau build qui s'est exécuté avec succès.
* **Capture associée :** `annexe/incident4.png` — Build #4 en échec à l'étape *Deploy EKS* ; `annexe/correction-annec4.png` — écran de mise à jour de l'identifiant `kubeconfig` dans Jenkins. Cette dernière capture montre la modification de l'identifiant, pas à elle seule la réussite du build.

![Capture — échec du déploiement EKS dans Jenkins](annexe/incident4.png)

![Capture — mise à jour de l'identifiant kubeconfig](annexe/correction-annec4.png)

---

## Incident 6 — Expiration de la validation OpenAPI et coupures réseau lors du déploiement EKS

* **Symptôme :** Lors de l'application des manifestes Kubernetes (`kubectl apply`) et du déploiement Helm de la stack de supervision, les commandes échouent avec `failed to download openapi: context deadline exceeded (Client.Timeout or context cancellation while reading body)` ou fermeture du terminal Git Bash.
* **Diagnostic :** La latence et les micro-coupures réseau entre le poste client Windows et l'API EKS font expirer le téléchargement du schéma de validation OpenAPI côté client ainsi que l'envoi de gros blocs YAML en une seule requête.
* **Cause :** Téléchargement systématique du schéma OpenAPI par `kubectl`/`helm` et saturation de la requête sur une connexion instable.
* **Solution :**
  1. Téléchargement local préalable de l'archive Helm avec reprise (`curl -L -C -`).
  2. Application préalable des *CustomResourceDefinitions* (`kubectl create -f ... --validate=false`) puis rendu des manifestes via `helm template ... --skip-crds`.
  3. Découpage du manifeste global en fichiers individuels et application séquentielle avec `--validate=false --request-timeout=60s`.
* **Capture associée :** *Aucune capture correspondante dans l'archive fournie.* La capture du 10/12/2026 à 14:08 concerne l'incident 4 (`Permission denied` sur `jenkins.kubeconfig`) et non le déploiement de la supervision.

---

## Incident 7 — Absence de l'option classique d'export JSON dans Grafana

* **Symptôme :** Dans l'interface Grafana déployée, le menu *Share* ne propose qu'un lien de partage externe (*Copy external link*) et l'export en image échoue, empêchant l'exportation directe du fichier JSON du tableau de bord.
* **Diagnostic :** Dans cette version récente de Grafana, l'exportation de la définition du tableau de bord a été déplacée hors de la fenêtre *Share* et renommée, tandis que le plugin *image-renderer* n'est pas installé dans le cluster.
* **Cause :** Évolution de l'ergonomie de l'interface Grafana (remplacement de *Export JSON* par *Export as code*).
* **Solution :** Utilisation du menu **Export > Export as code**, sélection du format **JSON**, puis sauvegarde directe du fichier sous `monitoring/dashboards/mobyra-dashboard.json` dans le dépôt Git.
* **Capture associée :** `Capture d’écran 2026-12-09 224331.jpg` (fenêtre Grafana) et capture du fichier `mobyra-dashboard.json` dans le dépôt.

---

## Incident 8 — Identifiants AWS absents lors de l'initialisation Terraform (`NoCredentials`)

* **Symptôme :** Les premières commandes Terraform échouent avec un message indiquant qu'aucune source d'identifiants AWS valide n'a été trouvée (`no valid credential sources`), avec une tentative de récupération via le service de métadonnées EC2 (IMDS).
* **Diagnostic :** L'identité AWS n'était pas disponible dans l'environnement du terminal utilisé pour exécuter Terraform. Le problème était lié au contexte d'authentification local, et non à la configuration des ressources AWS.
* **Cause :** Le profil AWS du Learner Lab n'était pas encore sélectionné/configuré dans la session du terminal.
* **Solution appliquée :** Configuration et sélection du profil `labB`, puis vérification de l'identité avec `aws sts get-caller-identity --profile labB`. Les commandes AWS ont ensuite reconnu le rôle assumé `voclabs` dans la région `us-east-1`.
* **Capture associée :** *Aucune capture disponible dans les fichiers fournis.*

---

## Incident 9 — Refus SCP d'accès au bucket d'état Terraform (`s3:ListBucket` / HTTP 403)

* **Symptôme :** Terraform ne parvient pas à accéder au fichier d'état distant `mobyra/base.tfstate` dans le bucket `mobyra-tfstate-730335256248`. L'accès au backend S3 échoue avec `403 Forbidden`. Les commandes AWS CLI de consultation du bucket (`aws s3 ls`, puis `head-bucket`) échouent également avec `AccessDenied`.
* **Diagnostic :** Les identifiants AWS sont pourtant valides : `aws sts get-caller-identity --profile labB` retourne une identité du rôle `voclabs`. Le message de refus précise qu'une *Service Control Policy* bloque l'action `s3:ListBucket` sur le bucket d'état.
* **Cause :** Restriction de permissions imposée par la politique de l'environnement AWS Academy Learner Lab. L'authentification fonctionne, mais le rôle utilisé n'est pas autorisé à lister le bucket S3 distant.
* **Solution / état :** Le problème n'a pas été corrigé par un changement de code Terraform : il s'agit d'un refus explicite de politique AWS. Il faut faire vérifier les autorisations du Learner Lab / de la SCP par l'administrateur de l'environnement. Ne pas supprimer ni recréer le bucket ou le fichier d'état pour contourner ce refus.
* **Capture associée :** *Aucune capture correspondante dans l'archive fournie.*

---

## Incident 10 — Refus SCP lors de la vérification du rôle IAM `LabRole` (`iam:GetRole`)

* **Symptôme :** La commande `aws iam get-role --role-name LabRole` échoue avec `AccessDenied`.
* **Diagnostic :** Le message AWS indique un refus explicite par une *Service Control Policy* sur l'action `iam:GetRole`, alors que l'identité du compte peut être obtenue avec STS.
* **Cause :** Les permissions IAM du rôle `voclabs` dans AWS Academy Learner Lab sont limitées par une politique d'organisation. La possibilité de s'authentifier ne signifie donc pas que toutes les opérations IAM sont autorisées.
* **Solution / état :** Aucune correction locale n'a été identifiée. La vérification du rôle doit être prise en charge par l'administrateur de l'environnement ou remplacée, dans le script, par un contrôle compatible avec les permissions réellement accordées. Ne pas conclure que `LabRole` est absent : la commande de lecture est elle-même interdite.
* **Capture associée :** *Aucune capture disponible dans les fichiers fournis.*

---

## Remarque technique — Avertissement de dépréciation Terraform (`dynamodb_table`)

Lors de l'initialisation du backend S3, Terraform affiche un avertissement indiquant que le paramètre `dynamodb_table` est déprécié et recommande l'utilisation de `use_lockfile` pour le verrouillage natif du backend S3 dans les versions compatibles. Cet avertissement n'est pas, à lui seul, un incident bloquant : il ne doit pas être confondu avec le refus d'accès `403` au bucket S3 décrit dans l'incident 9. Toute migration du mécanisme de verrouillage doit être vérifiée avec la version de Terraform et la configuration du backend utilisées par le projet.

