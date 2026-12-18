# Express Products API

API Express utilisant MongoDB (stockage) et Redis (cache) avec les produits de [dummyjson.com](https://dummyjson.com/products).

## Prérequis

- Node.js 18+
- MongoDB (par défaut `mongodb://127.0.0.1:27017`)
- Redis (par défaut `redis://127.0.0.1:6379`)

## Installation

```bash
npm install
npm start
```

Variables d'environnement optionnelles : `PORT` (3000), `MONGO_URL`, `DB_NAME` (shop), `REDIS_URL`, `CACHE_TTL` (60 s).

## Endpoints

### `GET /seed/products`
Récupère tous les produits de `dummyjson.com/products` et les ajoute à MongoDB s'ils n'existent pas déjà (clé : `id`). Invalide le cache Redis.

### `GET /products?limit=10&skip=0`
Retourne les produits depuis MongoDB avec pagination (`limit`, `skip`).

Toutes les URLs commençant par `/products` sont mises en cache dans Redis (clé = URL complète, TTL 60 s).
Chaque réponse contient :

- `cache` : `"HIT"` si la réponse vient du cache Redis, `"MISS"` si elle vient de MongoDB
- `duration` : durée de la requête en millisecondes

```json
{ "products": [], "total": 194, "skip": 0, "limit": 10, "cache": "MISS", "duration": "12.34 ms" }
```
