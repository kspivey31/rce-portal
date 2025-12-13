// Script to create a user in the database
// Usage: node create-user.js <username> <password> <role> <email> <fullName>

const { Pool } = require("pg");
const bcrypt = require("bcrypt");
require("dotenv").config();

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
});

async function createUser(username, password, role, email, fullName, userId) {
  try {
    // Hash the password
    const passwordHash = await bcrypt.hash(password, 10);
    
    // Insert user
    const result = await pool.query(
      "INSERT INTO users (username, password_hash, role, email, full_name, user_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, username, role, email, full_name, user_id, created_at",
      [username, passwordHash, role, email || null, fullName || null, userId || null]
    );
    
    console.log("✓ User created successfully:");
    console.log(result.rows[0]);
    console.log("\nLogin credentials:");
    console.log(`  Username: ${username}`);
    console.log(`  Password: ${password}`);
    console.log(`  Role: ${role}`);
    console.log(`  User ID: ${userId || 'none'}`);
    
  } catch (err) {
    if (err.code === '23505') {
      console.error("❌ Error: Username already exists");
    } else {
      console.error("❌ Error creating user:", err.message);
    }
  } finally {
    await pool.end();
  }
}

// Get command line arguments
const args = process.argv.slice(2);

if (args.length < 3) {
  console.log("Usage: node create-user.js <username> <password> <role> [email] [fullName] [userId]");
  console.log("\nExample:");
  console.log("  node create-user.js kelsey MySecurePass123 employee kelsey@rce.com \"Kelsey Spivey\" kelsey");
  console.log("  node create-user.js oakridge client123 client oak@example.com \"Oakridge Client\" oakridge");
  console.log("\nRoles: employee, client, subcontractor, admin");
  console.log("\nNote: userId is used to link clients to their projects, employees to tasks, etc.");
  process.exit(1);
}

const [username, password, role, email, fullName, userId] = args;

createUser(username, password, role, email, fullName, userId);
