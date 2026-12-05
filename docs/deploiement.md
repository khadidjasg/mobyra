# Déploiement

## Configuration

| Variable (`backend/.env`) | Rôle |
|---|---|
| `JWT_SECRET` | Signature des sessions |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Accès à l'espace professionnel |
| `DB_NAME` | Nom de la base |
| `S3_BUCKET`, `S3_REGION` | Stockage des photos dans S3 (optionnel) |

Les variables `REACT_APP_CURRENCY`, `REACT_APP_SHOP_NAME`, `REACT_APP_SHOP_PHONE` et `REACT_APP_SHOP_ADDRESS` sont intégrées à la compilation. Les définir dans `frontend/.env.production`, puis reconstruire l'image `web`.

## Exploitation avec Docker Compose

```bash
docker compose up -d --build      # construire et démarrer
docker compose ps                 # état des services
docker compose logs -f api web    # journaux
docker compose down               # arrêter, données conservées
```

`docker compose down -v` supprime aussi la base de données.

## Vérification

1. http://localhost:3000/api/health renvoie `"database":"up"`.
2. La boutique affiche le catalogue et les photos.
3. La connexion à l'espace professionnel réussit.
4. Une vente diminue le stock, son annulation le rétablit.
5. L'actualisation de la page `/admin` ne produit pas d'erreur 404.

## Kubernetes en local (Docker Desktop)

Activer Kubernetes dans Docker Desktop, construire les images avec `docker compose build`, puis :

```bash
docker compose down
kubectl apply -f k8s/base/namespace.yaml
kubectl -n mobyra create secret generic mobyra-secrets --from-env-file=backend/.env
kubectl apply -k k8s/base
kubectl -n mobyra get pods
kubectl -n mobyra exec deploy/api -c api -- python seed.py
```

La boutique répond sur http://localhost. Suppression : `kubectl delete namespace mobyra`.
