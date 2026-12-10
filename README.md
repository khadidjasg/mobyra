# Mobyra

Application web de gestion et de vente pour une boutique de smartphones.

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

React 19, FastAPI, MongoDB, nginx, Docker, Kubernetes (Amazon EKS), Terraform, Jenkins, Trivy, Prometheus, Grafana, AWS Lambda.

## Démarrage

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
|---|---|
| Boutique | http://localhost:3000 |
| Espace professionnel | http://localhost:3000/admin |
| Documentation de l'API | http://localhost:8000/docs |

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
- [Déploiement](docs/deploiement.md)
- [Déploiement sur AWS](docs/aws.md)
- [Post-mortem](docs/post-mortem.md)
- [Sécurité et limites connues](docs/securite.md)

## Validation de reproductibilité (J8 — Compte AWS Lab B)

* **Provisionnement & Déploiement :** Reconstruction complète du cluster EKS via Terraform et déploiement de l'application Mobyra (`scripts/cluster-up.sh`).
* **CI/CD Jenkins :** Mise à jour de l'identifiant `kubeconfig` vers le nouvel endpoint EKS et exécution réussie du pipeline automatisé (build, push ECR, déploiement sur EKS).
* **Supervision (Prometheus & Grafana) :** Déploiement de la stack `kube-prometheus-stack` et des règles d'alerte (`monitoring/alerts.yaml`). Santé de Grafana validée via l'endpoint interne `/api/health` (`"database":"ok"`), l'accès web par `port-forward` ayant été limité par la latence réseau locale.
* **Nettoyage :** Suppression de la stack EKS (`scripts/cluster-down.sh`) et arrêt de l'instance EC2 Jenkins en fin de test.
