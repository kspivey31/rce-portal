#!/usr/bin/env node

/**
 * Database initialization script
 * Run this once to create database, tables and seed initial data
 */

require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// First connect to default postgres database to create our database
const adminPool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: 'postgres',
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

// Then connect to our actual database
const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

async function initializeDatabase() {
  try {
    console.log('🔄 Connecting to AWS RDS...');
    const testRes = await adminPool.query('SELECT NOW()');
    console.log('✅ Connected to PostgreSQL');

    // Create database if it doesn't exist
    console.log('\n📦 Creating database...');
    try {
      await adminPool.query(`CREATE DATABASE "${process.env.DB_NAME}"`);
      console.log(`✅ Database '${process.env.DB_NAME}' created`);
    } catch (err) {
      if (err.code === '42P04') {
        console.log(`ℹ️  Database '${process.env.DB_NAME}' already exists`);
      } else {
        throw err;
      }
    }

    // Close admin connection
    await adminPool.end();

    // Connect to the actual database
    console.log('\n🔄 Connecting to application database...');
    await pool.query('SELECT NOW()');
    console.log('✅ Connected to application database');

    // Read and execute schema.sql
    console.log('\n📝 Creating database schema...');
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
    await pool.query(schemaSql);
    console.log('✅ Schema created successfully');

    // Read and execute seed.sql
    console.log('\n🌱 Seeding initial data...');
    const seedPath = path.join(__dirname, 'seed.sql');
    const seedSql = fs.readFileSync(seedPath, 'utf-8');
    await pool.query(seedSql);
    console.log('✅ Data seeded successfully');

    // Show summary
    console.log('\n📊 Database Summary:');
    const tables = ['employees', 'clients', 'subcontractors', 'projects', 'tasks', 'user_credentials', 'subcontractor_deliverables'];
    for (const table of tables) {
      const result = await pool.query(`SELECT COUNT(*) as count FROM ${table}`);
      console.log(`   ${table}: ${result.rows[0].count} records`);
    }

    console.log('\n✅ Database initialization complete!');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ Error:', err.message);
    console.error(err);
    process.exit(1);
  } finally {
    await adminPool.end().catch(() => {});
    await pool.end().catch(() => {});
  }
}

initializeDatabase();
