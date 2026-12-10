# Post-mortem — Échec du déploiement EKS depuis Jenkins

Analyse sans blâme (*blameless*). La première partie analyse l'incident principal ; l'[annexe](#annexe--journal-des-incidents) recense les principaux incidents et leurs solutions.

## Résumé

Le build n° 4 du pipeline Jenkins a échoué à l'étape *Deploy EKS* avec l'erreur `no such host`. Jenkins utilisait encore le `kubeconfig` d'un cluster détruit.

## Impact

- La version construite par le build n° 4 n'a pas été déployée.
- La livraison continue (*continuous delivery*) est restée bloquée jusqu'à la mise à jour de l'identifiant.

## Détection

L'étape *Deploy EKS* est passée en échec dans Jenkins. Le message indiquait un nom DNS d'API EKS introuvable.

## Chronologie

1. Le cluster `eks-mobyra` est détruit lors d'un nettoyage, puis recréé.
2. Le build n° 4 échoue à l'étape *Deploy EKS*.
3. `aws eks describe-cluster --name eks-mobyra` montre que l'adresse du serveur API a changé.
4. Le fichier `jenkins.kubeconfig` est régénéré et l'identifiant est remplacé dans Jenkins.
5. Un nouveau build réussit.

## Cause racine (*root cause*)

Chaque nouveau cluster EKS reçoit une nouvelle adresse d'API. La mise à jour de l'identifiant `kubeconfig` dans Jenkins est manuelle et n'avait pas été faite après la recréation.

## Résolution

```bash
bash scripts/jenkins-kubeconfig.sh
```

Puis remplacement de l'identifiant `kubeconfig` (*Secret file*) dans Jenkins et relance du pipeline.

## Actions préventives

| Action | Type |
| --- | --- |
| Après chaque `cluster-up.sh`, exécuter `jenkins-kubeconfig.sh` et mettre à jour Jenkins avant tout push | Procédure |
| Ajouter cette vérification à la liste de début de séance | Documentation |
| Ajouter au pipeline un test d'accès au cluster avant le déploiement | Amélioration proposée, non réalisée |

## Preuves

![Échec de l'étape Deploy EKS](img/img1.png)

![Mise à jour de l'identifiant kubeconfig](img/img2.png)

---

## Annexe — Journal des incidents

### Synthèse

| N° | Incident | Domaine | État |
| --- | --- | --- | --- |
| 1 | Création du bucket S3 des rapports refusée | Terraform / S3 | Contourné |
| 2 | Verrou d'état Terraform bloqué | Terraform | Résolu |
| 3 | Jenkins : erreur HTTP 403 sur GitHub | CI/CD | Résolu |
| 4 | `jenkins.kubeconfig` en lecture seule | CI/CD | Résolu |
| 5 | Échec de *Deploy EKS* (`no such host`) | CI/CD / EKS | Résolu |
| 6 | Expiration OpenAPI et coupures réseau | Kubernetes / Helm | Contourné |

---

### Incident 1 — Refus d'accès SCP sur la création du bucket S3 des rapports (`aws_s3_bucket.reports`)

* **Symptôme :** Les commandes `terraform apply` et `terraform import` échouent sur la ressource `aws_s3_bucket.reports` avec une erreur `AccessDenied`.
* **Diagnostic :** Le message d'erreur détaillé indique un refus explicite imposé par une *Service Control Policy* (SCP) sur l'action `s3:GetBucketObjectLockConfiguration`.
* **Cause :** Limitation intrinsèque de l'environnement AWS Learner Lab (`LabRole`) : le fournisseur Terraform AWS tente systématiquement de lire la configuration *Object Lock* lors de chaque opération de rafraîchissement d'état (*refresh*), ce qui est bloqué par la politique de sécurité du Lab.
* **Solution :** Déléguer la création du bucket S3 au script d'amorçage (`bootstrap.sh`) via l'AWS CLI (de manière similaire au bucket d'état Terraform). Terraform ne gère plus que la référence du nom et le blocage de l'accès public, tandis que `cleanup.sh --all` assure sa suppression complète.

---

### Incident 2 — Verrou d'état Terraform bloqué (`Error acquiring the state lock`)

* **Symptôme :** Échec au lancement du script `cluster-up.sh` avec l'erreur `Error acquiring the state lock` sur le fichier d'état `cluster.tfstate`.
* **Diagnostic :** Les informations du verrou indiquent une opération `apply` (`OperationTypeApply`) lancée le 09/12/2026 à 10:25 UTC depuis le poste de travail. La commande `tasklist | grep -i terraform` confirme qu'aucun processus Terraform n'est en cours.
* **Cause :** Une opération Terraform précédente ne s'est pas terminée normalement et n'a pas libéré le verrou dans la table DynamoDB.
* **Solution :** Déverrouillage avec `terraform force-unlock <LOCK_ID>`, puis relance de `cluster-up.sh`.

![Capture — verrou d'état Terraform bloqué](img/img5.png)

---

### Incident 3 — Échec de connexion Jenkins au dépôt GitHub (`HTTP 403`)

* **Symptôme :** Le pipeline Jenkins échoue dès l'étape de récupération du code source avec le message `Failed to connect to repository` et `git ls-remote` retourne une erreur `403 (Write access to repository not granted)`.
* **Diagnostic :** Le test de l'URL distante en ligne de commande locale avec le même jeton reproduit exactement l'erreur `403`.
* **Cause :** Le jeton d'accès personnel GitHub (*fine-grained token*) configuré dans Jenkins ne disposait pas de la permission de lecture (`Contents: Read`) sur le dépôt `mobyra`.
* **Solution :** Génération d'un nouveau jeton GitHub restreint au dépôt `mobyra` avec la permission `Contents: Read-only`, puis mise à jour de l'identifiant (`github-token`) dans le gestionnaire d'identifiants de Jenkins.

![Capture — erreur GitHub 403 dans Jenkins](img/img3.png)

---

### Incident 4 — Permission refusée lors de la régénération du fichier `jenkins.kubeconfig`

* **Symptôme :** L'exécution de `bash scripts/jenkins-kubeconfig.sh` échoue à deux reprises avec l'erreur `line 8: jenkins.kubeconfig: Permission denied`.
* **Diagnostic :** L'inspection des droits du fichier (`ls -la jenkins.kubeconfig`) révèle des permissions en lecture seule (`-r--r--r--`) sur un fichier résiduel datant d'une session précédente.
* **Cause :** Le fichier `jenkins.kubeconfig` ayant été généré en lecture seule lors d'une exécution antérieure, le script ne disposait pas des droits d'écriture nécessaires pour l'écraser.
* **Solution :** Ajout du droit d'écriture au propriétaire via `chmod u+w jenkins.kubeconfig`, puis relance de `bash scripts/jenkins-kubeconfig.sh` jusqu'à confirmation (`Fichier créé : jenkins.kubeconfig`).

![Capture — correction des droits de jenkins.kubeconfig](img/img4.png)

---

### Incident 5 — Échec de l'étape *Deploy EKS* dans Jenkins (`no such host`)

* **Symptôme :** Le Build #4 dans Jenkins échoue lors de l'étape *Deploy EKS* avec une erreur de résolution DNS `no such host` sur l'endpoint du cluster EKS (`FF1EADAA...`).
* **Diagnostic :** La vérification de l'état du cluster actuel (`aws eks describe-cluster --name eks-mobyra`) montre que l'adresse du serveur API a changé suite à la recréation du cluster.
* **Cause :** L'identifiant `kubeconfig` stocké dans Jenkins pointait toujours vers l'endpoint de l'ancien cluster EKS détruit lors d'un nettoyage précédent.
* **Solution :** Régénération d'un fichier `jenkins.kubeconfig` à jour, remplacement de l'identifiant secret dans Jenkins, puis relance d'un nouveau build qui s'est exécuté avec succès.

* **Analyse détaillée et captures :** voir la première partie de ce document.

---

### Incident 6 — Expiration de la validation OpenAPI et coupures réseau lors du déploiement EKS

* **Symptôme :** Lors de l'application des manifestes Kubernetes (`kubectl apply`) et du déploiement Helm de la stack de supervision, les commandes échouent avec `failed to download openapi: context deadline exceeded (Client.Timeout or context cancellation while reading body)` ou fermeture du terminal Git Bash.
* **Diagnostic :** La latence et les micro-coupures réseau entre le poste client Windows et l'API EKS font expirer le téléchargement du schéma de validation OpenAPI côté client ainsi que l'envoi de gros blocs YAML en une seule requête.
* **Cause :** Téléchargement systématique du schéma OpenAPI par `kubectl`/`helm` et requêtes trop volumineuses pour une connexion instable.
* **Solution :**
  1. Téléchargement local préalable de l'archive Helm avec reprise (`curl -L -C -`).
  2. Application préalable des *CustomResourceDefinitions* (`kubectl create -f ... --validate=false`) puis rendu des manifestes via `helm template ... --skip-crds`.
  3. Découpage du manifeste global en fichiers individuels et application séquentielle avec `--validate=false --request-timeout=60s`.