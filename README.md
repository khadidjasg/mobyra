# Mobyra

**Application web de gestion et de vente pour une boutique de smartphones**

Mobyra propose une vitrine pour les clients et un espace professionnel pour le vendeur. Le projet couvre toute la chaîne DevOps : conteneurisation, infrastructure as code, pipeline CI/CD, orchestration Kubernetes, supervision et alertes serverless.


---

## Sommaire

1. [Fonctionnalités](#fonctionnalités)
2. [Architecture](#architecture)
3. [Technologies](#technologies)
4. [Démarrage en local](#démarrage-en-local)
5. [Déploiement sur AWS](#déploiement-sur-aws)
6. [Reprendre une séance](#reprendre-une-séance)
7. [Pipeline CI/CD](#pipeline-cicd)
8. [Supervision et alertes](#supervision-et-alertes)
9. [Choix d'architecture](#choix-darchitecture)
10. [Sécurité et limites connues](#sécurité-et-limites-connues)
11. [Maîtrise des coûts](#maîtrise-des-coûts)
12. [Structure du dépôt](#structure-du-dépôt)
13. [Documentation](#documentation)

---

## Fonctionnalités

**Boutique (clients)**
- Catalogue avec recherche, filtres et tri
- Fiche produit avec choix de la couleur et de la capacité
- Réservation par WhatsApp

**Espace professionnel (vendeur)**
- Tableau de bord : chiffre d'affaires, bénéfice, stock et alertes
- Gestion de l'inventaire et des photos
- Caisse, reçus, historique et annulation des ventes
- Rapports et export CSV

---

## Architecture

```mermaid
flowchart LR
    U[Utilisateurs] --> LB[Load Balancer AWS]

    subgraph EKS["Amazon EKS · namespace mobyra"]
        WEB["web<br/>nginx + React<br/>2 à 5 pods (HPA)"]
        API["api<br/>FastAPI"]
        MONGO[("MongoDB<br/>StatefulSet + volume EBS")]
        WEB --> API --> MONGO
    end
    LB --> WEB
    API -.->|événement de vente| DDB[(DynamoDB<br/>mobyra-sales-events)]

    subgraph CICD["Intégration et déploiement continus"]
        GH[GitHub] --> J[Jenkins<br/>EC2] --> T[Tests] --> B[Build Docker] --> TR[Trivy] --> ECR[Amazon ECR]
    end
    ECR --> EKS

    subgraph SUP["Supervision et alerte"]
        P[Prometheus] --> G[Grafana]
        CW[CloudWatch<br/>alarme CPU] --> SNS[SNS] --> L[Lambda<br/>mobyra-incident]
        L --> DDB2[(DynamoDB<br/>mobyra-incidents)]
        L --> S3[(S3<br/>rapports JSON)]
    end

    TF[Terraform] -. crée l'infrastructure .-> EKS
```

**Parcours d'une requête.** Le navigateur contacte le Load Balancer, créé automatiquement par le Service Kubernetes de type `LoadBalancer`. Il transmet le trafic aux pods `web` (nginx). nginx sert l'interface React et relaie `/api` et `/uploads` vers le pod `api` (FastAPI), qui interroge MongoDB et écrit chaque vente dans DynamoDB. Seul `web` est exposé : `api` et `mongo` restent internes au cluster.

### Composants

| Composant | Nature | Rôle |
| --- | --- | --- |
| `web` | Deployment (2 à 5 pods, HPA) | nginx et interface React compilée ; relais vers l'API |
| `api` | Deployment (1 pod) | API FastAPI, exécutée avec l'utilisateur non privilégié 10001 |
| `mongo` | StatefulSet (1 pod) | MongoDB 7 avec volume persistant de 2 Gio |
| Jenkins | Instance EC2 `t3.small` | Pipeline CI/CD, adresse IP fixe |
| Registre | Amazon ECR | Dépôts `mobyra-api` et `mobyra-web` |
| Données managées | DynamoDB et S3 | Journal des ventes, incidents, rapports d'incident |
| Supervision | Namespace `monitoring` | Prometheus, Alertmanager, Grafana |

---

## Technologies

| Domaine | Outils |
| --- | --- |
| Application | React 19, FastAPI, MongoDB, nginx |
| Conteneurs et orchestration | Docker, Docker Compose, Kubernetes (Amazon EKS), Kustomize |
| Infrastructure et livraison | Terraform, Jenkins, Trivy, Amazon ECR |
| Supervision et serverless | Prometheus, Grafana, Helm, CloudWatch, SNS, AWS Lambda, DynamoDB, S3 |

---

## Démarrage en local

**Prérequis :** Docker et Docker Compose.

```bash
cp backend/.env.example backend/.env
```

Renseigner `JWT_SECRET` et `ADMIN_PASSWORD` dans `backend/.env`, puis :

```bash
docker compose up -d --build
docker compose exec api python seed.py   # données de démonstration
```

| Service | Adresse |
| --- | --- |
| Boutique | http://localhost:3000 |
| Espace professionnel | http://localhost:3000/admin |
| Documentation de l'API | http://localhost:8000/docs |

**Tests automatisés :**

```bash
docker build --target test -t mobyra-api:test backend
```

---

## Déploiement sur AWS

### Prérequis

- AWS CLI, Terraform, kubectl, Helm, Docker et Git Bash
- Un compte **AWS Academy Learner Lab** démarré, avec ses identifiants temporaires copiés dans `~/.aws/credentials`
- Le fichier `backend/.env` renseigné (il n'est jamais versionné)

Vérifier l'identité utilisée avant de commencer :

```bash
aws sts get-caller-identity
```

### Première installation

Depuis Git Bash, à la racine du dépôt :

```bash
bash scripts/bootstrap.sh                                         # état distant Terraform et budget
ADMIN_CIDR="$(curl -s ifconfig.me)/32" bash scripts/base-up.sh    # socle durable
bash scripts/push-images.sh                                       # images dans ECR
bash scripts/cluster-up.sh                                        # cluster EKS et application
GRAFANA_PASSWORD='<mot_de_passe>' bash scripts/monitoring-up.sh  # supervision
```

| Script | Effet |
| --- | --- |
| `bootstrap.sh` | Crée le bucket S3 d'état, le bucket de rapports, la table de verrou et un budget avec alerte |
| `base-up.sh` | Crée le réseau (VPC), les registres ECR, les tables DynamoDB, SNS, Lambda et l'instance Jenkins |
| `push-images.sh` | Construit et publie les images `mobyra-api` et `mobyra-web` dans ECR |
| `cluster-up.sh` | Crée le cluster EKS (environ 15 à 20 minutes), déploie l'application et charge les données de démonstration |
| `monitoring-up.sh` | Installe Prometheus, Alertmanager et Grafana, avec les règles d'alerte |
| `cleanup.sh` | Détruit le cluster et la supervision (`--all` en fin de projet) |

La configuration de Jenkins (identifiants, job et webhook GitHub) se fait à la main une première fois.

### Vérifier le déploiement

À la fin de `cluster-up.sh`, l'adresse du Load Balancer s'affiche. Vérifier ensuite :

```bash
kubectl -n mobyra get pods,svc,hpa
```

- Les pods `web`, `api` et `mongo` sont en `Running`
- La boutique s'affiche à l'adresse du Load Balancer (en `http://`)
- `/api/health` renvoie `{"status":"ok","database":"up"}`
- L'espace professionnel est accessible sur `/admin`

### Accéder à Grafana

```bash
kubectl -n monitoring port-forward svc/monitoring-grafana 3001:80
```

Ouvrir http://localhost:3001 (utilisateur `admin`, mot de passe : valeur de `GRAFANA_PASSWORD`).

---

## Reprendre une séance

Le projet est découpé en deux ensembles Terraform : le **socle durable** (réseau, ECR, tables, Jenkins, images) est conservé, et le **cluster** est éphémère. D'une séance à l'autre, seuls le cluster et la supervision sont recréés.

Si `bootstrap.sh`, `base-up.sh` et `push-images.sh` ont déjà été exécutés, et que seul `cleanup.sh` (sans `--all`) a été lancé :

```bash
aws sts get-caller-identity                                        # vérifier les identifiants
bash scripts/cluster-up.sh                                         # recréer le cluster et l'application
GRAFANA_PASSWORD='<mot_de_passe>' bash scripts/monitoring-up.sh
bash scripts/jenkins-kubeconfig.sh                                 # regénérer l'accès de Jenkins au nouveau cluster
```

Ensuite :

1. Démarrer l'instance EC2 `mobyra-jenkins` si elle est arrêtée (son adresse IP est fixe, le webhook reste valable).
2. Dans Jenkins, remplacer l'identifiant `kubeconfig` par le nouveau fichier `jenkins.kubeconfig`. Sans cela, l'étape *Deploy EKS* échoue sur un cluster recréé.

Si l'adresse IP de l'administrateur a changé (Jenkins inaccessible), mettre à jour la règle de sécurité :

```bash
ADMIN_CIDR="$(curl -s ifconfig.me)/32" bash scripts/base-up.sh
```

> **Important :** le cluster est facturé à l'heure (environ 0,24 $/h). Toujours le détruire en fin de séance avec `bash scripts/cleanup.sh`.

---

## Pipeline CI/CD

À chaque `git push` sur GitHub, un webhook déclenche Jenkins. Le pipeline est décrit dans le `Jenkinsfile`, versionné avec le code. Les étapes s'exécutent l'une après l'autre : si l'une échoue, la suivante ne démarre pas.

| # | Étape | Description |
| --- | --- | --- |
| 1 | **Tests** | Les tests de l'API (pytest) doivent réussir |
| 2 | **Build** | Construction des images `api` et `web`, étiquetées `NUMÉRO_DE_BUILD-COMMIT` |
| 3 | **Scan Trivy** | Analyse des vulnérabilités HIGH et CRITICAL des images |
| 4 | **Push ECR** | Publication des images dans Amazon ECR |
| 5 | **Deploy EKS** | Mise à jour des déploiements du cluster |

**Retour arrière automatique.** Si le déploiement ne devient pas disponible dans le délai imparti, le pipeline exécute `kubectl rollout undo` sur `api` et `web` : le site continue de fonctionner avec la version précédente.

---

## Supervision et alertes

**Dans le cluster : Prometheus et Grafana.** Prometheus collecte les métriques, Grafana les affiche. Deux règles d'alerte personnalisées (`monitoring/alerts.yaml`) :

| Alerte | Condition |
| --- | --- |
| `PodCrashLooping` | Un pod de Mobyra redémarre en boucle pendant 1 minute |
| `DeploymentUnavailable` | Un déploiement n'a plus aucun réplica disponible |

**Chaîne d'alerte serverless.** Une alarme CloudWatch surveille le CPU moyen des nœuds :

```
CloudWatch (mobyra-node-cpu, CPU > 75 %)
      │
      ▼
SNS (mobyra-alerts)
      │
      ▼
Lambda (mobyra-incident)
      ├──► DynamoDB : incident enregistré (mobyra-incidents)
      └──► S3 : rapport JSON dans incidents/AAAA/MM/JJ/
```

Pour tester toute la chaîne sans surcharger les nœuds, forcer l'état de l'alarme :

```bash
aws cloudwatch set-alarm-state --alarm-name mobyra-node-cpu --state-value ALARM --state-reason test
```

**Mise à l'échelle.** Le HorizontalPodAutoscaler maintient le CPU de `web` autour de 60 % avec 2 à 5 réplicas. Pour l'observer :

```bash
bash scripts/load-test.sh
kubectl -n mobyra get hpa -w
```

---

## Choix d'architecture

| Choix | Justification |
| --- | --- |
| Trois composants (`web`, `api`, `mongo`) au lieu de plusieurs microservices | Une vente modifie directement le stock : un service unique évite la cohérence distribuée. Contrepartie : pas de mise à l'échelle indépendante de chaque fonction. |
| Deux ensembles Terraform (`base` et `cluster`) | EKS est facturé à l'heure : il est créé et détruit à chaque séance, tandis que le reste est conservé. |
| Pas de NAT Gateway | Environ 35 $/mois, soit une part importante du budget de 50 $. Les nœuds sont en sous-réseaux publics, avec des groupes de sécurité restrictifs. |
| MongoDB en StatefulSet | Le pod garde son identité et son disque (volume EBS gp3). |
| DynamoDB reçoit le journal des ventes | L'application n'a pas de panier. Une panne de DynamoDB ne bloque pas la vente, qui reste enregistrée dans MongoDB. |
| Une seule instance d'API, stratégie `Recreate` | Les photos sont sur un volume EBS attachable à un seul nœud. Les stocker dans S3 permettrait plusieurs instances. |
| EKS 1.35 | Version en support standard (jusqu'en mars 2027). Une version hors support coûte environ 0,60 $/h au lieu de 0,10 $/h pour le plan de contrôle. |
| Scan Trivy en mode rapport (`--exit-code 0`) | Le rapport est produit à chaque build sans bloquer le pipeline, qu'une faille sans correctif ne doit pas arrêter. |
| Rôle `LabRole` partout | Contrainte du Learner Lab, qui interdit de créer des rôles IAM. |
| SNS entre l'alarme et Lambda | Découple l'alarme de ses consommateurs : on peut ajouter des abonnés sans la modifier. |

---

## Sécurité et limites connues

**Mesures en place**
- Aucun secret dans Git (`backend/.env`, clés `.pem`, `jenkins.kubeconfig` et identifiants AWS sont dans `.gitignore`)
- Seul le service `web` est exposé ; `api` et `mongo` sont en `ClusterIP`
- Conteneurs `api` (UID 10001) et `mongo` (UID 999) sans privilèges root
- Jenkins : port 8080 limité à l'administrateur et à GitHub, SSH limité à l'administrateur
- Droits Kubernetes minimaux pour Jenkins (RBAC limité au namespace `mobyra`)
- Authentification de l'API par JWT (expiration 12 h), 5 tentatives de connexion maximum par adresse
- Jeton GitHub limité à un dépôt, en lecture seule

**Limites connues** (détail dans [docs/securite.md](docs/securite.md))
- Pas de HTTPS : un certificat et un nom de domaine seraient nécessaires
- MongoDB sans authentification, protégé uniquement par son absence d'exposition
- Une seule instance d'API et de MongoDB : pas de haute disponibilité
- Trivy ne bloque pas le pipeline
- `LabRole` est partagé par tous les composants, contrairement au principe du moindre privilège

**Pistes d'amélioration :** HTTPS avec certificat, authentification MongoDB, photos dans S3, Trivy bloquant sur les failles critiques corrigibles, sauvegarde automatique de MongoDB vers S3, alertes supplémentaires (mémoire).

---

## Maîtrise des coûts

Le Learner Lab impose un budget de **50 $**.

- Cluster éphémère (environ 0,24 $/h), détruit après chaque séance
- Instance Jenkins arrêtée entre les séances
- Aucune NAT Gateway
- Budget AWS avec alerte à 80 %, créé par `bootstrap.sh`

Un cluster oublié pendant 24 heures coûterait environ 6 $ : vérifier dans la console AWS, après `cleanup.sh`, qu'il ne reste aucun cluster EKS, aucun Load Balancer et aucun volume EBS « available ».

---

## Structure du dépôt

```
backend/      API FastAPI (app/, tests/, seed.py, Dockerfile multi-étapes)
frontend/     Application React et configuration nginx
k8s/          Manifestes Kubernetes (base, aws, ci)
terraform/    Infrastructure AWS (base : durable · cluster : éphémère)
lambda/       Fonction mobyra-incident (traitement des alarmes)
monitoring/   Valeurs Helm, règles d'alerte, tableau de bord Grafana
jenkins/      Image du serveur Jenkins
scripts/      Scripts d'exploitation
docs/         Documentation technique
```

---

## Documentation

- [Architecture](docs/architecture.md)
- [Choix techniques](docs/choix-techniques.md)
- [Déploiement local](docs/deploiement.md)
- [Déploiement sur AWS](docs/aws.md)
- [Supervision](docs/supervision.md)
- [Post-mortem](docs/post-mortem.md)
- [Sécurité et limites connues](docs/securite.md)