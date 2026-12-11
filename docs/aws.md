# Déploiement sur AWS (Learner Lab)

Ce document décrit comment déployer Mobyra sur Amazon EKS dans un compte AWS Academy Learner Lab, et comment tout détruire. Il suit l'ordre des scripts du dossier `scripts/`. Les commandes se lancent depuis la racine du dépôt, dans **Git Bash** (les scripts sont des scripts bash).

Pour l'exécution locale avec Docker Compose, voir `docs/deploiement.md`. Pour le détail de l'infrastructure, voir `docs/architecture.md`.

## 1. Prérequis

### Outils

AWS CLI, Terraform (1.6 ou plus), kubectl, Helm, Docker (démarré), Git et Git Bash. Les nœuds du cluster sont en `x86_64` : sur un poste à processeur ARM, construire les images avec `--platform linux/amd64`.

### Fichiers locaux, jamais commités

| Fichier | Contenu | Obtention |
|---|---|---|
| `backend/.env` | Configuration et secrets de l'application | Copier `backend/.env.example`, puis définir un `JWT_SECRET` long et un `ADMIN_PASSWORD` fort : le site est public sur AWS |
| `labsuser.pem` | Clé SSH de l'instance Jenkins | Bouton « Download PEM » de la page du Lab, puis `chmod 400 labsuser.pem` |
| `jenkins.kubeconfig` | Accès de Jenkins au cluster | Généré par `scripts/jenkins-kubeconfig.sh` ; propre à chaque cluster |

Variables de `backend/.env` :

| Variable | Rôle |
|---|---|
| `MONGO_URI` | Adresse de MongoDB (sur EKS, remplacée par `mongodb://mongo:27017` dans le manifeste de l'API) |
| `DB_NAME` | Nom de la base |
| `JWT_SECRET` | Signature des sessions |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Accès à l'espace professionnel |
| `CORS_ORIGINS` | Origines autorisées (le site et l'API partagent la même origine derrière nginx) |
| `S3_BUCKET`, `S3_REGION` | Stockage des photos dans S3 (optionnel, en commentaire par défaut, non utilisé dans ce déploiement) |

### Variables des scripts

| Variable | Utilisée par | Obligatoire | Rôle |
|---|---|---|---|
| `ADMIN_CIDR` | `base-up.sh` | Oui | Adresse IP publique de l'administrateur au format `x.x.x.x/32`. Seule cette adresse (et les plages GitHub pour le webhook) peut joindre le port 8080 de Jenkins ; seule elle peut joindre le port SSH. |
| `BUDGET_EMAIL` | `bootstrap.sh` | Non | Adresse qui reçoit l'alerte de budget (seuil de 80 % d'un budget de 10 $). Le Lab peut refuser la création du budget : le compteur du Lab reste alors la référence. |
| `GRAFANA_PASSWORD` | `monitoring-up.sh` | Oui | Mot de passe du compte `admin` de Grafana. |
| `AWS_REGION` | tous | Non | `us-east-1` par défaut. Les commandes `aws` tapées à la main hors script ont besoin de `export AWS_REGION=us-east-1` (sinon : erreur `NoRegion`). |
| `AWS_PROFILE` | tous | Non | À utiliser si plusieurs comptes Lab sont configurés sur le même poste (un profil par compte). |

Pour connaître son adresse IP publique : `curl -s ifconfig.me`.

## 2. Contraintes du Learner Lab

- **`LabRole` uniquement.** La création de rôles IAM est bloquée : le projet utilise les ressources `aws_eks_*` avec `LabRole`. Ne pas les remplacer par le module EKS communautaire, qui crée ses propres rôles.
- **Pas de plan de contrôle EKS en `us-east-1e`.** Les sous-réseaux sont en `us-east-1a` et `us-east-1b` : ne pas les modifier.
- **EKS en support standard.** Une version hors support standard coûte environ 0,60 $ par heure pour le plan de contrôle, contre 0,10 $ en support standard. Ne pas descendre sous la version retenue (1.35).
- **Identifiants renouvelés à chaque séance.** Recopier « AWS Details » dans `~/.aws/credentials` au début de chaque séance, puis vérifier le compte avec `aws sts get-caller-identity`.
- **Budget de 50 $.** Estimations : cluster (nœuds, Load Balancer, disques) environ 0,24 $ par heure, instance Jenkins 0,02 $ par heure allumée, disque et adresse IP de Jenkins environ 0,20 $ par jour tant que l'ensemble `base` existe. Un cluster oublié coûte environ 6 $ par 24 h. Le compteur du Lab fait référence ; arrêt pour contrôle à 20 $.

## 3. Première installation (une fois par compte)

L'ordre est strict.

### 3.1 `bootstrap.sh` : état distant et budget

```bash
BUDGET_EMAIL=votre@mail bash scripts/bootstrap.sh
```

Vérifie `LabRole`, crée le bucket d'état Terraform `mobyra-tfstate-<compte>` (versioning activé), le bucket de rapports `mobyra-reports-<compte>`, la table de verrou `mobyra-tfstate-lock` et, si `BUDGET_EMAIL` est défini, un budget de 10 $.
Il doit passer **avant** `base-up.sh`, qui utilise l'état distant créé par `bootstrap.sh`.

Le script peut être relancé sur un compte où ces ressources existent déjà : il vérifie leur existence avant de créer les buckets et la table de verrou, réapplique le versioning, et affiche « Budget non créé » si le budget existe déjà ou si le Lab refuse sa création.

### 3.2 `base-up.sh` : ensemble Terraform `base`

```bash
ADMIN_CIDR="$(curl -s ifconfig.me)/32" bash scripts/base-up.sh
```

Terraform affiche le plan, puis demande de taper `yes`. Il crée le réseau, les dépôts ECR, les tables DynamoDB, SNS, la Lambda et l'instance Jenkins. Notez les sorties `jenkins_url` et `reports_bucket`.

Si votre adresse IP change : relancer la même commande avec la nouvelle adresse ; Terraform met à jour le groupe de sécurité de Jenkins.

Contrôle :

```bash
aws ecr describe-repositories --query "repositories[].repositoryName"
aws dynamodb list-tables
aws s3 ls
```

Attendu : `mobyra-api` et `mobyra-web` ; `mobyra-incidents`, `mobyra-sales-events` et `mobyra-tfstate-lock` ; les deux buckets `mobyra-…`. La page de `jenkins_url` répond après quelques minutes (écran « Débloquer Jenkins »).

**Arrêter l'instance Jenkins en fin de séance.** `base-up.sh` la laisse allumée ; tant qu'elle tourne, elle est facturée (environ 0,02 $ par heure). Elle sera redémarrée quand le pipeline sera nécessaire (§4.3).

```bash
aws ec2 stop-instances --instance-ids $(aws ec2 describe-instances \
  --filters Name=tag:Name,Values=mobyra-jenkins Name=instance-state-name,Values=running \
  --query "Reservations[].Instances[].InstanceId" --output text)
```

Contrôle : `aws ec2 describe-instances --filters Name=tag:Name,Values=mobyra-jenkins --query "Reservations[].Instances[].State.Name"` renvoie `stopped` (ou `stopping`, puis `stopped`).

### 3.3 `push-images.sh` : premières images

```bash
bash scripts/push-images.sh
```

Se connecte à ECR, construit les images `mobyra-api` et `mobyra-web`, puis publie l'étiquette `latest`. Contrôle : `aws ecr list-images --repository-name mobyra-api` (et `mobyra-web`) affiche `latest`. Les images doivent exister avant `cluster-up.sh` : sinon les pods restent en `ImagePullBackOff`.

## 4. Début de chaque séance

1. Copier les identifiants « AWS Details » dans `~/.aws/credentials`, puis lancer `aws sts get-caller-identity` et comparer le numéro de compte.
2. Noter le budget restant et démarrer un minuteur : le nettoyage commence au plus tard à 3 h 15 de séance.

### 4.1 `cluster-up.sh` : cluster et application

```bash
bash scripts/cluster-up.sh
```

Le script exécute, dans l'ordre :

1. `terraform apply` de l'ensemble `cluster` (confirmation `yes` demandée). Le premier `apply` crée 6 ressources : cluster, modèle de lancement, groupe de nœuds, add-ons `aws-ebs-csi-driver` et `metrics-server`, alarme CloudWatch. Durée observée : environ 8 minutes pour le plan de contrôle, 2 à 3 minutes pour les nœuds, moins d'une minute pour les add-ons.
2. La configuration de `kubectl` (`aws eks update-kubeconfig`).
3. La création du namespace `mobyra` et du secret `mobyra-secrets` à partir de `backend/.env`.
4. Le déploiement des manifestes `k8s/aws` (classe de stockage `gp3`, services, volumes, déploiements, StatefulSet MongoDB, autoscaling) avec le registre ECR du compte, puis les droits de Jenkins (`k8s/ci/rbac.yaml`).
5. L'attente de MongoDB, de l'API et de `web`.
6. Le jeu de données (`seed.py` : 15 téléphones et 215 ventes de démonstration).
7. L'affichage de l'adresse du Service `web` (`EXTERNAL-IP`), qui change à chaque nouveau cluster. La résolution DNS du Load Balancer peut demander 2 à 5 minutes.

### 4.2 Test de fumée (à refaire après chaque création de cluster)

```bash
kubectl get nodes -L node.kubernetes.io/instance-type
kubectl -n mobyra get pods,svc,pvc,hpa
```

Attendu : 2 nœuds `Ready` de type `t3.medium` ; 4 pods `Running` (`mongo-0`, `api`, 2 × `web`) ; 2 volumes `Bound` en `gp3` ; un autoscaling affichant un pourcentage de CPU (et non `<unknown>`).

Puis :

1. L'adresse du Load Balancer ouvre la boutique et affiche le catalogue avec les photos.
2. `/api/health` renvoie `"database":"up"`.
3. La connexion à l'espace professionnel (`/admin`) réussit.
4. Une vente réelle est enregistrée à la caisse.
5. Le journal DynamoDB contient l'événement :

```bash
aws dynamodb scan --table-name mobyra-sales-events --max-items 5
```

Si le scan est vide, l'écriture DynamoDB a pu échouer sans bloquer la vente : lire `kubectl -n mobyra logs deploy/api -c api` et chercher « Journalisation DynamoDB impossible ». Les 215 ventes de démonstration n'écrivent rien dans DynamoDB : seules les ventes faites par l'application y apparaissent.

### 4.3 Jenkins (pour activer le pipeline)

1. Démarrer l'instance `mobyra-jenkins` dans la console EC2 si elle est arrêtée. L'adresse IP est fixe : `jenkins_url` et le webhook restent valables.
2. Générer l'accès au cluster, **après** `cluster-up.sh` :
   ```bash
   bash scripts/jenkins-kubeconfig.sh
   ```
   Si le fichier `jenkins.kubeconfig` existe déjà et n'est pas modifiable, le supprimer (`rm -f jenkins.kubeconfig`) avant de relancer.
3. Première configuration (une fois) : récupérer le mot de passe initial.
   ```bash
   ssh -i labsuser.pem ec2-user@IP_JENKINS
   sudo docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
   ```
4. Dans Jenkins, créer les identifiants :
   - `kubeconfig` : type « Secret file », fichier `jenkins.kubeconfig`. **À remplacer à chaque nouveau cluster**, car le fichier change.
   - un jeton GitHub limité au dépôt, avec la permission « Contents : Read-only » (jeton à granularité fine). Sans cette permission, Jenkins échoue avec une erreur 403 sur `git ls-remote`.
5. Créer le job « Pipeline script from SCM » pointant vers le dépôt GitHub, puis lancer un premier build manuel.
6. Dans GitHub (Settings, Webhooks), ajouter le webhook `http://IP_JENKINS:8080/github-webhook/`. Vérifier les livraisons dans « Recent Deliveries ».

Un `git push` déclenche alors le pipeline décrit dans `docs/architecture.md` (tests, build, scan Trivy, push ECR, déploiement avec retour arrière en cas d'échec).

### 4.4 Supervision

```bash
GRAFANA_PASSWORD='mot_de_passe' bash scripts/monitoring-up.sh
kubectl -n monitoring get pods
kubectl -n monitoring get pvc
```

Installe `kube-prometheus-stack` (attente maximale de 10 minutes) puis les règles d'alerte. Les volumes de Prometheus et de Grafana doivent être `Bound` en `gp3`. Accès (deux terminaux, à laisser ouverts) :

```bash
kubectl -n monitoring port-forward svc/monitoring-grafana 3001:80
kubectl -n monitoring port-forward svc/monitoring-kube-prometheus-prometheus 9090:9090
```

Grafana : `http://localhost:3001` (utilisateur `admin`). Prometheus : `http://localhost:9090/alerts`. Exporter le tableau de bord utilisé **avant** le nettoyage : Export, puis « Export as code », format JSON, et enregistrer le fichier dans `monitoring/dashboards/` (dossier à créer).

## 5. Démonstrations

| Sujet | Commande | Résultat attendu |
|---|---|---|
| Autoscaling | `bash scripts/load-test.sh` et, dans un autre terminal, `kubectl -n mobyra get hpa -w` | Le CPU dépasse 60 % et les réplicas de `web` passent de 2 jusqu'à 5. Arrêt de la charge : `Ctrl+C`, puis `kubectl -n mobyra delete pod load --ignore-not-found`. |
| Mise à jour progressive | `kubectl -n mobyra set env deployment/web VERSION=2` puis `kubectl -n mobyra rollout status deployment/web` | Les pods sont remplacés un par un ; le site reste disponible. |
| Historique et retour arrière | `kubectl -n mobyra rollout history deployment/web` puis `kubectl -n mobyra rollout undo deployment/web` | La révision précédente est restaurée. Un retour arrière demande une version précédente : sur un cluster neuf, la commande `set env` déclenche d'abord une mise à jour. |
| Alerte Prometheus | `kubectl -n mobyra create deployment crash --image=busybox:1.36 -- false` | `PodCrashLooping` passe à `Firing`. Supprimer ensuite : `kubectl -n mobyra delete deployment crash`, uniquement après avoir vu l'alerte. |
| Chaîne serverless | `aws cloudwatch set-alarm-state --alarm-name mobyra-node-cpu --state-value ALARM --state-reason test`, puis `aws dynamodb scan --table-name mobyra-incidents` et `aws s3 ls s3://mobyra-reports-<compte>/ --recursive` | Un incident dans DynamoDB et un fichier JSON dans S3. La commande force l'état `ALARM` : elle simule le dépassement de 75 % et ne mesure pas une charge réelle. |
| API non privilégiée | `kubectl -n mobyra exec deploy/api -c api -- id` | `uid=10001(app)` |

## 6. Fin de séance : nettoyage

Prendre toutes les captures et films de la séance **avant** de nettoyer. Puis :

```bash
bash scripts/cleanup.sh
```

Le script : désinstalle la supervision, supprime les namespaces `mobyra` et `monitoring` (ce qui supprime le Load Balancer et les volumes EBS), attend 60 secondes, détruit l'ensemble `cluster` avec Terraform (confirmation `yes` demandée) et arrête l'instance Jenkins. Il affiche ensuite les ressources restantes.

**Ne pas interrompre le script** et ne pas fermer le terminal pendant la destruction (environ 10 à 15 minutes, durée observée : groupe de nœuds, puis cluster, plus 60 secondes d'attente). Vérifier ensuite, dans la sortie puis dans la console AWS :

- aucun cluster EKS (`aws eks list-clusters` renvoie une liste vide) ;
- aucun Load Balancer ;
- aucun volume `available` ;
- l'instance `mobyra-jenkins` à l'état `stopped`.

Noter le budget restant.

**Fin de projet** (une fois, après la soutenance) : `bash scripts/cleanup.sh --all` détruit aussi l'ensemble `base` et le bucket de rapports.

**Exception :** le bucket d'état `mobyra-tfstate-<compte>` et la table `mobyra-tfstate-lock`, créés par `bootstrap.sh`, ne sont **pas** supprimés par ce script. Si le compte doit être entièrement vidé, les supprimer à la main : console S3 (« Empty », qui supprime aussi les versions, puis « Delete ») et `aws dynamodb delete-table --table-name mobyra-tfstate-lock`. Les laisser en place est sans conséquence pour un nouveau déploiement : `bootstrap.sh` les réutilise.

## 7. Dépannage

| Symptôme | Première commande | Cause probable et action |
|---|---|---|
| `NoRegion` sur une commande `aws` | `export AWS_REGION=us-east-1` | Aucune région par défaut dans le shell (les scripts la définissent eux-mêmes). |
| `ExpiredToken` ou « security token expired » | — | Séance du Lab terminée : relancer le Lab, recopier « AWS Details » dans `~/.aws/credentials`. |
| Résultat qui ne correspond pas au compte attendu | `aws sts get-caller-identity` | Identifiants d'un autre compte : arrêter et comparer avec « AWS Details ». |
| Terraform refuse une action (`AccessDenied`, « not authorized ») | lire le nom de l'action refusée | Limite de `LabRole` : la noter et chercher une ressource ou une action autorisée. |
| `Error acquiring the state lock` | lire l'identifiant (`ID`) et l'opération dans l'erreur | Un `apply` ou un `destroy` précédent a été interrompu. Vérifier qu'aucun Terraform ne tourne (`tasklist \| grep -i terraform`), puis `terraform -chdir=terraform/cluster force-unlock <ID>` (ou `terraform/base`). |
| Le cluster EKS existe encore après un nettoyage interrompu | `aws eks list-clusters`, `aws eks list-nodegroups --cluster-name eks-mobyra` | Débloquer l'état si besoin, puis relancer `cleanup.sh` pour le détruire, ou `cluster-up.sh` pour recréer uniquement les ressources manquantes. |
| `ImagePullBackOff` | `aws ecr list-images --repository-name mobyra-api` | Faire de même pour `mobyra-web` ; relancer `push-images.sh` si `latest` manque. |
| Pod en erreur | `kubectl -n mobyra describe pod NOM` | Lire la section `Events`, puis `kubectl -n mobyra logs NOM`. |
| Volume `Pending` | `kubectl -n mobyra describe pvc` | Vérifier les pods du pilote EBS (`kubectl -n kube-system get pods`) et lire l'action refusée : limite de `LabRole`. |
| Pas d'adresse pour le site | `kubectl -n mobyra describe svc web` | Attendre quelques minutes, puis relire les `Events`. |
| Autoscaling affichant `<unknown>` | `kubectl top pods -n mobyra` | Vérifier l'add-on `metrics-server` et les requêtes de CPU des pods. |
| Pod de supervision en `Pending` | `kubectl -n monitoring describe pod NOM` | Mémoire insuffisante sur les nœuds : lire les `Events`. |
| Jenkins ne démarre pas | `sudo cat /var/log/cloud-init-output.log` (en SSH sur l'instance) | Lire l'erreur de construction du conteneur Jenkins. |
| Jenkins inaccessible après un changement d'adresse IP | `ADMIN_CIDR=NOUVELLE_IP/32 bash scripts/base-up.sh` | Terraform met à jour le groupe de sécurité. |
| Le webhook ne déclenche rien | GitHub, Settings, Webhooks, Recent Deliveries | Vérifier que l'instance Jenkins est démarrée et l'adresse du webhook. |
| Jenkins : erreur 403 sur `git ls-remote` (récupération du dépôt) | Journal du build dans Jenkins | Le jeton GitHub n'a pas la permission « Contents : Read-only » sur le dépôt : le recréer avec cette permission et remplacer l'identifiant. |
| `kubectl apply` : `failed to download openapi: context deadline exceeded` | relancer la commande en échec | Réponse trop lente de l'API Kubernetes pendant la validation. Contournement manuel : ajouter `--validate=false --request-timeout=60s` à la commande. Il n'est pas intégré aux scripts. |
| `Deploy EKS` échoue dans Jenkins | `bash scripts/jenkins-kubeconfig.sh` | Le cluster a été recréé : remplacer l'identifiant `kubeconfig` de Jenkins. |
| `jenkins-kubeconfig.sh: Permission denied` | `ls -la jenkins.kubeconfig` | Le fichier existe déjà en lecture seule : `rm -f jenkins.kubeconfig`, puis relancer le script. |
| SSH refuse la clé | `chmod 400 labsuser.pem` | Permissions trop larges ou mauvaise clé : télécharger de nouveau la clé depuis « AWS Details ». |
| Vente sans événement dans DynamoDB | `kubectl -n mobyra logs deploy/api -c api` | Chercher « Journalisation DynamoDB impossible » ; vérifier la variable `SALES_TABLE`. |
| Budget supérieur à l'estimation | console AWS | Ressource oubliée : contrôler cluster, Load Balancer, volumes et instance Jenkins, puis relancer `cleanup.sh`. |

Si une erreur AWS résiste plus d'une heure : copier l'erreur complète, nettoyer la séance, puis corriger sans cluster allumé.
