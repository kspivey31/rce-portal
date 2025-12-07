const express = require("express");
const session = require("express-session");
const path = require("path");
const { Pool } = require("pg");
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

// Test database connection
pool.query("SELECT NOW()", (err, res) => {
  if (err) {
    console.error("Database connection failed:", err);
  } else {
    console.log("✓ Connected to PostgreSQL:", res.rows[0]);
  }
});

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

// --- SAMPLE DATA (for demo; move to DB later) ---

const employees = [
  { id: "brian", name: "Brian Hunt" },
  { id: "kelsey", name: "Kelsey Spivey" },
  { id: "jv", name: "JV" },
];

const clients = [
  { id: "oakridge", name: "Oakridge Development, LLC" },
  { id: "ssretail", name: "SS Retail Holdings" },
  { id: "island", name: "Island Hospitality Group" },
];

const subcontractors = [
  { id: "survco", name: "SurveyCo, LLC" },
  { id: "erosion", name: "ErosionGuard Services" },
];

const projects = [
  {
    id: "25143",
    name: "Oakridge Subdivision Full Civil",
    department: "Civil",
    status: "active",
    pmId: "brian",
    pmName: "Brian Hunt",
    team: ["brian", "kelsey"],
    clientId: "oakridge",
    clientName: "Oakridge Development, LLC",
    clientContact: "Jane Developer",
    startDate: "2025-10-01",
    lastUpdated: "2025-12-01",
    retainers: [
      {
        label: "Initial Retainer",
        amount: 15000,
        due: "2025-10-01",
        paid: true,
        paidDate: "2025-10-02",
      },
      {
        label: "50% Design Milestone",
        amount: 20000,
        due: "2026-01-15",
        paid: false,
      },
    ],
    billing: {
      contractTotal: 90000,
      phases: [
        { name: "Survey", budget: 6000, usedHours: 40, usedDollars: 3200 },
        { name: "Concept Design", budget: 8000, usedHours: 70, usedDollars: 7200 },
        { name: "Permitting", budget: 5000, usedHours: 18, usedDollars: 1800 },
        { name: "Construction Admin", budget: 5000, usedHours: 46, usedDollars: 4600 },
      ],
      invoices: [
        { number: "INV-001", date: "2025-11-01", amount: 20000, status: "Paid" },
        { number: "INV-002", date: "2025-12-01", amount: 15000, status: "Sent" },
      ],
      paymentsReceived: 35000,
    },
    tasks: [
      {
        id: 1,
        phase: "Survey",
        title: "Boundary Survey",
        assigneeId: "brian",
        due: "2025-12-10",
        status: "started",
        comments: [
          {
            text: "Survey crew scheduled.",
            author: "Brian",
            timestamp: "2025-12-01 09:00",
          },
        ],
      },
      {
        id: 2,
        phase: "Survey",
        title: "Topo Survey",
        assigneeId: "kelsey",
        due: "2025-12-15",
        status: "not-started",
        comments: [],
      },
      {
        id: 3,
        phase: "Concept Design",
        title: "Concept Layout 30%",
        assigneeId: "kelsey",
        due: "2025-12-20",
        status: "started",
        comments: [
          {
            text: "Waiting on utility maps.",
            author: "Kelsey",
            timestamp: "2025-12-03 14:25",
          },
        ],
      },
      {
        id: 4,
        phase: "Concept Design",
        title: "Drainage Concept",
        assigneeId: "brian",
        due: "2025-12-22",
        status: "complete",
        comments: [
          {
            text: "Uploaded to project folder.",
            author: "Brian",
            timestamp: "2025-12-04 10:10",
          },
        ],
      },
    ],
    erosionReports: [
      {
        date: "2025-12-01",
        linkText: "Erosion Monitoring Week of 12/01",
        href: "#",
      },
    ],
    chats: {
      client: [
        {
          from: "RCE",
          text: "Welcome to your project portal!",
          timestamp: "2025-11-01 08:00",
        },
      ],
      subcontractor: [
        {
          from: "RCE",
          text: "Please provide survey by 12/15.",
          timestamp: "2025-12-01 09:30",
        },
      ],
    },
  },
  {
    id: "25088",
    name: "St. Simons Retail Site Plan",
    department: "Civil",
    status: "active",
    pmId: "kelsey",
    pmName: "Kelsey Spivey",
    team: ["kelsey"],
    clientId: "ssretail",
    clientName: "SS Retail Holdings",
    clientContact: "Mark Retail",
    startDate: "2025-09-15",
    lastUpdated: "2025-11-28",
    retainers: [
      {
        label: "Initial Retainer",
        amount: 10000,
        due: "2025-09-15",
        paid: true,
        paidDate: "2025-09-16",
      },
    ],
    billing: {
      contractTotal: 70000,
      phases: [
        { name: "Due Diligence", budget: 4000, usedHours: 28, usedDollars: 2800 },
        { name: "Concept Design", budget: 6500, usedHours: 25, usedDollars: 2500 },
        { name: "CDs", budget: 9000, usedHours: 12, usedDollars: 1200 },
      ],
      invoices: [
        { number: "INV-101", date: "2025-10-10", amount: 15000, status: "Paid" },
      ],
      paymentsReceived: 15000,
    },
    tasks: [
      {
        id: 5,
        phase: "Due Diligence",
        title: "Zoning Review",
        assigneeId: "kelsey",
        due: "2025-11-05",
        status: "complete",
        comments: [
          {
            text: "Zoning confirmed, no variances.",
            author: "Kelsey",
            timestamp: "2025-11-01 10:00",
          },
        ],
      },
    ],
    erosionReports: [],
    chats: {
      client: [
        {
          from: "Client",
          text: "Can we move the driveway?",
          timestamp: "2025-11-15 13:00",
        },
      ],
      subcontractor: [],
    },
  },
];

const subcontractorDeliverables = [
  {
    id: "deliv-1",
    subcontractorId: "survco",
    projectId: "25143",
    projectName: "Oakridge Subdivision Full Civil",
    title: "Boundary & Topo Survey Package",
    requestedDate: "2025-12-01",
    dueDate: "2025-12-15",
    status: "in-progress",
    progressPercent: 60,
    chats: [
      {
        from: "RCE",
        text: "Please confirm survey schedule.",
        timestamp: "2025-12-01 09:00",
      },
      {
        from: "SurveyCo, LLC",
        text: "Crew scheduled for 12/08.",
        timestamp: "2025-12-02 11:15",
      },
    ],
  },
  {
    id: "deliv-2",
    subcontractorId: "erosion",
    projectId: "25143",
    projectName: "Oakridge Subdivision Full Civil",
    title: "Weekly Erosion Monitoring Report",
    requestedDate: "2025-12-05",
    dueDate: "2025-12-07",
    status: "not-started",
    progressPercent: 0,
    chats: [],
  },
];

const proposals = [
  {
    id: "PROP-2025-001",
    name: "Downtown Mixed-Use Development",
    clientName: "Oakridge Development, LLC",
    pm: "Brian Hunt",
    status: "submitted",
    proposedValue: 125000,
    createdDate: "2025-11-10",
    submittedDate: "2025-11-15",
    description: "Full civil engineering for 5-acre mixed-use site"
  },
  {
    id: "PROP-2025-002",
    name: "Industrial Park Phase 2",
    clientName: "Metro Industrial Partners",
    pm: "Kelsey Spivey",
    status: "draft",
    proposedValue: 85000,
    createdDate: "2025-12-01",
    submittedDate: null,
    description: "Site grading and stormwater management"
  },
  {
    id: "PROP-2025-003",
    name: "Residential Subdivision - Spring Valley",
    clientName: "Oakridge Development, LLC",
    pm: "JV",
    status: "won",
    proposedValue: 210000,
    createdDate: "2025-09-28",
    submittedDate: "2025-10-05",
    description: "Complete civil design for 75-lot subdivision"
  },
  {
    id: "PROP-2025-004",
    name: "Retail Center Expansion",
    clientName: "Survco, Inc.",
    pm: "Brian Hunt",
    status: "lost",
    proposedValue: 45000,
    createdDate: "2025-09-15",
    submittedDate: "2025-09-20",
    description: "Parking lot expansion and drainage improvements"
  },
  {
    id: "PROP-2025-005",
    name: "Spivey Residence",
    clientName: "Spivey Test",
    pm: "",
    status: "draft",
    proposedValue: 25000,
    createdDate: "2025-12-07",
    submittedDate: null,
    description: ""
  }
];

// DEMO USERS (email/password/role)
// In production: store in DB + hash passwords
const users = [
  {
    id: 1,
    email: "employee@rce.com",
    password: "employee123",
    role: "employee",
    employeeId: "kelsey",
  },
  {
    id: 2,
    email: "oakridge.client@example.com",
    password: "client123",
    role: "client",
    clientId: "oakridge",
  },
  {
    id: 3,
    email: "survco@example.com",
    password: "sub123",
    role: "subcontractor",
    subcontractorId: "survco",
  },
];

// --- Helpers ---
function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  next();
}

// --- Auth Routes ---

app.post("/api/login", (req, res) => {
  const { email, password } = req.body || {};
  const user = users.find(
    (u) => u.email.toLowerCase() === String(email || "").toLowerCase() && u.password === password
  );
  if (!user) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  // Store minimal info in session
  req.session.user = {
    id: user.id,
    email: user.email,
    role: user.role,
    employeeId: user.employeeId,
    clientId: user.clientId,
    subcontractorId: user.subcontractorId,
  };
  res.json({ ok: true, user: req.session.user });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

app.get("/api/me", (req, res) => {
  if (!req.session.user) {
    return res.json({ user: null });
  }
  res.json({ user: req.session.user });
});

// --- Data route with ROLE-BASED filtering ---

app.get("/api/bootstrap", requireLogin, (req, res) => {
  const user = req.session.user;

  if (user.role === "employee") {
    // Employee can see everything
    return res.json({
      role: "employee",
      user,
      employees,
      clients,
      subcontractors,
      projects,
      proposals,
      subcontractorDeliverables,
    });
  }

  if (user.role === "client") {
    // Client: only see their projects & themselves; no other clients/employees/subs
    const clientProjects = projects.filter((p) => p.clientId === user.clientId);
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
    // Subcontractor: only see deliverables assigned to them + minimal project info
    const theirDelivs = subcontractorDeliverables.filter(
      (d) => d.subcontractorId === user.subcontractorId
    );
    const subMeta = subcontractors.find((s) => s.id === user.subcontractorId);
    const projectIds = [...new Set(theirDelivs.map((d) => d.projectId))];
    const minimalProjects = projects
      .filter((p) => projectIds.includes(p.id))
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

  // fallback
  res.status(400).json({ error: "Unknown role" });
});

// --- Project update endpoint ---
app.post("/api/projects/:projectId/update-field", requireLogin, (req, res) => {
  const { projectId } = req.params;
  const { field, value } = req.body || {};

  // Only employees can edit projects
  if (req.session.user.role !== "employee") {
    return res.status(403).json({ error: "Forbidden: only employees can edit projects" });
  }

  // Find project
  const project = projects.find((p) => p.id === projectId);
  if (!project) {
    return res.status(404).json({ error: "Project not found" });
  }

  // Validate field (whitelist safe fields)
  const allowedFields = ["name", "pmName", "clientName", "clientContact", "clientEmail", "department", "team"];
  if (!allowedFields.includes(field)) {
    return res.status(400).json({ error: `Field "${field}" is not editable` });
  }

  // Update field
  project[field] = value;
  res.json({ ok: true, project });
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

// --- Start server ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`RCE OneStopShop server running on http://localhost:${PORT}`);
});
