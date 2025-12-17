const express = require("express");
const session = require("express-session");
const pgSession = require("connect-pg-simple")(session);
const path = require("path");
const { Pool } = require("pg");
require("dotenv").config();

const app = express();

// --- Database Connection ---
app.set("trust proxy", 1);
const useSSL = String(process.env.DB_SSL).toLowerCase() === "true";
const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    (process.env.DB_HOST
      ? `postgresql://${process.env.DB_USER}:${process.env.DB_PASSWORD}@${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`
      : undefined),
  ssl: useSSL ? { rejectUnauthorized: false } : false,
});

// --- Test DB Connection on Startup ---
pool.query('SELECT NOW()', (err, res) => {
  if (err) {
    console.error('Database connection failed:', err);
  } else {
    console.log('✓ Connected to PostgreSQL:', res.rows[0]);
  }
});

// --- Middleware ---
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(
  session({
    store: new pgSession({
      pool,
      tableName: "user_sessions",
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET || "change-this-secret-key",
    resave: false,
    saveUninitialized: false,
    name: "sid",
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  })
);
// Register all API routes FIRST
require('./api-routes')(app, pool);

// Serve front-end AFTER API routes
app.use(express.static(path.join(__dirname, "public")));

// --- Start server ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
