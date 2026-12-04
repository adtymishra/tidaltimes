require("dotenv").config();

const path = require("path");
const crypto = require("crypto");
const express = require("express");
const helmet = require("helmet");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const { body, param, validationResult } = require("express-validator");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

for (const key of ["DB_HOST", "DB_USER", "DB_NAME", "SESSION_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD"]) {
  if (!process.env[key]) throw new Error(`Missing ${key} in your .env file.`);
}
if (process.env.SESSION_SECRET.length < 32) {
  throw new Error("SESSION_SECRET must be a random string of at least 32 characters.");
}

const dbConfig = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: "utf8mb4"
};
const db = mysql.createPool(dbConfig);

const sessionStore = new MySQLStore({
  host: dbConfig.host,
  port: dbConfig.port,
  user: dbConfig.user,
  password: dbConfig.password,
  database: dbConfig.database,
  clearExpired: true,
  checkExpirationInterval: 15 * 60 * 1000,
  expiration: 4 * 60 * 60 * 1000,
  createDatabaseTable: true,
  schema: { tableName: "sessions" }
});

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

async function initialiseDatabase() {
  await db.execute(`CREATE TABLE IF NOT EXISTS admins (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.execute(`CREATE TABLE IF NOT EXISTS articles (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    category VARCHAR(40) NOT NULL,
    excerpt VARCHAR(350) NOT NULL,
    content TEXT NOT NULL,
    image_url VARCHAR(1000) NOT NULL DEFAULT '',
    author VARCHAR(80) NOT NULL DEFAULT 'TidalTimes Desk',
    published TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_articles_published_created (published, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.execute(`CREATE TABLE IF NOT EXISTS subscribers (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
}

async function initialiseAdmin() {
  const email = process.env.ADMIN_EMAIL.toLowerCase().trim();
  const [rows] = await db.execute("SELECT id FROM admins WHERE email = ? LIMIT 1", [email]);
  if (!rows.length) {
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
    await db.execute("INSERT INTO admins (email, password_hash) VALUES (?, ?)", [email, hash]);
    console.log(`Initial admin account created for ${email}`);
  }
}

async function seedArticles() {
  const [counts] = await db.execute("SELECT COUNT(*) AS count FROM articles");
  if (Number(counts[0].count) > 0) return;
  const samples = [
    {
      title: "Global Shipping Enters a New Era of Digital Transformation",
      slug: "global-shipping-digital-transformation",
      category: "Shipping",
      excerpt: "Connected fleets, smarter ports and better data are reshaping the maritime supply chain.",
      content: "The maritime industry is investing in digital tools that help operators make better-informed decisions. From port planning to fleet monitoring, connected systems are becoming an important part of modern shipping. Industry leaders continue to focus on reliability, efficiency and responsible innovation.",
      image_url: "https://images.unsplash.com/photo-1494412519320-aa613dfb7738?auto=format&fit=crop&w=1200&q=85",
      author: "TidalTimes Editorial"
    },
    {
      title: "Ports Prepare for the Next Generation of Smart Logistics",
      slug: "ports-smart-logistics",
      category: "Ports",
      excerpt: "Automation and real-time information are changing how cargo moves through busy terminals.",
      content: "Ports are modernising operations with better scheduling, data sharing and equipment monitoring. These changes can improve coordination between terminals, carriers and logistics partners while supporting long-term capacity planning.",
      image_url: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=85",
      author: "TidalTimes Desk"
    },
    {
      title: "Cleaner Marine Technology Moves Up the Industry Agenda",
      slug: "cleaner-marine-technology",
      category: "Environment",
      excerpt: "Shipowners and technology providers are exploring practical routes to lower-emission operations.",
      content: "The transition to cleaner maritime operations includes efficiency improvements, alternative fuels, shore power and new vessel designs. The right approach depends on vessel type, route, infrastructure and the availability of suitable technology.",
      image_url: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=85",
      author: "TidalTimes Editorial"
    }
  ];
  for (const row of samples) {
    await db.execute(`INSERT INTO articles
      (title, slug, category, excerpt, content, image_url, author, published)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    [row.title, row.slug, row.category, row.excerpt, row.content, row.image_url, row.author]);
  }
}

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "https:", "data:"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: isProduction ? [] : null
    }
  }
}));
app.use(express.json({ limit: "30kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));
app.use(session({
  name: "tidaltimes.sid",
  store: sessionStore,
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: "strict",
    maxAge: 1000 * 60 * 60 * 4
  }
}));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again later." }
});
const newsletterLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ error: "Please check the submitted information.", details: errors.array() });
  next();
}
function requireAdmin(req, res, next) {
  if (!req.session.adminId) return res.status(401).json({ error: "Authentication required." });
  next();
}
function requireCsrf(req, res, next) {
  const token = req.get("x-csrf-token");
  const expected = req.session.csrfToken;
  if (!expected || !token || Buffer.byteLength(token) !== Buffer.byteLength(expected) ||
      !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))) {
    return res.status(403).json({ error: "Invalid security token. Refresh and try again." });
  }
  next();
}
function makeSlug(value) {
  return value.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90);
}
function safeArticle(row) {
  return {
    id: row.id, title: row.title, slug: row.slug, category: row.category,
    excerpt: row.excerpt, content: row.content, imageUrl: row.image_url,
    author: row.author, createdAt: row.created_at
  };
}

app.get("/api/health", (req, res) => res.json({ status: "ok", service: "TidalTimes API", database: "MySQL" }));

app.get("/api/articles", asyncHandler(async (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category.trim().slice(0, 40) : "";
  const [rows] = category
    ? await db.execute("SELECT * FROM articles WHERE published = 1 AND category = ? ORDER BY created_at DESC LIMIT 50", [category])
    : await db.execute("SELECT * FROM articles WHERE published = 1 ORDER BY created_at DESC LIMIT 50");
  res.json({ articles: rows.map(safeArticle) });
}));

app.get("/api/articles/:slug", param("slug").isSlug().isLength({ max: 100 }), validateRequest,
  asyncHandler(async (req, res) => {
    const [rows] = await db.execute("SELECT * FROM articles WHERE slug = ? AND published = 1 LIMIT 1", [req.params.slug]);
    if (!rows.length) return res.status(404).json({ error: "Article not found." });
    res.json({ article: safeArticle(rows[0]) });
  })
);

app.post("/api/newsletter", newsletterLimiter,
  body("email").isEmail().normalizeEmail().isLength({ max: 254 }), validateRequest,
  asyncHandler(async (req, res) => {
    try {
      await db.execute("INSERT INTO subscribers (email) VALUES (?)", [req.body.email]);
      res.status(201).json({ message: "Thanks for subscribing to TidalTimes." });
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "This email is already subscribed." });
      throw error;
    }
  })
);

app.get("/api/admin/csrf", (req, res) => {
  req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  res.json({ csrfToken: req.session.csrfToken });
});

app.post("/api/admin/login", loginLimiter, requireCsrf,
  body("email").isEmail().normalizeEmail(),
  body("password").isString().isLength({ min: 1, max: 200 }), validateRequest,
  asyncHandler(async (req, res, next) => {
    const [rows] = await db.execute("SELECT * FROM admins WHERE email = ? LIMIT 1", [req.body.email]);
    const admin = rows[0];
    const valid = admin && await bcrypt.compare(req.body.password, admin.password_hash);
    if (!valid) return res.status(401).json({ error: "Invalid email or password." });
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.adminId = admin.id;
      req.session.csrfToken = crypto.randomBytes(32).toString("hex");
      res.json({ message: "Logged in successfully.", csrfToken: req.session.csrfToken });
    });
  })
);

app.get("/api/admin/me", requireAdmin, asyncHandler(async (req, res) => {
  const [rows] = await db.execute("SELECT email FROM admins WHERE id = ? LIMIT 1", [req.session.adminId]);
  res.json({ admin: rows[0] || null });
}));
app.post("/api/admin/logout", requireAdmin, requireCsrf, (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("tidaltimes.sid");
    res.json({ message: "Logged out." });
  });
});

app.get("/api/admin/articles", requireAdmin, asyncHandler(async (req, res) => {
  const [rows] = await db.execute("SELECT * FROM articles ORDER BY created_at DESC LIMIT 100");
  res.json({ articles: rows.map(safeArticle) });
}));

const articleRules = [
  body("title").trim().isLength({ min: 5, max: 180 }),
  body("category").trim().isIn(["Shipping", "Offshore", "Ports", "Cruise", "Shipbuilding", "Technology", "Environment", "Business"]),
  body("excerpt").trim().isLength({ min: 10, max: 350 }),
  body("content").trim().isLength({ min: 20, max: 20000 }),
  body("imageUrl").optional({ values: "falsy" }).isURL({ protocols: ["http", "https"], require_protocol: true }).isLength({ max: 1000 }),
  body("author").optional().trim().isLength({ max: 80 })
];

app.post("/api/admin/articles", requireAdmin, requireCsrf, articleRules, validateRequest,
  asyncHandler(async (req, res) => {
    const slugBase = makeSlug(req.body.title) || `story-${Date.now()}`;
    let slug = slugBase;
    let suffix = 2;
    while (true) {
      const [existing] = await db.execute("SELECT id FROM articles WHERE slug = ? LIMIT 1", [slug]);
      if (!existing.length) break;
      slug = `${slugBase}-${suffix++}`;
    }
    const [result] = await db.execute(`INSERT INTO articles
      (title, slug, category, excerpt, content, image_url, author, published)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    [req.body.title.trim(), slug, req.body.category, req.body.excerpt.trim(),
      req.body.content.trim(), req.body.imageUrl || "", (req.body.author || "TidalTimes Desk").trim()]);
    const [rows] = await db.execute("SELECT * FROM articles WHERE id = ? LIMIT 1", [result.insertId]);
    res.status(201).json({ article: safeArticle(rows[0]) });
  })
);

app.delete("/api/admin/articles/:id", requireAdmin, requireCsrf,
  param("id").isInt({ min: 1 }), validateRequest,
  asyncHandler(async (req, res) => {
    const [result] = await db.execute("DELETE FROM articles WHERE id = ?", [Number(req.params.id)]);
    if (!result.affectedRows) return res.status(404).json({ error: "Article not found." });
    res.json({ message: "Article deleted." });
  })
);

app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

async function start() {
  await db.query("SELECT 1");
  await initialiseDatabase();
  await initialiseAdmin();
  await seedArticles();
  app.listen(PORT, () => console.log(`TidalTimes running at http://localhost:${PORT}`));
}

start().catch(async (error) => {
  console.error("Startup failed:", error.message);
  console.error("Check that XAMPP MySQL is running and the DB settings in .env are correct.");
  await db.end().catch(() => {});
  process.exit(1);
});
