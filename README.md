# Mobyra

Application web de gestion et de vente pour une boutique de smartphones : une vitrine pour les clients et un espace professionnel pour le vendeur.

## Fonctionnalités

**Boutique**
- Catalogue avec recherche, filtres et tri
- Fiche produit avec choix de la couleur et de la capacité
- Réservation par WhatsApp

**Espace professionnel**
- Tableau de bord : chiffre d'affaires, bénéfice, stock et alertes
- Gestion de l'inventaire et des photos
- Caisse, reçus, historique et annulation des ventes
- Rapports et export CSV

## Technologies

| Domaine | Outils |
| --- | --- |
| Application | React 19, FastAPI, MongoDB, nginx |
| Conteneurs et orchestration | Docker, Kubernetes (Amazon EKS) |
| Infrastructure et livraison | Terraform, Jenkins, Trivy |
| Supervision et serverless | Prometheus, Grafana, CloudWatch, SNS, AWS Lambda |

## Démarrage en local

Prérequis : Docker et Docker Compose.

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

## Déploiement sur AWS

Prérequis : AWS CLI, Terraform, kubectl, Helm, Docker et Git Bash ; les identifiants du Learner Lab dans `~/.aws/credentials` ; le fichier `backend/.env` renseigné.

Depuis Git Bash, à la racine du dépôt :

```bash
bash scripts/bootstrap.sh                                  # état distant et budget
ADMIN_CIDR="$(curl -s ifconfig.me)/32" bash scripts/base-up.sh
bash scripts/push-images.sh                                # images dans ECR
bash scripts/cluster-up.sh                                 # cluster et application
GRAFANA_PASSWORD='<mot_de_passe>' bash scripts/monitoring-up.sh  # supervision
bash scripts/cleanup.sh                                    # fin de séance : détruit le cluster
```

La configuration de Jenkins (identifiants, job et webhook) se fait à la main une première fois. Le cluster est facturé à l'heure : toujours le détruire en fin de séance. Étapes détaillées, test de vérification et dépannage : [guide de déploiement AWS](docs/aws.md).

## Choix d'architecture

| Choix | Justification |
| --- | --- |
| Trois composants (`web`, `api`, `mongo`) au lieu de cinq microservices | Une vente modifie directement le stock : un service unique évite la cohérence distribuée. Contrepartie : pas de mise à l'échelle indépendante de chaque fonction. |
| DynamoDB reçoit le journal des ventes | L'application n'a pas de panier. Une panne de DynamoDB ne bloque pas la vente. |
| EKS 1.35 | La version 1.30 n'est plus en support standard et coûte davantage. |
| Scan Trivy en mode rapport | Le rapport est produit à chaque build sans bloquer le pipeline. |

## Structure

```
backend/    API FastAPI
frontend/   Application React et configuration nginx
k8s/        Manifestes Kubernetes
terraform/  Infrastructure AWS
lambda/     Traitement des alarmes
monitoring/ Supervision et alertes
jenkins/    Image du serveur Jenkins
scripts/    Exploitation
docs/       Documentation technique
```

## Documentation

- [Architecture](docs/architecture.md)
- [Choix techniques](docs/choix-techniques.md)
- [Déploiement local](docs/deploiement.md)
- [Déploiement sur AWS](docs/aws.md)
- [Supervision](docs/supervision.md)
- [Post-mortem](docs/post-mortem.md)
- [Sécurité et limites connues](docs/securite.md)