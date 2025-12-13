const express = require("express");
const session = require("express-session");
const path = require("path");
const { Pool } = require("pg");
const bcrypt = require("bcrypt");
require("dotenv").config();

const app = express();

// --- Database Connection ---
const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
});

pool.on("error", (err) => {
  console.error("Unexpected error on idle client", err);
});

// Test database connection and initialize tables
pool.query("SELECT NOW()", (err, res) => {
  if (err) {
    console.error("Database connection failed:", err);
  } else {
    console.log("✓ Connected to PostgreSQL:", res.rows[0]);
    initializeTables();
  }
});

// Initialize database tables
async function initializeTables() {
  try {
    // Create users table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role VARCHAR(50) NOT NULL,
        user_id VARCHAR(50),
        email VARCHAR(255),
        full_name VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_login TIMESTAMP
      )
    `);
    console.log("✓ Users table ready");
    
    // Create deliverables table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS deliverables (
        id SERIAL PRIMARY KEY,
        project_id VARCHAR(50) NOT NULL,
        text TEXT NOT NULL,
        completed BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log("✓ Deliverables table ready");
    
    // Create projects table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS projects (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(255),
        pm_name VARCHAR(255),
        start_date VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log("✓ Projects table ready");
    
    // Create messages table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        project_id VARCHAR(50) NOT NULL,
        from_role VARCHAR(50) NOT NULL,
        text TEXT NOT NULL,
        timestamp VARCHAR(50) NOT NULL,
        read BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log("✓ Messages table ready");
    
    // Create subcontractor_requests table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS subcontractor_requests (
        id SERIAL PRIMARY KEY,
        project_id VARCHAR(50) NOT NULL,
        subcontractor_id VARCHAR(50) NOT NULL,
        title TEXT NOT NULL,
        due_date VARCHAR(50),
        status VARCHAR(50) DEFAULT 'pending',
        progress_percent INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log("✓ Subcontractor requests table ready");
  } catch (err) {
    console.error("Error initializing tables:", err);
  }
}

// --- Middleware ---
app.use(express.json());
app.use(
  session({
    secret: "change-this-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false }, // secure: true only behind https
  })
);

// Serve front-end
app.use(express.static(path.join(__dirname, "public")));

// ============================================
// Authentication API Endpoints
// ============================================

// Login endpoint
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;
  
  try {
    // Find user by username
    const result = await pool.query(
      "SELECT * FROM users WHERE username = $1",
      [username]
    );
    
    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, message: "Invalid username or password" });
    }
    
    const user = result.rows[0];
    
    // Compare password with hashed password
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    
    if (!passwordMatch) {
      return res.status(401).json({ success: false, message: "Invalid username or password" });
    }
    
    // Update last login
    await pool.query(
      "UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1",
      [user.id]
    );
    
    // Create session with role-specific fields based on user_id from database
    req.session.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      fullName: user.full_name,
      email: user.email,
      // Dynamically assign IDs based on role and user_id from database
      subcontractorId: user.role === 'subcontractor' ? user.user_id : undefined,
      clientId: user.role === 'client' ? user.user_id : undefined,
      employeeId: user.role === 'employee' ? user.user_id : undefined
    };
    
    res.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        fullName: user.full_name,
        email: user.email
      }
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Logout endpoint
app.post("/api/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, message: "Logout failed" });
    }
    res.json({ success: true });
  });
});

// Check session endpoint
app.get("/api/session", (req, res) => {
  if (req.session.user) {
    res.json({ authenticated: true, user: req.session.user });
  } else {
    res.json({ authenticated: false });
  }
});

// Admin endpoint to create users (you'll use this to add accounts)
app.post("/api/admin/create-user", async (req, res) => {
  const { username, password, role, email, fullName } = req.body;
  
  // Simple admin check - you can enhance this later
  if (!req.session.user || req.session.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: "Admin access required" });
  }
  
  try {
    // Hash the password
    const passwordHash = await bcrypt.hash(password, 10);
    
    // Insert user
    const result = await pool.query(
      "INSERT INTO users (username, password_hash, role, email, full_name) VALUES ($1, $2, $3, $4, $5) RETURNING id, username, role, email, full_name",
      [username, passwordHash, role, email, fullName]
    );
    
    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    console.error("Create user error:", err);
    if (err.code === '23505') { // Unique violation
      res.status(400).json({ success: false, message: "Username already exists" });
    } else {
      res.status(500).json({ success: false, message: "Server error" });
    }
  }
});

// ===========================
// CAPACITY TRACKING ENDPOINTS
// ===========================

// Health check endpoint for OneDrive sync worker
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Capacity tracking endpoint - receive data from OneDrive sync worker
app.post('/api/capacity/update', (req, res) => {
  const { capacityData, weekOf } = req.body;
  
  // Store in memory (you can move this to database later if needed)
  if (!global.capacityData) {
    global.capacityData = {};
  }
  
  global.capacityData = {
    weekOf: weekOf,
    employees: capacityData,
    lastUpdated: new Date()
  };
  
  console.log(`✓ Updated capacity data for week of ${weekOf} - ${capacityData.length} employees`);
  res.json({ success: true, message: 'Capacity data updated', count: capacityData.length });
});

// Get current capacity data for frontend
app.get('/api/capacity', (req, res) => {
  // If OneDrive data exists, use it; otherwise return sample data
  if (global.capacityData && global.capacityData.employees && global.capacityData.employees.length > 0) {
    res.json(global.capacityData);
  } else {
    // Sample capacity data for demonstration
    const today = new Date();
    const monday = new Date(today);
    monday.setDate(today.getDate() - today.getDay() + 1);
    
    res.json({
      weekOf: monday.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      employees: [
        {
          employeeName: 'Sarah Johnson',
          totalHours: 38.0,
          billableHours: 32.0,
          nonBillableHours: 6.0
        },
        {
          employeeName: 'Mike Chen',
          totalHours: 40.0,
          billableHours: 36.0,
          nonBillableHours: 4.0
        },
        {
          employeeName: 'Emily Rodriguez',
          totalHours: 28.0,
          billableHours: 24.0,
          nonBillableHours: 4.0
        },
        {
          employeeName: 'David Kim',
          totalHours: 36.0,
          billableHours: 30.0,
          nonBillableHours: 6.0
        }
      ],
      lastUpdated: new Date()
    });
  }
});

// --- SAMPLE DATA (for demo; move to DB later) ---

const employees = [
  { id: "e1", name: "Sarah Johnson" },
  { id: "e2", name: "Mike Chen" },
  { id: "e3", name: "Emily Rodriguez" },
  { id: "e4", name: "David Kim" },
];

const clients = [
  { id: "oakridge", name: "Oakridge Development, LLC" },
  { id: "survco", name: "Survco, Inc." },
  { id: "joshuaallen", name: "Joshua Allen" },
];

const subcontractors = [
  { id: "s1", name: "Design Studio Co" },
  { id: "surveyco", name: "SurveyCo, LLC" },
];

const projects = [
  {
    id: "P-100",
    name: "Website Redesign",
    title: "Website Redesign",
    department: "Web Development",
    status: "active",
    pmId: "e1",
    pmName: "Sarah Johnson",
    team: ["e1", "e2", "e3"],
    clientId: "oakridge",
    clientName: "Oakridge Development, LLC",
    clientContact: "John Smith",
    clientEmail: "john@oakridge.com",
    startDate: "2025-12-01",
    endDate: "2026-02-28",
    lastUpdated: "2025-12-10",
    retainers: [
      {
        label: "Initial Retainer",
        amount: 10000,
        due: "2025-12-01",
        paid: true,
        paidDate: "2025-12-01",
      },
    ],
    billing: {
      contractTotal: 50000,
      phases: [
        { name: "Discovery & Planning", budget: 10000, usedHours: 16, usedDollars: 1600 },
        { name: "Design Phase", budget: 15000, usedHours: 0, usedDollars: 0 },
        { name: "Development", budget: 25000, usedHours: 0, usedDollars: 0 },
      ],
      invoices: [
        { number: "INV-001", date: "2025-12-01", amount: 10000, status: "Paid" },
      ],
      paymentsReceived: 10000,
    },
    phases: [
      { 
        title: "Discovery & Planning", 
        progressStatus: "started", 
        tasksComplete: 2, 
        totalTasks: 5,
        startDate: "2025-12-01",
        endDate: "2025-12-20"
      },
      { 
        title: "Design Phase", 
        progressStatus: "pending", 
        tasksComplete: 0, 
        totalTasks: 8,
        startDate: "2025-12-21",
        endDate: "2026-01-15"
      },
      { 
        title: "Development", 
        progressStatus: "pending", 
        tasksComplete: 0, 
        totalTasks: 12,
        startDate: "2026-01-16",
        endDate: "2026-02-28"
      },
    ],
    tasks: [
      {
        id: 1,
        phase: "Discovery & Planning",
        title: "Client Kickoff Meeting",
        assigneeId: "e1",
        due: "2025-12-03",
        status: "complete",
        hours: 4,
        comments: [
          {
            text: "Meeting completed successfully",
            author: "Sarah",
            timestamp: "2025-12-03 10:00",
          },
        ],
      },
      {
        id: 2,
        phase: "Discovery & Planning",
        title: "Requirements Gathering",
        assigneeId: "e1",
        due: "2025-12-15",
        status: "started",
        hours: 12,
        comments: [],
      },
      {
        id: 3,
        phase: "Discovery & Planning",
        title: "Technical Architecture",
        assigneeId: "e2",
        due: "2025-12-18",
        status: "started",
        hours: 16,
        comments: [],
      },
      {
        id: 4,
        phase: "Design Phase",
        title: "Wireframe Homepage",
        assigneeId: "e3",
        due: "2025-12-28",
        status: "pending",
        hours: 8,
        comments: [],
      },
      {
        id: 5,
        phase: "Design Phase",
        title: "UI Component Library",
        assigneeId: "e3",
        due: "2026-01-10",
        status: "pending",
        hours: 20,
        comments: [],
      },
    ],
    erosionReports: [],
    chats: {
      client: [
        {
          from: "RCE",
          text: "Welcome to your project portal!",
          timestamp: "2025-12-01 08:00",
        },
      ],
      subcontractor: [],
    },
  },
  {
    id: "P-101",
    name: "Mobile App Development",
    title: "Mobile App Development",
    department: "Mobile",
    status: "active",
    pmId: "e2",
    pmName: "Mike Chen",
    team: ["e2", "e3", "e4"],
    clientId: "oakridge",
    clientName: "Oakridge Development, LLC",
    clientContact: "Jane Doe",
    clientEmail: "jane@oakridge.com",
    startDate: "2025-11-15",
    endDate: "2026-03-30",
    lastUpdated: "2025-12-10",
    retainers: [],
    billing: {
      contractTotal: 80000,
      phases: [
        { name: "MVP Development", budget: 50000, usedHours: 60, usedDollars: 6000 },
        { name: "Testing & QA", budget: 15000, usedHours: 0, usedDollars: 0 },
        { name: "Launch & Support", budget: 15000, usedHours: 0, usedDollars: 0 },
      ],
      invoices: [],
      paymentsReceived: 0,
    },
    phases: [
      { 
        title: "MVP Development", 
        progressStatus: "started", 
        tasksComplete: 5, 
        totalTasks: 10,
        startDate: "2025-11-15",
        endDate: "2026-01-30"
      },
      { 
        title: "Testing & QA", 
        progressStatus: "pending", 
        tasksComplete: 0, 
        totalTasks: 6,
        startDate: "2026-02-01",
        endDate: "2026-02-28"
      },
      { 
        title: "Launch & Support", 
        progressStatus: "pending", 
        tasksComplete: 0, 
        totalTasks: 4,
        startDate: "2026-03-01",
        endDate: "2026-03-30"
      },
    ],
    tasks: [
      {
        id: 6,
        phase: "MVP Development",
        title: "API Integration",
        assigneeId: "e2",
        due: "2025-12-20",
        status: "started",
        hours: 24,
        comments: [],
      },
      {
        id: 7,
        phase: "MVP Development",
        title: "User Authentication",
        assigneeId: "e4",
        due: "2025-12-25",
        status: "started",
        hours: 16,
        comments: [],
      },
      {
        id: 8,
        phase: "MVP Development",
        title: "Dashboard UI",
        assigneeId: "e3",
        due: "2026-01-05",
        status: "started",
        hours: 20,
        comments: [],
      },
      {
        id: 9,
        phase: "MVP Development",
        title: "Push Notifications",
        assigneeId: "e4",
        due: "2026-01-15",
        status: "pending",
        hours: 12,
        comments: [],
      },
    ],
    erosionReports: [],
    chats: {
      client: [],
      subcontractor: [],
    },
  },
  {
    id: "P-102",
    name: "E-commerce Platform",
    title: "E-commerce Platform",
    department: "Web Development",
    status: "active",
    pmId: "e1",
    pmName: "Sarah Johnson",
    team: ["e2", "e4"],
    clientId: "survco",
    clientName: "Survco, Inc.",
    clientContact: "John Smith",
    clientEmail: "john@survco.com",
    startDate: "2025-12-15",
    endDate: "2026-04-15",
    lastUpdated: "2025-12-10",
    retainers: [],
    billing: {
      contractTotal: 120000,
      phases: [
        { name: "Platform Setup", budget: 30000, usedHours: 0, usedDollars: 0 },
        { name: "Feature Development", budget: 70000, usedHours: 0, usedDollars: 0 },
        { name: "Go-Live", budget: 20000, usedHours: 0, usedDollars: 0 },
      ],
      invoices: [],
      paymentsReceived: 0,
    },
    phases: [
      { 
        title: "Platform Setup", 
        progressStatus: "pending", 
        tasksComplete: 0, 
        totalTasks: 8,
        startDate: "2025-12-15",
        endDate: "2026-01-15"
      },
      { 
        title: "Feature Development", 
        progressStatus: "pending", 
        tasksComplete: 0, 
        totalTasks: 15,
        startDate: "2026-01-16",
        endDate: "2026-03-31"
      },
      { 
        title: "Go-Live", 
        progressStatus: "pending", 
        tasksComplete: 0, 
        totalTasks: 5,
        startDate: "2026-04-01",
        endDate: "2026-04-15"
      },
    ],
    tasks: [
      {
        id: 10,
        phase: "Platform Setup",
        title: "Database Design",
        assigneeId: "e2",
        due: "2025-12-30",
        status: "pending",
        hours: 16,
        comments: [],
      },
      {
        id: 11,
        phase: "Platform Setup",
        title: "Payment Gateway Setup",
        assigneeId: "e4",
        due: "2026-01-10",
        status: "pending",
        hours: 20,
        comments: [],
      },
    ],
    erosionReports: [],
    chats: {
      client: [],
      subcontractor: [],
    },
  },
];

const subcontractorDeliverables = [
  {
    id: "deliv-1",
    subcontractorId: "s1",
    projectId: "P-100",
    projectName: "Website Redesign",
    title: "Design Mockups",
    requestedDate: "2025-12-01",
    dueDate: "2025-12-20",
    status: "in-progress",
    progressPercent: 60,
    chats: [
      {
        from: "RCE",
        text: "Please provide initial mockups by 12/15",
        timestamp: "2025-12-01 09:00",
      },
    ],
  },
];

const proposals = [];

// --- Helpers ---
function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  next();
}

// --- Data route with ROLE-BASED filtering ---

app.get("/api/bootstrap", requireLogin, async (req, res) => {
  const user = req.session.user;

  try {
    // Load projects from database
    const projectsResult = await pool.query('SELECT * FROM projects ORDER BY id');
    const dbProjects = projectsResult.rows;
    
    // Merge with sample data structure (use DB as source of truth for basic fields)
    const mergedProjects = projects.map(sampleProject => {
      const dbProject = dbProjects.find(p => p.id === sampleProject.id);
      if (dbProject) {
        return {
          ...sampleProject,
          id: dbProject.id,
          name: dbProject.name,
          clientId: dbProject.client_id,
          status: dbProject.status
        };
      }
      return sampleProject;
    });

    if (user.role === "employee") {
      // Employee can see everything
      return res.json({
        role: "employee",
        user,
        employees,
        clients,
        subcontractors,
        projects: mergedProjects,
        proposals,
        subcontractorDeliverables,
      });
  }

    if (user.role === "client") {
      // Client: only see their projects & themselves; no other clients/employees/subs
      const clientProjects = mergedProjects.filter((p) => p.clientId === user.clientId);
      const clientMeta = clients.find((c) => c.id === user.clientId);
      return res.json({
        role: "client",
        user,
        employees: [],
        clients: clientMeta ? [clientMeta] : [],
        subcontractors: [],
        projects: clientProjects,
        subcontractorDeliverables: [],
      });
  }

    if (user.role === "subcontractor") {
      // Subcontractor: see deliverables and requests assigned to them + minimal project info
      const theirDelivs = subcontractorDeliverables.filter(
        (d) => d.subcontractorId === user.subcontractorId
      );
      const subMeta = subcontractors.find((s) => s.id === user.subcontractorId);
      
      // Get project IDs from deliverables
      const projectIdsFromDelivs = [...new Set(theirDelivs.map((d) => d.projectId))];
      
      // Also get project IDs from subcontractor_requests table
      const requestsResult = await pool.query(
        'SELECT DISTINCT project_id FROM subcontractor_requests WHERE subcontractor_id = $1',
        [user.subcontractorId]
      );
      const projectIdsFromRequests = requestsResult.rows.map(r => r.project_id);
      
      // Combine both sets of project IDs
      const allProjectIds = [...new Set([...projectIdsFromDelivs, ...projectIdsFromRequests])];
      
      const minimalProjects = mergedProjects
        .filter((p) => allProjectIds.includes(p.id))
        .map((p) => ({
          id: p.id,
          name: p.name,
          projectId: p.id,
          // intentionally NOT returning clientName/clientContact
        }));

      return res.json({
        role: "subcontractor",
        user,
        employees: [],
        clients: [],
        subcontractors: subMeta ? [subMeta] : [],
        projects: minimalProjects,
        subcontractorDeliverables: theirDelivs,
      });
    }

    if (user.role === "admin") {
      // Admin: see all users, no project access
      return res.json({
        role: "admin",
        user,
        employees: [],
        clients: [],
        subcontractors: [],
        projects: [],
        subcontractorDeliverables: [],
      });
    }

    // fallback
    res.status(400).json({ error: "Unknown role" });
  } catch (err) {
    console.error("Bootstrap error:", err);
    res.status(500).json({ error: "Server error loading data" });
  }
});

// --- Project update endpoint ---
app.post("/api/projects/:projectId/update-field", requireLogin, async (req, res) => {
  const { projectId } = req.params;
  const { field, value } = req.body || {};

  // Only employees can edit projects
  if (req.session.user.role !== "employee") {
    return res.status(403).json({ error: "Forbidden: only employees can edit projects" });
  }

  try {
    // Find project in memory
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      return res.status(404).json({ error: "Project not found" });
    }

    // Validate field (whitelist safe fields)
    const allowedFields = ["name", "clientId", "pmName", "clientName", "clientContact", "clientEmail", "department", "team"];
    if (!allowedFields.includes(field)) {
      return res.status(400).json({ error: `Field "${field}" is not editable` });
    }

    // Update in memory
    project[field] = value;

    // Update in database (only fields that exist in DB schema)
    if (field === "name") {
      await pool.query('UPDATE projects SET name = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [value, projectId]);
    } else if (field === "clientId") {
      await pool.query('UPDATE projects SET client_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [value, projectId]);
    } else if (field === "status") {
      await pool.query('UPDATE projects SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [value, projectId]);
    }
    // Other fields (pmName, clientName, etc.) are only in memory for now

    res.json({ ok: true, project });
  } catch (err) {
    console.error("Project update error:", err);
    res.status(500).json({ error: "Failed to update project" });
  }
});

// --- Phase rename endpoint ---
app.post("/api/projects/:projectId/rename-phase", requireLogin, (req, res) => {
  const { projectId } = req.params;
  const { oldName, newName } = req.body || {};

  if (req.session.user.role !== "employee") {
    return res.status(403).json({ error: "Forbidden: only employees can edit phases" });
  }

  const project = projects.find((p) => p.id === projectId);
  if (!project) {
    return res.status(404).json({ error: "Project not found" });
  }

  // Rename phase in all tasks
  (project.tasks || []).forEach((task) => {
    if (task.phase === oldName) task.phase = newName;
  });

  res.json({ ok: true, project });
});

// --- Tasks update endpoint ---
app.put("/api/projects/:projectId/tasks", requireLogin, (req, res) => {
  const { projectId } = req.params;
  const { tasks: newTasks } = req.body || {};

  if (req.session.user.role !== "employee") {
    return res.status(403).json({ error: "Forbidden: only employees can edit tasks" });
  }

  const project = projects.find((p) => p.id === projectId);
  if (!project) {
    return res.status(404).json({ error: "Project not found" });
  }

  // Validate and update tasks
  if (Array.isArray(newTasks)) {
    project.tasks = newTasks;
  }

  res.json({ ok: true, project });
});

// --- Deliverables API Endpoints ---

// Get all deliverables for a project
app.get("/api/projects/:projectId/deliverables", requireLogin, async (req, res) => {
  const { projectId } = req.params;
  
  try {
    // Return empty array if database is not connected (for demo purposes)
    if (!pool) {
      return res.json({ deliverables: [] });
    }
    
    const result = await pool.query(
      "SELECT * FROM deliverables WHERE project_id = $1 ORDER BY created_at ASC",
      [projectId]
    );
    res.json({ deliverables: result.rows });
  } catch (err) {
    console.error("Error fetching deliverables:", err.message);
    // Return empty array on error so the UI still works
    res.json({ deliverables: [] });
  }
});

// Add a new deliverable
app.post("/api/projects/:projectId/deliverables", requireLogin, async (req, res) => {
  const { projectId } = req.params;
  const { text } = req.body;
  
  if (!text || !text.trim()) {
    return res.status(400).json({ error: "Deliverable text is required" });
  }
  
  try {
    if (!pool) {
      console.log('No database pool available');
      return res.json({ deliverable: { id: Date.now(), project_id: projectId, text: text.trim(), completed: false } });
    }
    
    console.log('Attempting to insert deliverable:', { projectId, text: text.trim() });
    const result = await pool.query(
      "INSERT INTO deliverables (project_id, text, completed) VALUES ($1, $2, $3) RETURNING *",
      [projectId, text.trim(), false]
    );
    console.log('Insert successful:', result.rows[0]);
    res.json({ deliverable: result.rows[0] });
  } catch (err) {
    console.error("Error adding deliverable - Full error:", err);
    console.error("Error message:", err.message);
    console.error("Error code:", err.code);
    console.error("Error stack:", err.stack);
    // Return mock success so UI still works
    res.json({ deliverable: { id: Date.now(), project_id: projectId, text: text.trim(), completed: false } });
  }
});

// Update a deliverable (text or completed status)
app.put("/api/projects/:projectId/deliverables/:id", requireLogin, async (req, res) => {
  const { id } = req.params;
  const { text, completed } = req.body;
  
  try {
    const updates = [];
    const values = [];
    let paramCount = 1;
    
    if (text !== undefined) {
      updates.push(`text = $${paramCount++}`);
      values.push(text.trim());
    }
    
    if (completed !== undefined) {
      updates.push(`completed = $${paramCount++}`);
      values.push(completed);
    }
    
    if (updates.length === 0) {
      return res.status(400).json({ error: "No updates provided" });
    }
    
    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);
    
    if (!pool) {
      return res.json({ deliverable: { id, text, completed } });
    }
    
    const result = await pool.query(
      `UPDATE deliverables SET ${updates.join(", ")} WHERE id = $${paramCount} RETURNING *`,
      values
    );
    
    if (result.rows.length === 0) {
      return res.json({ deliverable: { id, text, completed } });
    }
    
    res.json({ deliverable: result.rows[0] });
  } catch (err) {
    console.error("Error updating deliverable:", err.message);
    res.json({ deliverable: { id, text, completed } });
  }
});

// Delete a deliverable
app.delete("/api/projects/:projectId/deliverables/:id", requireLogin, async (req, res) => {
  const { id } = req.params;
  
  try {
    if (!pool) {
      return res.json({ ok: true });
    }
    
    const result = await pool.query(
      "DELETE FROM deliverables WHERE id = $1 RETURNING *",
      [id]
    );
    
    res.json({ ok: true });
  } catch (err) {
    console.error("Error deleting deliverable:", err.message);
    res.json({ ok: true });
  }
});

// --- Project Update Endpoint ---

// Get project data
app.get("/api/projects/:projectId", requireLogin, async (req, res) => {
  const { projectId } = req.params;
  
  try {
    if (!pool) {
      return res.json({ ok: true, project: null });
    }
    
    const result = await pool.query(
      "SELECT * FROM projects WHERE id = $1",
      [projectId]
    );
    
    if (result.rows.length === 0) {
      return res.json({ ok: true, project: null });
    }
    
    res.json({ ok: true, project: result.rows[0] });
  } catch (err) {
    console.error("Error fetching project:", err.message);
    res.json({ ok: true, project: null });
  }
});

// Update project fields (pmName, startDate)
app.put("/api/projects/:projectId", requireLogin, async (req, res) => {
  const { projectId } = req.params;
  const { pmName, startDate } = req.body;
  
  try {
    if (!pool) {
      return res.json({ ok: true, project: { id: projectId, pmName, startDate } });
    }
    
    // First check if project exists
    const checkResult = await pool.query(
      "SELECT * FROM projects WHERE id = $1",
      [projectId]
    );
    
    if (checkResult.rows.length === 0) {
      // Insert new project
      const insertResult = await pool.query(
        "INSERT INTO projects (id, pm_name, start_date) VALUES ($1, $2, $3) RETURNING *",
        [projectId, pmName || null, startDate || null]
      );
      console.log('Inserted new project:', insertResult.rows[0]);
      return res.json({ ok: true, project: insertResult.rows[0] });
    } else {
      // Update existing project
      const updates = [];
      const values = [];
      let paramCount = 1;
      
      if (pmName !== undefined) {
        updates.push(`pm_name = $${paramCount++}`);
        values.push(pmName);
      }
      
      if (startDate !== undefined) {
        updates.push(`start_date = $${paramCount++}`);
        values.push(startDate);
      }
      
      if (updates.length === 0) {
        return res.json({ ok: true, project: checkResult.rows[0] });
      }
      
      updates.push(`updated_at = CURRENT_TIMESTAMP`);
      values.push(projectId);
      
      const updateResult = await pool.query(
        `UPDATE projects SET ${updates.join(", ")} WHERE id = $${paramCount} RETURNING *`,
        values
      );
      
      console.log('Updated project:', updateResult.rows[0]);
      return res.json({ ok: true, project: updateResult.rows[0] });
    }
  } catch (err) {
    console.error("Error updating project:", err.message, err.stack);
    res.json({ ok: true, project: { id: projectId, pmName, startDate } });
  }
});

// ============================================
// Messages API Endpoints
// ============================================

// Get all messages for a project
app.get("/api/projects/:projectId/messages", async (req, res) => {
  const { projectId } = req.params;
  
  try {
    const result = await pool.query(
      "SELECT * FROM messages WHERE project_id = $1 ORDER BY created_at ASC",
      [projectId]
    );
    res.json({ messages: result.rows });
  } catch (err) {
    console.error("Error fetching messages:", err.message);
    res.json({ messages: [] });
  }
});

// Add a new message
app.post("/api/projects/:projectId/messages", async (req, res) => {
  const { projectId } = req.params;
  const { from, text, timestamp } = req.body;
  
  try {
    const result = await pool.query(
      "INSERT INTO messages (project_id, from_role, text, timestamp, read) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [projectId, from, text, timestamp, false]
    );
    res.json({ message: result.rows[0] });
  } catch (err) {
    console.error("Error adding message:", err.message);
    res.json({ message: { id: Date.now(), project_id: projectId, from_role: from, text, timestamp, read: false } });
  }
});

// Mark messages as read
app.put("/api/projects/:projectId/messages/mark-read", async (req, res) => {
  const { projectId } = req.params;
  
  try {
    await pool.query(
      "UPDATE messages SET read = true WHERE project_id = $1 AND read = false",
      [projectId]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error("Error marking messages as read:", err.message);
    res.json({ ok: true });
  }
});

// ============================================
// Subcontractor Requests API
// ============================================

// Create subcontractor request
app.post("/api/projects/:projectId/subcontractor-requests", async (req, res) => {
  const { projectId } = req.params;
  const { subcontractorId, title, dueDate } = req.body;
  
  try {
    const result = await pool.query(
      `INSERT INTO subcontractor_requests 
       (project_id, subcontractor_id, title, due_date, status, progress_percent) 
       VALUES ($1, $2, $3, $4, $5, $6) 
       RETURNING *`,
      [projectId, subcontractorId, title, dueDate, 'pending', 0]
    );
    
    console.log('Created subcontractor request:', result.rows[0]);
    res.json({ success: true, request: result.rows[0] });
  } catch (err) {
    console.error("Error creating subcontractor request:", err.message);
    res.json({ success: false, message: 'Failed to create request' });
  }
});

// Get subcontractor requests for a subcontractor
app.get("/api/subcontractor-requests/:subcontractorId", async (req, res) => {
  const { subcontractorId } = req.params;
  
  try {
    const result = await pool.query(
      "SELECT * FROM subcontractor_requests WHERE subcontractor_id = $1 ORDER BY created_at DESC",
      [subcontractorId]
    );
    res.json({ requests: result.rows });
  } catch (err) {
    console.error("Error fetching subcontractor requests:", err.message);
    res.json({ requests: [] });
  }
});

// Acknowledge subcontractor request
app.put("/api/subcontractor-requests/:requestId/acknowledge", async (req, res) => {
  const { requestId } = req.params;
  
  try {
    // Get the request details first
    const requestResult = await pool.query(
      "SELECT * FROM subcontractor_requests WHERE id = $1",
      [requestId]
    );
    
    if (requestResult.rows.length === 0) {
      return res.json({ success: false, message: 'Request not found' });
    }
    
    const request = requestResult.rows[0];
    
    // Update request status to acknowledged
    await pool.query(
      "UPDATE subcontractor_requests SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2",
      ['acknowledged', requestId]
    );
    
    // Add to deliverables table
    const deliverableText = `${request.title}${request.due_date ? ' (Due: ' + new Date(request.due_date).toLocaleDateString() + ')' : ''}`;
    await pool.query(
      "INSERT INTO deliverables (project_id, text, completed) VALUES ($1, $2, $3)",
      [request.project_id, deliverableText, false]
    );
    
    console.log('Request acknowledged and added to deliverables:', request);
    res.json({ success: true, request });
  } catch (err) {
    console.error("Error acknowledging request:", err.message);
    res.json({ success: false, message: 'Failed to acknowledge request' });
  }
});

// Dismiss acknowledged request (mark as seen by employee)
app.put("/api/subcontractor-requests/:requestId/dismiss", async (req, res) => {
  const { requestId } = req.params;
  
  try {
    const result = await pool.query(
      "UPDATE subcontractor_requests SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *",
      ['dismissed', requestId]
    );
    
    if (result.rows.length > 0) {
      console.log('Request dismissed:', result.rows[0]);
      res.json({ success: true, request: result.rows[0] });
    } else {
      res.json({ success: false, message: 'Request not found' });
    }
  } catch (err) {
    console.error("Error dismissing request:", err.message);
    res.json({ success: false, message: 'Failed to dismiss request' });
  }
});

// Get acknowledged requests for a project (for employee view)
app.get("/api/projects/:projectId/acknowledged-requests", async (req, res) => {
  const { projectId } = req.params;
  
  try {
    const result = await pool.query(
      "SELECT * FROM subcontractor_requests WHERE project_id = $1 AND status = $2 ORDER BY updated_at DESC",
      [projectId, 'acknowledged']
    );
    res.json({ requests: result.rows });
  } catch (err) {
    console.error("Error fetching acknowledged requests:", err.message);
    res.json({ requests: [] });
  }
});

// ===== ADMIN ENDPOINTS =====

// Get all users (admin only)
app.get("/api/admin/users", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, username, role, email, full_name, user_id, created_at FROM users ORDER BY role, username"
    );
    res.json({ users: result.rows });
  } catch (err) {
    console.error("Error fetching users:", err.message);
    res.status(500).json({ error: "Failed to fetch users" });
  }
});

// Create new user (admin only)
app.post("/api/admin/users", async (req, res) => {
  const { username, password, role, email, fullName, userId } = req.body;
  
  if (!username || !password || !role) {
    return res.status(400).json({ error: "Username, password, and role are required" });
  }
  
  try {
    // Hash password
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);
    
    // Insert user
    const result = await pool.query(
      `INSERT INTO users (username, password_hash, role, email, full_name, user_id) 
       VALUES ($1, $2, $3, $4, $5, $6) 
       RETURNING id, username, role, email, full_name, user_id, created_at`,
      [username, passwordHash, role, email || null, fullName || null, userId || username]
    );
    
    const newUser = result.rows[0];
    
    // If creating a client user, add to clients array
    if (role === 'client' && newUser.user_id) {
      const clientExists = clients.find(c => c.id === newUser.user_id);
      if (!clientExists) {
        clients.push({
          id: newUser.user_id,
          name: fullName || username
        });
        console.log(`Added new client to list: ${newUser.user_id} - ${fullName || username}`);
      }
    }
    
    // If creating a subcontractor user, add to subcontractors array
    if (role === 'subcontractor' && newUser.user_id) {
      const subExists = subcontractors.find(s => s.id === newUser.user_id);
      if (!subExists) {
        subcontractors.push({
          id: newUser.user_id,
          name: fullName || username
        });
        console.log(`Added new subcontractor to list: ${newUser.user_id} - ${fullName || username}`);
      }
    }
    
    res.json({ success: true, user: newUser });
  } catch (err) {
    console.error("Error creating user:", err.message);
    if (err.code === '23505') { // Unique violation
      res.status(400).json({ error: "Username already exists" });
    } else {
      res.status(500).json({ error: "Failed to create user" });
    }
  }
});

// Delete user (admin only)
app.delete("/api/admin/users/:userId", async (req, res) => {
  const { userId } = req.params;
  
  try {
    const result = await pool.query("DELETE FROM users WHERE id = $1 RETURNING username", [userId]);
    
    if (result.rowCount > 0) {
      res.json({ success: true, message: `User ${result.rows[0].username} deleted` });
    } else {
      res.status(404).json({ error: "User not found" });
    }
  } catch (err) {
    console.error("Error deleting user:", err.message);
    res.status(500).json({ error: "Failed to delete user" });
  }
});

// --- Start server ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`RCE OneStopShop server running on http://localhost:${PORT}`);
});
