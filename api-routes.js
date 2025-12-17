

module.exports = function(app, pool) {
    // --- API to get all clients for dropdowns (id and name) ---
    app.get("/api/clients", async (req, res) => {
      try {
        const result = await pool.query(
          "SELECT id, name FROM clients ORDER BY name"
        );
        res.json({ clients: result.rows });
      } catch (err) {
        console.error("Error fetching clients:", err.message);
        res.status(500).json({ error: "Failed to fetch clients" });
      }
    });

    // --- API to get all subcontractors for dropdowns (id and name) ---
    app.get("/api/subcontractors", async (req, res) => {
      try {
        const result = await pool.query(
          "SELECT id, name FROM subcontractors ORDER BY name"
        );
        res.json({ subcontractors: result.rows });
      } catch (err) {
        console.error("Error fetching subcontractors:", err.message);
        res.status(500).json({ error: "Failed to fetch subcontractors" });
      }
    });
  console.log("✓ api-routes.js loaded:", process.env.NODE_ENV);

  // --- API to get all active project managers for dropdowns (full_name and id) ---
  // --- API to get all active project managers for dropdowns (full_name and id) using normalized roles ---
  app.get("/api/project-managers", async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT u.id, u.full_name
         FROM users u
         JOIN user_roles ur ON u.user_id = ur.user_id
         JOIN roles r ON ur.role_id = r.id
         WHERE r.name = 'pm' AND u.is_active = TRUE
         ORDER BY u.full_name`
      );
      res.json({ projectManagers: result.rows });
    } catch (err) {
      console.error("Error fetching project managers:", err.message);
      res.status(500).json({ error: "Failed to fetch project managers" });
    }
  });
// ...existing code...
const bcrypt = require("bcrypt");

  app.get("/api/session", (req, res) => {
    if (req.session && req.session.user) {
      return res.json({ authenticated: true, user: req.session.user });
    }
    return res.json({ authenticated: false });
  });

  // --- Helpers ---
  function requireAdmin(req, res, next) {
    if (!req.session.user || req.session.user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }
    next();
  }

  // --- Middleware to require PM or Employee role ---
  function requirePMorEmployee(req, res, next) {
    if (!req.session.user || !['pm', 'employee'].includes(req.session.user.role)) {
      return res.status(403).json({ error: 'PM or Employee access required' });
    }
    next();
  }

  // --- Create a new project ---
  app.post('/api/projects', requirePMorEmployee, async (req, res) => {
    const { name, client_id, status, pm_user_id, start_date, team } = req.body;
    if (!name || !pm_user_id) {
      return res.status(400).json({ error: 'Project name and pm_user_id are required' });
    }
    try {
      const result = await pool.query(
        `INSERT INTO projects (id, name, client_id, status, pm_user_id, start_date)
         VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5)
         RETURNING *`,
        [name, client_id, status || 'active', pm_user_id, start_date]
      );
      const project = result.rows[0];
      // Insert team members if provided
      if (Array.isArray(team) && team.length > 0) {
        for (const userId of team) {
          await pool.query(
            'INSERT INTO project_team (project_id, user_id) VALUES ($1, $2)',
            [project.id, userId]
          );
        }
      }
      res.json({ project });
    } catch (err) {
      console.error('Error creating project:', err.message);
      res.status(500).json({ error: 'Failed to create project' });
    }
  });

  // --- Edit an existing project ---
  app.put('/api/projects/:projectId', requirePMorEmployee, async (req, res) => {
    const { projectId } = req.params;
    const { name, client_id, status, pm_user_id, start_date } = req.body;
    try {
      const result = await pool.query(
        `UPDATE projects SET
           name = COALESCE($1, name),
           client_id = COALESCE($2, client_id),
           status = COALESCE($3, status),
           pm_user_id = COALESCE($4, pm_user_id),
           start_date = COALESCE($5, start_date),
           updated_at = NOW()
         WHERE id = $6
         RETURNING *`,
        [name, client_id, status, pm_user_id, start_date, projectId]
      );
      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Project not found' });
      }
      res.json({ project: result.rows[0] });
    } catch (err) {
      console.error('Error updating project:', err.message);
      res.status(500).json({ error: 'Failed to update project' });
    }
  });
// --- Bootstrap endpoint: returns user info, projects, etc. ---
// app.get("/api/bootstrap", async (req, res) => {
  // if (!req.session.user) {
    // return res.status(401).json({ error: "Not authenticated" });
  // }
  // try {
    // Fetch user info
    // const user = req.session.user;

    // Fetch all projects (customize as needed for your schema)
    // const projectsResult = await pool.query(
      // `SELECT p.*, u.full_name AS pm_name
      //  FROM projects p
       // LEFT JOIN users u ON p.pm_user_id = u.user_id
      // WHERE p.is_active = TRUE
      // ORDER BY p.name`
    //);

    // Fetch any other data needed for bootstrap here

    // res.json({
     // user,
     // projects: projectsResult.rows,
      // Add more as needed
    // });
  //} catch (err) {
    //console.error("Bootstrap error:", err.message);
   // res.status(500).json({ error: "Failed to load bootstrap data" });
  //}
// });

  // --- Auth: login ---
app.post("/api/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};

    if (!username || !password) {
      return res.status(400).json({ error: "Username and password required" });
    }

    const result = await pool.query(
      "SELECT id, username, password_hash, role, user_id, full_name, is_active FROM users WHERE username = $1 LIMIT 1",
      [username]
    );

    if (result.rowCount === 0) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(403).json({ error: "User is disabled" });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    // Save minimal user info in session (do NOT store password_hash)
    req.session.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      user_id: user.user_id,
      full_name: user.full_name,
    };

   req.session.save((err) => {
  if (err) {
    console.error("Session save error:", err.message);
    return res.status(500).json({ error: "Login failed (session)" });
  }
  return res.json({ success: true, user: req.session.user });
});

  } catch (err) {
    console.error("Login error:", err.message);
    return res.status(500).json({ error: "Login failed" });
  }
});

  // --- API to get all active project managers for dropdowns ---
  app.get("/api/project-managers", async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT user_id, full_name FROM users WHERE role = 'pm' AND is_active = TRUE ORDER BY full_name"
      );
      res.json({ projectManagers: result.rows });
    } catch (err) {
      console.error("Error fetching project managers:", err.message);
      res.status(500).json({ error: "Failed to fetch project managers" });
    }
  });
app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("sid", { path: "/" });
    res.json({ success: true });
  });
});


app.get("/api/me", (req, res) => {
  res.json({ user: req.session.user || null });
});

  // --- Admin endpoints ---
  app.get("/api/admin/users", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT id, username, role, email, full_name, user_id, is_active, created_at FROM users ORDER BY role, username"
      );
      res.json({ users: result.rows });
    } catch (err) {
      console.error("Error fetching users:", err.message);
      res.status(500).json({ error: "Failed to fetch users" });
    }
  });

  app.post("/api/admin/users/:userId/reset-password", requireAdmin, async (req, res) => {
    const { userId } = req.params;
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }
    try {
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      const result = await pool.query(
        "UPDATE users SET password_hash = $1 WHERE id = $2 RETURNING username",
        [hashedPassword, userId]
      );
      if (result.rowCount > 0) {
        res.json({ success: true, message: `Password reset for user ${result.rows[0].username}` });
      } else {
        res.status(404).json({ error: "User not found" });
      }
    } catch (err) {
      console.error("Error resetting password:", err.message);
      res.status(500).json({ error: "Failed to reset password" });
    }
  });

  app.post("/api/admin/users/:userId/active", requireAdmin, async (req, res) => {
    const { userId } = req.params;
    const { isActive } = req.body;
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ error: "isActive must be boolean" });
    }
    try {
      const result = await pool.query(
        "UPDATE users SET is_active = $1, deleted_at = CASE WHEN $1 = false THEN NOW() ELSE NULL END WHERE id = $2 RETURNING username, is_active",
        [isActive, userId]
      );
      if (result.rowCount > 0) {
        res.json({ success: true, message: `User ${result.rows[0].username} is now ${result.rows[0].is_active ? 'enabled' : 'disabled'}` });
      } else {
        res.status(404).json({ error: "User not found" });
      }
    } catch (err) {
      console.error("Error updating user active state:", err.message);
      res.status(500).json({ error: "Failed to update user active state" });
    }
  });

  // --- Bootstrap endpoint: returns user info, projects, etc. ---
  app.get("/api/bootstrap", async (req, res) => {
    if (!req.session.user) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    try {
      // Fetch user info
      const user = req.session.user;

      // Fetch all projects (customize as needed for your schema)
      let projectsResult;
      try {
        if (user.role === 'pm') {
          // Only show projects managed by this PM (pm_user_id is user_id TEXT)
          projectsResult = await pool.query(
            `SELECT p.*, u.full_name AS pm_name
             FROM projects p
             LEFT JOIN users u ON p.pm_user_id = u.user_id
             WHERE p.pm_user_id = $1
             ORDER BY p.name`,
            [user.user_id]
          );
        } else if (user.role === 'admin') {
          // Admin sees all projects
          projectsResult = await pool.query(
            `SELECT p.*, u.full_name AS pm_name
             FROM projects p
             LEFT JOIN users u ON p.pm_user_id = u.user_id
             ORDER BY p.name`
          );
        } else if (user.role === 'subcontractor') {
          // Only show projects where this subcontractor has deliverables
          projectsResult = await pool.query(
            `SELECT DISTINCT p.*, u.full_name AS pm_name
             FROM projects p
             LEFT JOIN users u ON p.pm_user_id = u.user_id
             WHERE p.id IN (
               SELECT project_id FROM subcontractor_deliverables WHERE subcontractor_id = $1
             )
             ORDER BY p.name`,
            [user.user_id]
          );
          // Fetch deliverables for this subcontractor
          const deliverablesResult = await pool.query(
            `SELECT * FROM subcontractor_deliverables WHERE subcontractor_id = $1`,
            [user.user_id]
          );
          // Attach deliverables to their projects
          const deliverablesByProject = {};
          for (const d of deliverablesResult.rows) {
            if (!deliverablesByProject[d.project_id]) deliverablesByProject[d.project_id] = [];
            deliverablesByProject[d.project_id].push(d);
          }
          // Add deliverables array to each project
          projectsResult.rows.forEach(p => {
            p.deliverables = deliverablesByProject[p.id] || [];
          });
        } else if (user.role === 'employee') {
          // Only show projects where this employee is a team member
          projectsResult = await pool.query(
            `SELECT p.*, u.full_name AS pm_name
             FROM projects p
             LEFT JOIN users u ON p.pm_user_id = u.user_id
             WHERE p.id IN (
               SELECT project_id FROM project_team_members WHERE user_id = $1
             )
             ORDER BY p.name`,
            [user.user_id]
          );
        } else if (user.role === 'client') {
          // Only show projects assigned to this client
          projectsResult = await pool.query(
            `SELECT p.*, u.full_name AS pm_name
             FROM projects p
             LEFT JOIN users u ON p.pm_user_id = u.user_id
             WHERE p.client_user_id = $1
             ORDER BY p.name`,
            [user.user_id]
          );
        } else {
          // Other roles: return empty or customize as needed
          projectsResult = { rows: [] };
        }
      } catch (sqlErr) {
        console.error("SQL error in /api/bootstrap:", sqlErr);
        return res.status(500).json({ error: "SQL error in /api/bootstrap", details: sqlErr.message });
      }

      // Fetch any other data needed for bootstrap here

      res.json({
        user,
        projects: projectsResult.rows,
        // Add more as needed
      });
    } catch (err) {
      console.error("Bootstrap error:", err);
      res.status(500).json({ error: "Failed to load bootstrap data", details: err.message, stack: err.stack });
    }
  });
};
