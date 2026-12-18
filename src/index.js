const express = require("express");
const { MongoClient } = require("mongodb");
const { createClient } = require("redis");

const PORT = process.env.PORT || 3000;
const MONGO_URL = process.env.MONGO_URL || "mongodb://127.0.0.1:27017";
const DB_NAME = process.env.DB_NAME || "shop";
const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6379";
const CACHE_TTL = Number(process.env.CACHE_TTL || 60); // secondes

const app = express();
const mongo = new MongoClient(MONGO_URL);
const redis = createClient({ url: REDIS_URL });
redis.on("error", (err) => console.error("Redis error:", err.message));

let products;

// Cache Redis pour toutes les URLs commençant par /products
async function cache(req, res, next) {
  const start = process.hrtime.bigint();
  const key = `cache:${req.originalUrl}`;
  const elapsed = () => Number(process.hrtime.bigint() - start) / 1e6;

  try {
    const cached = await redis.get(key);
    if (cached) {
      return res.json({
        ...JSON.parse(cached),
        cache: "HIT",
        duration: `${elapsed().toFixed(2)} ms`,
      });
    }
  } catch (err) {
    console.error("Cache read error:", err.message);
  }

  // MISS : on intercepte res.json pour stocker la réponse puis ajouter cache/duration
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 200) {
      redis.set(key, JSON.stringify(body), { EX: CACHE_TTL }).catch((err) =>
        console.error("Cache write error:", err.message)
      );
    }
    return originalJson({
      ...body,
      cache: "MISS",
      duration: `${elapsed().toFixed(2)} ms`,
    });
  };
  next();
}

// Ajoute les produits dummyjson dans MongoDB s'ils n'existent pas déjà
app.get("/seed/products", async (req, res) => {
  try {
    const response = await fetch("https://dummyjson.com/products?limit=0");
    if (!response.ok) throw new Error(`dummyjson a répondu ${response.status}`);
    const data = await response.json();

    const result = await products.bulkWrite(
      data.products.map((p) => ({
        updateOne: {
          filter: { id: p.id },
          update: { $setOnInsert: p },
          upsert: true,
        },
      }))
    );

    // Les données ont changé : on invalide le cache
    const keys = await redis.keys("cache:/products*");
    if (keys.length) await redis.del(keys);

    res.json({
      total: data.products.length,
      inserted: result.upsertedCount,
      alreadyExisting: data.products.length - result.upsertedCount,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// /products?limit=10&skip=0
app.get("/products", cache, async (req, res) => {
  try {
    const limit = Math.max(parseInt(req.query.limit, 10) || 30, 0);
    const skip = Math.max(parseInt(req.query.skip, 10) || 0, 0);

    const [items, total] = await Promise.all([
      products
        .find({}, { projection: { _id: 0 } })
        .sort({ id: 1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      products.countDocuments(),
    ]);

    res.json({ products: items, total, skip, limit });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function main() {
  await mongo.connect();
  await redis.connect();
  products = mongo.db(DB_NAME).collection("products");
  await products.createIndex({ id: 1 }, { unique: true });
  app.listen(PORT, () => console.log(`API sur http://localhost:${PORT}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
