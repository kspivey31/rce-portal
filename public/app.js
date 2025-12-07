// ===========================
// GLOBAL DATA (filled from backend)
// ===========================
let employees = [];
let clients = [];
let subcontractors = [];
let projects = [];
let subcontractorDeliverables = [];

const localChats = {
  employee: {
    client: {},
    subcontractor: {},
  },
  client: {},
  subcontractor: {},
};

let currentUserRole = null;
let currentUser = null;

// ===========================
// Utility helpers
// ===========================
function getEmployeeNameById(id) {
  const e = employees.find((x) => x.id === id);
  return e ? e.name : id;
}

function formatCurrency(amount) {
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

function getPhasePercentClass(percent) {
  if (percent >= 0.9) return "danger";
  if (percent >= 0.8) return "warn";
  return "ok";
}

// ===========================
// AUTH / LOGIN UI
// ===========================
const loginScreen = document.getElementById("login-screen");
const portalShell = document.getElementById("portal-shell");
const loginForm = document.getElementById("login-form");
const loginEmail = document.getElementById("login-email");
const loginPassword = document.getElementById("login-password");
const loginError = document.getElementById("login-error");
const loggedInAs = document.getElementById("logged-in-as");
const portalSubtitle = document.getElementById("portal-subtitle");
const btnLogout = document.getElementById("btn-logout");

async function checkAuthAndInit() {
  try {
    const res = await fetch("/api/me", { credentials: "include" });
    const data = await res.json();
    if (!data.user) {
      // not logged in
      loginScreen.style.display = "block";
      portalShell.style.display = "none";
      return;
    }
    currentUser = data.user;
    await loadBootstrap();
  } catch (err) {
    console.error("Error checking auth", err);
    loginScreen.style.display = "block";
    portalShell.style.display = "none";
  }
}

async function loadBootstrap() {
  ensureEmpProjectDomRefs();

  const res = await fetch("/api/bootstrap", { credentials: "include" });
  if (!res.ok) {
    console.error("Failed to load bootstrap");
    return;
  }
  const data = await res.json();
  currentUserRole = data.role;

  employees = data.employees || [];
  clients = data.clients || [];
  subcontractors = data.subcontractors || [];
  projects = data.projects || [];
  subcontractorDeliverables = data.subcontractorDeliverables || [];
  // Show main portal, hide login
  loginScreen.style.display = "none";
  portalShell.style.display = "block";

  applyRoleVisibility();

  if (currentUserRole === "employee") {
    renderEmployeeProjects();
    if (projects.length > 0) {
      selectEmpProject(projects[0].id);
    }
    showView("employee");
    // Show welcome page on login, user can click to navigate
  } else if (currentUserRole === "client") {
    initClientSelect();
    renderClientProjectList();
    showView("client");
    // Show welcome page on login, user can click to navigate
  } else if (currentUserRole === "subcontractor") {
    initSubSelect();
    renderSubDeliverables();
    showView("subcontractor");
  }
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.textContent = "";
  try {
    const res = await fetch("/api/login", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: loginEmail.value.trim(),
        password: loginPassword.value.trim(),
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      loginError.textContent = err.error || "Login failed";
      return;
    }
    loginEmail.value = "";
    loginPassword.value = "";
    await checkAuthAndInit();
  } catch (err) {
    console.error(err);
    loginError.textContent = "Login error. Please try again.";
  }
});

btnLogout.addEventListener("click", async () => {
  try {
    await fetch("/api/logout", { method: "POST", credentials: "include" });
  } catch (err) {
    console.error(err);
  }
  currentUser = null;
  currentUserRole = null;
  // Reset UI
  loginScreen.style.display = "block";
  portalShell.style.display = "none";
});
// ===========================
// TASK MODAL ELEMENTS
// ===========================
const taskModal = document.getElementById("task-modal");
const taskModalBackdrop = document.getElementById("task-modal-backdrop");
const taskModalClose = document.getElementById("task-modal-close");
const taskModalTitle = document.getElementById("task-modal-title");
const taskModalMeta = document.getElementById("task-modal-meta");
const taskModalComments = document.getElementById("task-modal-comments");
// Modal functions and listeners (defined after DOM elements exist)
function openTaskCommentsModal(task, project) {
  if (!taskModal) return;

  // Title + meta
  taskModalTitle.textContent = task.title || "Task";
  taskModalMeta.textContent = `${project.id} – ${project.name}${
    task.phase ? " • Phase: " + task.phase : ""
  }`;

  const comments = task.comments || [];
  if (!comments.length) {
    taskModalComments.innerHTML =
      `<div class="empty-state">No comments yet for this task.</div>`;
  } else {
    taskModalComments.innerHTML = comments
      .map(
        (c) => `
        <div class="comment-item">
          <span class="comment-text">"${c.text}"</span>
          <span class="comment-meta">
            ${c.author || "Unknown"} • ${c.timestamp || ""}
          </span>
        </div>
      `
      )
      .join("");
  }

  taskModal.classList.remove("hidden");
}

function closeTaskCommentsModal() {
  if (!taskModal) return;
  taskModal.classList.add("hidden");
}

// Close button and backdrop
if (taskModalClose) {
  taskModalClose.addEventListener("click", closeTaskCommentsModal);
}
if (taskModalBackdrop) {
  taskModalBackdrop.addEventListener("click", closeTaskCommentsModal);
}

// Optional: Esc key closes modal
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeTaskCommentsModal();
  }
});
// ===========================
// VIEW SWITCHING
// ===========================
const dashboardViewEl = document.getElementById("dashboard-view");
const employeeViewEl = document.getElementById("employee-view");
const clientViewEl = document.getElementById("client-view");
const subcontractorViewEl = document.getElementById("subcontractor-view");

const btnDashboard = document.getElementById("btn-dashboard");
const btnEmployee = document.getElementById("btn-employee");
const btnClient = document.getElementById("btn-client");
const btnSubcontractor = document.getElementById("btn-subcontractor");

// Make sure only ONE header button is highlighted at a time
function setActiveViewButton(view) {
  // Remove highlight from ALL buttons first
  [btnDashboard, btnEmployee, btnClient, btnSubcontractor].forEach((btn) => {
    if (btn) btn.classList.remove("view-active");
  });

  // Then add it only to the one we care about
  if (view === "dashboard" && btnDashboard) {
    btnDashboard.classList.add("view-active");
  } else if (view === "employee" && btnEmployee) {
    btnEmployee.classList.add("view-active");
  } else if (view === "client" && btnClient) {
    btnClient.classList.add("view-active");
  } else if (view === "subcontractor" && btnSubcontractor) {
    btnSubcontractor.classList.add("view-active");
  }
}

function showView(view) {
  // Switch which big panel is visible
  [dashboardViewEl, employeeViewEl, clientViewEl, subcontractorViewEl].forEach((v) => {
    if (v) v.classList.remove("active");
  });

  if (view === "dashboard" && dashboardViewEl) {
    dashboardViewEl.classList.add("active");
    renderDashboard();
  } else if (view === "employee" && employeeViewEl) {
    employeeViewEl.classList.add("active");
  } else if (view === "client" && clientViewEl) {
    clientViewEl.classList.add("active");
  } else if (view === "subcontractor" && subcontractorViewEl) {
    subcontractorViewEl.classList.add("active");
  }

  // Keep header buttons in sync
  setActiveViewButton(view);
}

btnDashboard.addEventListener("click", () => {
  if (currentUserRole !== "employee") return;
  showView("dashboard");
});
btnEmployee.addEventListener("click", () => {
  if (currentUserRole !== "employee") return;
  showView("employee");
});
btnClient.addEventListener("click", () => {
  if (currentUserRole !== "client") return;
  showView("client");
});
btnSubcontractor.addEventListener("click", () => {
  if (currentUserRole !== "subcontractor") return;
  showView("subcontractor");
});

function ensureEmpProjectDomRefs() {
  if (!empProjectListEl) {
    empProjectListEl = document.getElementById("emp-project-list");
  }
  if (!empProjectCountEl) {
    empProjectCountEl = document.getElementById("emp-project-count");
  }
  if (!empProjectStatusFilter) {
    empProjectStatusFilter = document.getElementById("emp-project-status-filter");
    if (empProjectStatusFilter && !empProjectStatusFilter.dataset.bound) {
      empProjectStatusFilter.addEventListener("change", () => {
        renderEmployeeProjects();
      });
      empProjectStatusFilter.dataset.bound = "true";
    }
  }
}

function applyRoleVisibility() {
  const role = currentUserRole;
  if (!role || !currentUser) return;

  // Header text
  const roleLabel =
    role === "employee"
      ? "Employee"
      : role === "client"
      ? "Client"
      : "Subcontractor";
  loggedInAs.textContent = `${currentUser.email} • ${roleLabel}`;

  if (role === "employee") {
    btnDashboard.style.display = "inline-flex";
    btnEmployee.style.display = "inline-flex";
    btnClient.style.display = "none";
    btnSubcontractor.style.display = "none";
    portalSubtitle.textContent = "Employee Workbench – Internal View";
  } else if (role === "client") {
    btnDashboard.style.display = "none";
    btnEmployee.style.display = "none";
    btnClient.style.display = "inline-flex";
    btnSubcontractor.style.display = "none";
    portalSubtitle.textContent =
      "Client Portal – View your projects, retainers, and progress.";
  } else if (role === "subcontractor") {
    btnDashboard.style.display = "none";
    btnEmployee.style.display = "none";
    btnClient.style.display = "none";
    btnSubcontractor.style.display = "inline-flex";
    portalSubtitle.textContent =
      "Subcontractor Portal – View your deliverables and communicate with RCE.";
  }
}

// ===========================
// EMPLOYEE VIEW LOGIC
// ===========================
let empProjectListEl;
let empProjectCountEl;
let empProjectStatusFilter;
const empDetailTitle = document.getElementById("emp-detail-title");
const empDetailSubtitle = document.getElementById("emp-detail-subtitle");
const empDetailBadge = document.getElementById("emp-detail-badge");
const empInfoGrid = document.getElementById("emp-info-grid");
const empBillingKpis = document.getElementById("emp-billing-kpis");
const empBillingDetails = document.getElementById("emp-billing-details");
const empDnbBadge = document.getElementById("emp-dnb-badge");
const empTasksEmpty = document.getElementById("emp-tasks-empty");
const empTasksBoardWrapper = document.getElementById("emp-tasks-board-wrapper");
const empTasksBoard = document.getElementById("emp-tasks-board");
const empTrackerEmpty = document.getElementById("emp-tracker-empty");
const empTrackerContent = document.getElementById("emp-tracker-content");
const empPhaseBubbles = document.getElementById("emp-phase-bubbles");
const empSubChat = document.getElementById("emp-sub-chat");
const empSubInput = document.getElementById("emp-sub-input");
const empSubSend = document.getElementById("emp-sub-send");
const empClientChat = document.getElementById("emp-client-chat");
const empClientInput = document.getElementById("emp-client-input");
const empClientSend = document.getElementById("emp-client-send");
const empDocUploadBtn = document.getElementById("emp-doc-upload-btn");
const empDocUploadInput = document.getElementById("emp-doc-upload");
const empDocCreateSectionBtn = document.getElementById("emp-doc-create-section-btn");
const empDocumentsContainer = document.getElementById("emp-documents-container");

let activeEmpProjectId = null;
let projectDocuments = {}; // Track documents per project: { projectId: { sections: { sectionId: { name, documents: [] } } } }

function renderEmployeeProjects() {
  ensureEmpProjectDomRefs();

  empProjectListEl.innerHTML = "";
  
  // Get filter value (safely handle null element)
  const statusFilter = empProjectStatusFilter ? empProjectStatusFilter.value : "";
  
  // Filter projects based on status
  const filteredProjects = statusFilter 
    ? projects.filter(p => p.status === statusFilter)
    : projects;
  
  empProjectCountEl.textContent = `${filteredProjects.length} project(s)`;
  
  filteredProjects.forEach((project) => {
    const totalBudget = (project.billing?.phases || []).reduce(
      (sum, p) => sum + p.budget,
      0
    );
    const totalUsed = (project.billing?.phases || []).reduce(
      (sum, p) => sum + p.usedDollars,
      0
    );
    const percentUsed = totalBudget ? (totalUsed / totalBudget) * 100 : 0;
    const item = document.createElement("div");
    item.className = "project-item";
    item.dataset.projectId = project.id;
    item.dataset.projectStatus = project.status || "active";
    item.innerHTML = `
      <div class="project-main">
        <div class="project-title">${project.id} – ${project.name}</div>
        <div class="project-subtitle">
          PM: ${project.pmName || ""} ${
      project.clientName ? "• Client: " + project.clientName : ""
    }
        </div>
        <div style="margin-top:8px;">
          <label style="font-size:0.8rem;">Status:</label>
          <select class="project-status-select" data-project-id="${project.id}" style="padding:4px 6px;font-size:0.8rem;">
            <option value="active" ${project.status === 'active' ? 'selected' : ''}>Active</option>
            <option value="completed" ${project.status === 'completed' ? 'selected' : ''}>Completed</option>
            <option value="on-hold" ${project.status === 'on-hold' ? 'selected' : ''}>On Hold</option>
          </select>
        </div>
      </div>
      <div class="project-metric">
        <span>${percentUsed.toFixed(0)}% used</span>
        <span class="label">${formatCurrency(totalUsed)} / ${formatCurrency(
      totalBudget
    )}</span>
      </div>
    `;
    item.addEventListener("click", (e) => {
      // Don't navigate if clicking on the status dropdown
      if (e.target.closest(".project-status-select")) return;
      selectEmpProject(project.id);
    });
    empProjectListEl.appendChild(item);
  });
  
  // Hook up status change handlers
  empProjectListEl.querySelectorAll(".project-status-select").forEach((select) => {
    select.addEventListener("change", (e) => {
      const projectId = select.dataset.projectId;
      const project = projects.find(p => p.id === projectId);
      if (project) {
        project.status = e.target.value;
        renderEmployeeProjects();
      }
    });
  });
}

function selectEmpProject(projectId) {
  activeEmpProjectId = projectId;
  document
    .querySelectorAll("#emp-project-list .project-item")
    .forEach((el) => el.classList.remove("active"));
  const activeEl = document.querySelector(
    `#emp-project-list .project-item[data-project-id="${projectId}"]`
  );
  if (activeEl) activeEl.classList.add("active");

  const project = projects.find((p) => p.id === projectId);
  if (!project) return;

  empDetailTitle.textContent = `${project.id} – ${project.name}`;
  empDetailSubtitle.textContent = `PM: ${project.pmName || ""}${
    project.clientName ? " • Client: " + project.clientName : ""
  }`;
  empDetailBadge.style.display = "inline-block";
  empDetailBadge.textContent = `Last updated: ${project.lastUpdated || "-"}`;

  empInfoGrid.innerHTML = `
    <div class="info-field">
      <label>Project Name</label>
      <input type="text" class="emp-editable-field" data-field="name" value="${project.name}" />
    </div>
    <div class="info-field">
      <label>Project Number</label>
      <input type="text" class="emp-editable-field" data-field="id" value="${project.id}" />
    </div>
    <div class="info-field">
      <label>Project Manager</label>
      <input type="text" class="emp-editable-field" data-field="pmName" value="${project.pmName || ""}" />
    </div>
    <div class="info-field">
      <label>Client Name</label>
      <input type="text" class="emp-editable-field" data-field="clientName" value="${project.clientName || ""}" />
    </div>
    <div class="info-field">
      <label>Client Contact</label>
      <input type="text" class="emp-editable-field" data-field="clientContact" value="${project.clientContact || ""}" />
    </div>
    <div class="info-field">
      <label>Client Email</label>
      <input type="text" class="emp-editable-field" data-field="clientEmail" value="${project.clientEmail || ""}" />
    </div>
    <div class="info-field">
      <label>Department</label>
      <input type="text" class="emp-editable-field" data-field="department" value="${project.department || ""}" />
    </div>
    <div class="info-field">
      <label>Team Members</label>
      <input type="text" class="emp-editable-field" data-field="teamDisplay" value="${(project.team || [])
        .map((id) => getEmployeeNameById(id))
        .join(", ")}" title="Comma-separated employee names" />
    </div>
  `;

  // Hook up editable field handlers
  empInfoGrid.querySelectorAll('.emp-editable-field').forEach((inputEl) => {
    inputEl.addEventListener('blur', async () => {
      const field = inputEl.dataset.field;
      let newValue = inputEl.value.trim();
      let saveField = field;
      let oldValue = project[field];

      // Special handling for teamDisplay: convert comma-separated names to IDs
      if (field === 'teamDisplay') {
        const names = newValue.split(',').map((n) => n.trim()).filter(Boolean);
        const newIds = names
          .map((name) => {
            const emp = employees.find(
              (e) => e.name.toLowerCase() === name.toLowerCase()
            );
            return emp ? emp.id : null;
          })
          .filter(Boolean);
        oldValue = project.team || [];
        if (JSON.stringify(newIds) === JSON.stringify(oldValue)) return;
        saveField = 'team';
        newValue = newIds;
      } else {
        if (newValue === oldValue) return;
      }

      // Optimistic update
      project[saveField] = newValue;
      if (field === 'teamDisplay') {
        inputEl.value = (project.team || [])
          .map((id) => getEmployeeNameById(id))
          .join(", ");
      }

      // Persist to backend
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/update-field`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ field: saveField, value: newValue }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Save failed');
        }
        console.log(`Saved ${saveField}: ${newValue}`);
      } catch (err) {
        console.error(`Failed to save ${field}`, err);
        project[saveField] = oldValue;
        if (field === 'teamDisplay') {
          inputEl.value = (project.team || [])
            .map((id) => getEmployeeNameById(id))
            .join(", ");
        } else {
          inputEl.value = oldValue;
        }
        alert(`Failed to save changes to ${field}. Reverted.`);
      }
    });
  });

  renderEmpBilling(project);
  renderEmpTasks(project);
  renderEmpTracker(project);
  renderEmpComms(project);
  renderEmpDocuments(project);
}

function renderEmpBilling(project) {
  const phases = project.billing?.phases || [];
  const totalBudget = phases.reduce((sum, p) => sum + p.budget, 0);
  const totalUsed = phases.reduce((sum, p) => sum + p.usedDollars, 0);
  const totalRemaining = totalBudget - totalUsed;
  const percentUsed = totalBudget ? totalUsed / totalBudget : 0;

  empBillingKpis.innerHTML = `
    <div class="kpi">
      <div class="kpi-label">Total Contract (All Phases)</div>
      <div class="kpi-value">${formatCurrency(
        project.billing?.contractTotal || 0
      )}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total Phase Budgets</div>
      <div class="kpi-value">${formatCurrency(totalBudget)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total Used</div>
      <div class="kpi-value">${formatCurrency(totalUsed)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total Remaining</div>
      <div class="kpi-value">${formatCurrency(Math.max(totalRemaining, 0))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">% of Budget Used</div>
      <div class="kpi-value">${(percentUsed * 100).toFixed(0)}%</div>
    </div>
  `;

  let hasDnbRisk = false;
  let phaseRows = phases
    .map((phase) => {
      const pct = phase.budget ? phase.usedDollars / phase.budget : 0;
      if (pct >= 0.9) hasDnbRisk = true;
      const cls = getPhasePercentClass(pct);
      const fillWidth = Math.min(pct * 100, 100);
      return `
      <tr>
        <td>${phase.name}</td>
        <td>${formatCurrency(phase.budget)}</td>
        <td>${formatCurrency(phase.usedDollars)} (${phase.usedHours} hrs)</td>
        <td>${formatCurrency(Math.max(phase.budget - phase.usedDollars, 0))}</td>
        <td>
          <div class="progress-wrapper">
            <div class="progress-bar">
              <div class="progress-fill" style="width:${fillWidth}%;background:${
        cls === "danger"
          ? "var(--danger)"
          : cls === "warn"
          ? "var(--warn)"
          : "var(--primary)"
      }"></div>
            </div>
            <span style="font-size:0.72rem;margin-left:4px;">${(pct * 100).toFixed(
        0
      )}%</span>
          </div>
        </td>
      </tr>
    `;
    })
    .join("");

  if (!phaseRows) {
    phaseRows = `<tr><td colspan="5" style="text-align:center;font-size:0.78rem;color:var(--text-muted);">No billing data yet.</td></tr>`;
  }

  const invoiceRows = (project.billing?.invoices || [])
    .map(
      (inv) => `
    <tr>
      <td>${inv.number}</td>
      <td>${inv.date}</td>
      <td>${formatCurrency(inv.amount)}</td>
      <td>${inv.status}</td>
    </tr>
  `
    )
    .join("");

  empBillingDetails.innerHTML = `
    <h4 style="margin:8px 0;font-size:0.9rem;">Phase Budgets & Usage</h4>
    <table>
      <thead>
        <tr>
          <th>Phase</th>
          <th>Budget</th>
          <th>Used (hrs &amp; $)</th>
          <th>Remaining</th>
          <th>Progress</th>
        </tr>
      </thead>
      <tbody>${phaseRows}</tbody>
    </table>

    <h4 style="margin:12px 0 6px;font-size:0.9rem;">Invoices & Payments</h4>
    <div class="kpi-row">
      <div class="kpi">
        <div class="kpi-label">Payments Received</div>
        <div class="kpi-value">${formatCurrency(
          project.billing?.paymentsReceived || 0
        )}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Invoice #</th>
          <th>Date</th>
          <th>Amount</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${
          invoiceRows ||
          `<tr><td colspan="4" style="text-align:center;font-size:0.78rem;color:var(--text-muted);">No invoices yet.</td></tr>`
        }
      </tbody>
    </table>
  `;

  empDnbBadge.style.display = hasDnbRisk ? "inline-block" : "none";
}

function renderEmpTasks(project) {
  const tasks = project.tasks || [];

  if (!tasks.length) {
    empTasksEmpty.style.display = "block";
    empTasksBoardWrapper.style.display = "none";
    empTasksBoard.innerHTML = "";
    return;
  }

  empTasksEmpty.style.display = "none";
  empTasksBoardWrapper.style.display = "block";
  empTasksBoard.innerHTML = "";

  // Group tasks by phase
  const phases = {};
  tasks.forEach((task) => {
    const phaseName = task.phase || "Unassigned";
    if (!phases[phaseName]) phases[phaseName] = [];
    phases[phaseName].push(task);
  });

  // Build columns for each phase
  Object.entries(phases).forEach(([phaseName, phaseTasks]) => {
    const col = document.createElement("div");
    col.className = "kanban-column";
    col.dataset.phase = phaseName;

    col.innerHTML = `
      <div class="kanban-column-header">
        <div class="kanban-column-title" data-phase-name="${phaseName}">${phaseName}</div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div class="kanban-column-count">${phaseTasks.length} task(s)</div>
          <button class="kanban-edit-phase" data-phase="${phaseName}" title="Rename phase" style="font-size:0.78rem;padding:4px 6px;">✎</button>
        </div>
      </div>
      <div class="kanban-tasks"></div>
    `;

    const listEl = col.querySelector(".kanban-tasks");

    phaseTasks.forEach((task) => {
      const lastComment =
        task.comments && task.comments.length
          ? task.comments[task.comments.length - 1]
          : null;

      const card = document.createElement("div");
      card.className = "kanban-card";
      card.draggable = true;
      card.dataset.taskId = String(task.id);

      card.innerHTML = `
        <div class="kanban-card-header">
          <input
            type="text"
            class="kanban-title-input"
            data-task-id="${task.id}"
            value="${task.title}"
            title="Edit task title"
          />
          <div class="kanban-badge">${task.due || "No due date"}</div>
        </div>
        <div class="kanban-meta">
          Assignee:
          <select
            class="kanban-assignee-select"
            data-task-id="${task.id}"
            title="Change assignee"
          ></select>
          <br/>
          Phase: ${task.phase || "Unassigned"}
        </div>
        <div class="kanban-status-row">
          <label>Status:</label>
          <select class="kanban-status" data-task-id="${task.id}">
            <option value="not-started">Not Yet Started</option>
            <option value="started">Started</option>
            <option value="complete">Complete</option>
          </select>
        </div>
        <div class="kanban-comment-latest">
          ${
            lastComment
              ? `"${lastComment.text}" — ${lastComment.author} (${lastComment.timestamp})`
              : "<span style='color:var(--text-muted);'>No comments yet.</span>"
          }
        </div>
        <input
          type="text"
          class="kanban-comment-input"
          data-task-id="${task.id}"
          placeholder="Add a comment and press Enter…"
        />
        <div style="margin-top:6px;text-align:right;">
          <button class="kanban-delete-task" data-task-id="${task.id}" style="font-size:0.75rem;padding:4px 6px;color:#d9534f;">Delete</button>
        </div>
      `;
// Clicking the card (but not the inline inputs/selects) opens the comments modal
card.addEventListener("click", (e) => {
  // Don’t trigger when clicking on title input, status, assignee, or comment input
  if (
    e.target.closest("input") ||
    e.target.closest("select")
  ) {
    return;
  }

  openTaskCommentsModal(task, project);
});

      // Drag events for the card
      card.addEventListener("dragstart", (e) => {
        // Prevent drag when interacting with inputs or selects
        if (e.target.closest("input") || e.target.closest("select")) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData("text/plain", String(task.id));
        card.classList.add("dragging");
      });

      card.addEventListener("dragend", () => {
        card.classList.remove("dragging");
      });

      listEl.appendChild(card);
    });

    empTasksBoard.appendChild(col);

    // Hook up inline renaming for this phase column
    const editBtn = col.querySelector('.kanban-edit-phase');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        const oldName = phaseName;
        const newName = prompt('Rename phase column', oldName);
        if (!newName) return;
        const trimmed = newName.trim();
        if (!trimmed || trimmed === oldName) return;

        // Snapshot for potential revert
        const originalPhases = tasks.map((t) => ({ id: t.id, phase: t.phase }));

        // Optimistically update all tasks in this project that have the old phase name
        tasks.forEach((t) => {
          if (t.phase === oldName) t.phase = trimmed;
        });
        renderEmpTasks(project);

        // Persist change to backend
        (async () => {
          try {
            const res = await fetch(`/api/projects/${encodeURIComponent(
              project.id
            )}/rename-phase`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ oldName, newName: trimmed }),
            });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || 'Save failed');
            }
            // Optionally you could merge server response here
            console.log('Phase rename saved');
          } catch (err) {
            console.error('Failed to persist phase rename', err);
            // Revert local changes
            originalPhases.forEach((orig) => {
              const task = tasks.find((t) => t.id === orig.id);
              if (task) task.phase = orig.phase;
            });
            renderEmpTasks(project);
            alert('Failed to save phase rename. Changes reverted.');
          }
        })();
      });
    }
  });

  // Hook up STATUS dropdowns
  empTasksBoard.querySelectorAll(".kanban-status").forEach((selectEl) => {
    const taskId = Number(selectEl.dataset.taskId);
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    // Initialize value
    selectEl.value = task.status || "not-started";

    selectEl.addEventListener("change", (e) => {
      task.status = e.target.value;
      renderEmpTracker(project);
      renderClientProgress(project);
      renderDashboard();
    });
  });

  // Hook up ASSIGNEE dropdowns
  empTasksBoard
    .querySelectorAll(".kanban-assignee-select")
    .forEach((selectEl) => {
      const taskId = Number(selectEl.dataset.taskId);
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;

      // Clear existing options
      selectEl.innerHTML = "";

      // Unassigned option
      const noneOpt = document.createElement("option");
      noneOpt.value = "";
      noneOpt.textContent = "Unassigned";
      selectEl.appendChild(noneOpt);

      // Employees list
      (employees || []).forEach((emp) => {
        const opt = document.createElement("option");
        opt.value = emp.id;
        opt.textContent = emp.name;
        selectEl.appendChild(opt);
      });

      // Set current value
      if (task.assigneeId) {
        selectEl.value = task.assigneeId;
      }

      // Update task when changed
      selectEl.addEventListener("change", (e) => {
        const newAssigneeId = e.target.value || null;
        task.assigneeId = newAssigneeId;
        // Optional full re-render to keep everything in sync
        renderEmpTasks(project);
        renderEmpTracker(project);
        renderClientProgress(project);
        renderDashboard();
      });
    });

  // Hook up comment inputs
  empTasksBoard
    .querySelectorAll(".kanban-comment-input")
    .forEach((inputEl) => {
      const taskId = Number(inputEl.dataset.taskId);
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;

      inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && inputEl.value.trim()) {
          const now = new Date();
          const ts = now.toISOString().slice(0, 16).replace("T", " ");
          task.comments = task.comments || [];
          task.comments.push({
            text: inputEl.value.trim(),
            author: "PM/Team Member",
            timestamp: ts,
          });
          inputEl.value = "";
          // Re-render so latest comment shows
          renderEmpTasks(project);
          renderEmpTracker(project);
          renderClientProgress(project);
          renderDashboard();
        }
      });
    });

  // Hook up delete task buttons
  empTasksBoard
    .querySelectorAll(".kanban-delete-task")
    .forEach((deleteBtn) => {
      const taskId = Number(deleteBtn.dataset.taskId);
      deleteBtn.addEventListener("click", async () => {
        if (!confirm("Delete this task?")) return;
        const idx = tasks.findIndex((t) => t.id === taskId);
        if (idx >= 0) {
          const deletedTask = tasks[idx];
          tasks.splice(idx, 1);
          renderEmpTasks(project);
          renderEmpTracker(project);
          renderClientProgress(project);

          // Persist deletion to backend
          try {
            const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/tasks`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tasks }),
            });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || 'Save failed');
            }
            console.log('Task deleted and saved');
          } catch (err) {
            console.error('Failed to save task deletion', err);
            // Revert
            tasks.splice(idx, 0, deletedTask);
            renderEmpTasks(project);
            alert('Failed to delete task. Reverted.');
          }
        }
      });
    });

  // Drag & drop for columns (moving tasks between phases)
  const columns = empTasksBoard.querySelectorAll(".kanban-column");
  columns.forEach((col) => {
    col.addEventListener("dragover", (e) => {
      e.preventDefault();
      col.classList.add("drop-target");
    });

    col.addEventListener("dragleave", () => {
      col.classList.remove("drop-target");
    });

    col.addEventListener("drop", (e) => {
      e.preventDefault();
      col.classList.remove("drop-target");
      const taskId = e.dataTransfer.getData("text/plain");
      const phaseName = col.dataset.phase || "Unassigned";
      const task = tasks.find((t) => String(t.id) === taskId);
      if (!task) return;

      // Update the phase on the task and re-render
      task.phase = phaseName;
      renderEmpTasks(project);
      renderEmpTracker(project);
      renderClientProgress(project);
      renderDashboard();
    });
  });

  // Add controls for creating new task and phase
  // Remove any existing board controls to prevent duplicates
  const existingControls = empTasksBoard.parentElement.querySelector("div[style*='margin-top:12px']");
  if (existingControls) {
    existingControls.remove();
  }

  const boardControls = document.createElement("div");
  boardControls.style.cssText = "margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;";
  boardControls.innerHTML = `
    <button id="btn-add-task" style="padding:8px 12px;font-size:0.85rem;">+ New Task</button>
    <button id="btn-add-phase" style="padding:8px 12px;font-size:0.85rem;">+ New Phase</button>
  `;
  empTasksBoard.parentElement.appendChild(boardControls);

  // Hook up "Add Task" button
  const addTaskBtn = boardControls.querySelector("#btn-add-task");
  if (addTaskBtn) {
    addTaskBtn.addEventListener("click", async () => {
      const title = prompt("Enter task title:");
      if (!title) return;
      const phase = prompt("Enter phase name (or leave blank for 'Unassigned'):");
      const newId = Math.max(...tasks.map((t) => t.id), 0) + 1;
      const newTask = {
        id: newId,
        title: title.trim(),
        phase: phase ? phase.trim() : "Unassigned",
        status: "not-started",
        assigneeId: null,
        due: null,
        comments: [],
      };
      tasks.push(newTask);
      renderEmpTasks(project);
      renderEmpTracker(project);
      renderClientProgress(project);

      // Persist to backend
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/tasks`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tasks }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Save failed');
        }
        console.log('Task created and saved');
      } catch (err) {
        console.error('Failed to save new task', err);
        // Revert
        const idx = tasks.findIndex((t) => t.id === newId);
        if (idx >= 0) tasks.splice(idx, 1);
        renderEmpTasks(project);
        alert('Failed to save new task. Reverted.');
      }
    });
  }

  // Hook up "Add Phase" button
  const addPhaseBtn = boardControls.querySelector("#btn-add-phase");
  if (addPhaseBtn) {
    addPhaseBtn.addEventListener("click", () => {
      const phaseName = prompt("Enter new phase name:");
      if (!phaseName) return;
      const trimmed = phaseName.trim();
      // Check if phase already exists
      if (Object.keys(phases).includes(trimmed)) {
        alert("Phase already exists!");
        return;
      }
      // Create empty phase column (no tasks yet)
      const emptyPhases = { ...phases, [trimmed]: [] };
      // Re-render to show new empty column
      renderEmpTasks(project);
      renderEmpTracker(project);
      renderClientProgress(project);
    });
  }
}

function renderEmpTracker(project) {
  const tasks = project.tasks || [];
  if (!tasks.length) {
    empTrackerEmpty.style.display = "block";
    empTrackerContent.style.display = "none";
    empPhaseBubbles.innerHTML = "";
    return;
  }

  empTrackerEmpty.style.display = "none";
  empTrackerContent.style.display = "block";
  empPhaseBubbles.innerHTML = "";

  const phases = {};
  tasks.forEach((task) => {
    if (!phases[task.phase]) {
      phases[task.phase] = { total: 0, complete: 0, started: 0 };
    }
    phases[task.phase].total++;
    if (task.status === "complete") phases[task.phase].complete++;
    if (task.status === "started") phases[task.phase].started++;
  });

  Object.entries(phases).forEach(([phaseName, stats]) => {
    let statusClass = "danger";
    let label = "Not Yet Started";
    if (stats.complete === stats.total) {
      statusClass = "ok";
      label = "Complete";
    } else if (stats.started > 0 || stats.complete > 0) {
      statusClass = "warn";
      label = "In Progress";
    }
    const bubble = document.createElement("div");
    bubble.className = "phase-bubble";
    bubble.innerHTML = `
      <span style="font-weight:600;">${phaseName}</span>
      <span class="status-pill ${statusClass}">
        <span class="bubble"></span>
        ${label}
      </span>
      <span style="font-size:0.7rem;color:var(--text-muted);">
        ${stats.complete}/${stats.total} tasks complete
      </span>
    `;
    empPhaseBubbles.appendChild(bubble);
  });
}

function renderEmpComms(project) {
  const projId = project.id;

  if (!localChats.employee.subcontractor[projId]) {
    localChats.employee.subcontractor[projId] = [
      ...(project.chats?.subcontractor || []),
    ];
  }
  if (!localChats.employee.client[projId]) {
    localChats.employee.client[projId] = [...(project.chats?.client || [])];
  }

  const subMessages = localChats.employee.subcontractor[projId];
  empSubChat.innerHTML = subMessages.length
    ? subMessages
        .map(
          (m) => `
      <div class="chat-message">
        <div><strong>${m.from}</strong>: ${m.text}</div>
        <div class="chat-meta">${m.timestamp}</div>
      </div>
    `
        )
        .join("")
    : `<div class="empty-state">No subcontractor communications yet.</div>`;

  const clientMessages = localChats.employee.client[projId];
  empClientChat.innerHTML = clientMessages.length
    ? clientMessages
        .map(
          (m) => `
      <div class="chat-message">
        <div><strong>${m.from}</strong>: ${m.text}</div>
        <div class="chat-meta">${m.timestamp}</div>
      </div>
    `
        )
        .join("")
    : `<div class="empty-state">No client communications yet.</div>`;
}

empSubSend.addEventListener("click", () => {
  if (!activeEmpProjectId || !empSubInput.value.trim()) return;
  const projId = activeEmpProjectId;
  const now = new Date();
  const timestamp = now.toISOString().slice(0, 16).replace("T", " ");
  localChats.employee.subcontractor[projId] =
    localChats.employee.subcontractor[projId] || [];
  localChats.employee.subcontractor[projId].push({
    from: "RCE",
    text: empSubInput.value.trim(),
    timestamp,
  });
  empSubInput.value = "";
  const project = projects.find((p) => p.id === projId);
  if (project) renderEmpComms(project);
});

empSubInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    empSubSend.click();
  }
});

empClientSend.addEventListener("click", () => {
  if (!activeEmpProjectId || !empClientInput.value.trim()) return;
  const projId = activeEmpProjectId;
  const now = new Date();
  const timestamp = now.toISOString().slice(0, 16).replace("T", " ");
  localChats.employee.client[projId] =
    localChats.employee.client[projId] || [];
  localChats.employee.client[projId].push({
    from: "RCE",
    text: empClientInput.value.trim(),
    timestamp,
  });
  empClientInput.value = "";
  const project = projects.find((p) => p.id === projId);
  if (project) renderEmpComms(project);
});

empClientInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    empClientSend.click();
  }
});

// Document upload and management
function renderEmpDocuments(project) {
  const projId = project.id;
  
  // Initialize project docs structure if needed
  if (!projectDocuments[projId]) {
    projectDocuments[projId] = { sections: { 'default': { name: 'Documents', documents: [] } } };
  }
  
  const sections = projectDocuments[projId].sections || {};
  const totalDocs = Object.values(sections).reduce((sum, s) => sum + (s.documents?.length || 0), 0);
  
  empDocumentsContainer.innerHTML = "";
  
  if (totalDocs === 0) {
    empDocumentsContainer.innerHTML = '<div class="empty-state">No documents uploaded yet. Upload or create a section to get started.</div>';
    return;
  }
  
  // Render each section
  Object.entries(sections).forEach(([sectionId, section]) => {
    const sectionEl = document.createElement('div');
    sectionEl.style.cssText = `
      border: 1px solid #ddd;
      border-radius: 6px;
      overflow: hidden;
      background: #f9f9f9;
    `;
    
    const headerEl = document.createElement('div');
    headerEl.style.cssText = `
      padding: 12px;
      background: #f0f0f0;
      border-bottom: 1px solid #ddd;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-weight: 600;
      cursor: pointer;
    `;
    headerEl.textContent = `${section.name} (${section.documents?.length || 0})`;
    
    const deleteBtn = document.createElement('button');
    deleteBtn.textContent = '✕';
    deleteBtn.style.cssText = `
      background: #d9534f;
      color: white;
      border: none;
      border-radius: 3px;
      padding: 4px 8px;
      cursor: pointer;
      font-size: 0.8rem;
    `;
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (sectionId !== 'default' && confirm('Delete this section? Documents will be moved to Documents section.')) {
        // Move docs to default section
        if (projectDocuments[projId].sections['default']) {
          projectDocuments[projId].sections['default'].documents.push(...(section.documents || []));
        }
        delete projectDocuments[projId].sections[sectionId];
        renderEmpDocuments(project);
      }
    });
    
    if (sectionId !== 'default') {
      headerEl.appendChild(deleteBtn);
    }
    
    sectionEl.appendChild(headerEl);
    
    const contentEl = document.createElement('div');
    contentEl.className = 'doc-section-content';
    contentEl.dataset.sectionId = sectionId;
    contentEl.style.cssText = `
      padding: 12px;
      min-height: 60px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    `;
    
    // Drag and drop
    contentEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      contentEl.style.background = '#e8f5e9';
      contentEl.style.borderTop = '2px dashed var(--primary)';
    });
    
    contentEl.addEventListener('dragleave', () => {
      contentEl.style.background = '';
      contentEl.style.borderTop = '';
    });
    
    contentEl.addEventListener('drop', (e) => {
      e.preventDefault();
      contentEl.style.background = '';
      contentEl.style.borderTop = '';
      
      const docData = e.dataTransfer.getData('application/json');
      if (docData) {
        const { fromSectionId, docIdx } = JSON.parse(docData);
        if (fromSectionId && projectDocuments[projId].sections[fromSectionId]) {
          const doc = projectDocuments[projId].sections[fromSectionId].documents[docIdx];
          if (doc) {
            projectDocuments[projId].sections[fromSectionId].documents.splice(docIdx, 1);
            section.documents.push(doc);
            renderEmpDocuments(project);
          }
        }
      }
    });
    
    if (!section.documents || section.documents.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.style.cssText = 'color: #999; font-size: 0.85rem; text-align: center;';
      emptyMsg.textContent = 'Drop documents here or upload new ones';
      contentEl.appendChild(emptyMsg);
    } else {
      section.documents.forEach((doc, docIdx) => {
        const docEl = document.createElement('div');
        docEl.draggable = true;
        docEl.style.cssText = `
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px;
          background: white;
          border: 1px solid #ddd;
          border-radius: 4px;
          cursor: move;
        `;
        
        docEl.addEventListener('dragstart', (e) => {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('application/json', JSON.stringify({ fromSectionId: sectionId, docIdx }));
          docEl.style.opacity = '0.5';
        });
        
        docEl.addEventListener('dragend', () => {
          docEl.style.opacity = '';
        });
        
        const infoDiv = document.createElement('div');
        infoDiv.innerHTML = `
          <strong>${doc.name}</strong>
          <div style="font-size:0.75rem;color:#999;margin-top:3px;">
            ${doc.uploadedAt} • ${doc.size}
          </div>
        `;
        
        const buttonsDiv = document.createElement('div');
        buttonsDiv.style.cssText = 'display:flex;gap:6px;';
        
        const downloadLink = document.createElement('a');
        downloadLink.href = doc.url;
        downloadLink.download = doc.name;
        downloadLink.style.cssText = `
          padding: 5px 10px;
          background: #138f6b;
          color: white;
          border-radius: 3px;
          text-decoration: none;
          font-size: 0.75rem;
          cursor: pointer;
        `;
        downloadLink.textContent = 'Download';
        
        const deleteDocBtn = document.createElement('button');
        deleteDocBtn.style.cssText = `
          padding: 5px 10px;
          background: #d9534f;
          color: white;
          border: none;
          border-radius: 3px;
          cursor: pointer;
          font-size: 0.75rem;
        `;
        deleteDocBtn.textContent = 'Delete';
        deleteDocBtn.addEventListener('click', () => {
          if (confirm('Delete this document?')) {
            section.documents.splice(docIdx, 1);
            renderEmpDocuments(project);
          }
        });
        
        buttonsDiv.appendChild(downloadLink);
        buttonsDiv.appendChild(deleteDocBtn);
        
        docEl.appendChild(infoDiv);
        docEl.appendChild(buttonsDiv);
        contentEl.appendChild(docEl);
      });
    }
    
    sectionEl.appendChild(contentEl);
    empDocumentsContainer.appendChild(sectionEl);
  });
}

empDocUploadBtn.addEventListener('click', () => {
  empDocUploadInput.click();
});

empDocUploadInput.addEventListener('change', () => {
  if (!activeEmpProjectId) return;
  const projId = activeEmpProjectId;
  
  // Initialize project docs if needed
  if (!projectDocuments[projId]) {
    projectDocuments[projId] = { sections: { 'default': { name: 'Documents', documents: [] } } };
  }
  
  Array.from(empDocUploadInput.files).forEach((file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const now = new Date();
      const timestamp = now.toISOString().slice(0, 16).replace("T", " ");
      
      // Add to default section
      projectDocuments[projId].sections['default'].documents.push({
        name: file.name,
        url: e.target.result,
        uploadedAt: timestamp,
        size: (file.size / 1024).toFixed(2) + ' KB'
      });
      
      renderEmpDocuments(projects.find((p) => p.id === projId));
    };
    reader.readAsDataURL(file);
  });
  
  // Reset input
  empDocUploadInput.value = '';
});

empDocCreateSectionBtn.addEventListener('click', () => {
  if (!activeEmpProjectId) return;
  const projId = activeEmpProjectId;
  
  // Initialize project docs if needed
  if (!projectDocuments[projId]) {
    projectDocuments[projId] = { sections: { 'default': { name: 'Documents', documents: [] } } };
  }
  
  // Show inline modal for section creation
  const modalOverlay = document.createElement('div');
  modalOverlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  `;
  
  const modalBox = document.createElement('div');
  modalBox.style.cssText = `
    background: white;
    padding: 24px;
    border-radius: 8px;
    max-width: 400px;
    width: 90%;
    box-shadow: 0 10px 40px rgba(0,0,0,0.2);
  `;
  
  modalBox.innerHTML = `
    <h3 style="margin-top:0;">Create New Section</h3>
    <div style="margin-bottom:16px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Section Name:</label>
      <input type="text" id="new-section-input" placeholder="e.g., Contracts, Reports, etc." style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;">
      <button id="modal-cancel" style="padding:8px 16px;background:#ccc;border:none;border-radius:4px;cursor:pointer;">Cancel</button>
      <button id="modal-save" style="padding:8px 16px;background:var(--primary);color:white;border:none;border-radius:4px;cursor:pointer;">Create Section</button>
    </div>
  `;
  
  modalOverlay.appendChild(modalBox);
  document.body.appendChild(modalOverlay);
  
  const input = modalBox.querySelector('#new-section-input');
  const saveBtn = modalBox.querySelector('#modal-save');
  const cancelBtn = modalBox.querySelector('#modal-cancel');
  
  input.focus();
  
  const cleanup = () => {
    modalOverlay.remove();
  };
  
  saveBtn.addEventListener('click', () => {
    const sectionName = input.value.trim();
    if (!sectionName) {
      alert('Please enter a section name');
      return;
    }
    
    // Create new section
    const sectionId = 'section-' + Date.now();
    projectDocuments[projId].sections[sectionId] = {
      name: sectionName,
      documents: []
    };
    
    cleanup();
    const project = projects.find((p) => p.id === projId);
    if (project) renderEmpDocuments(project);
  });
  
  cancelBtn.addEventListener('click', cleanup);
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) cleanup();
  });
});

document.querySelectorAll("[data-emp-tab]").forEach((tabEl) => {
  tabEl.addEventListener("click", () => {
    const tabName = tabEl.dataset.empTab;
    document
      .querySelectorAll("[data-emp-tab]")
      .forEach((t) => t.classList.remove("active"));
    tabEl.classList.add("active");
    document
      .querySelectorAll("[id^='emp-panel-']")
      .forEach((panel) => panel.classList.remove("active"));
    document.getElementById(`emp-panel-${tabName}`).classList.add("active");
  });
});


// ===========================
// DASHBOARD VIEW (Employee Only)
// ===========================
const dashboardEmpty = document.getElementById("dashboard-empty");
const dashboardTasks = document.getElementById("dashboard-tasks");

function renderDashboard() {
  const currentEmpId = currentUser?.employeeId;
  if (!currentEmpId) return;

  // Find all tasks assigned to this employee across all projects with project reference
  const dashboardTaskMap = {}; // Map to track tasks across projects
  const allAssignedTasks = [];
  
  projects.forEach((project) => {
    (project.tasks || []).forEach((task) => {
      if (task.assigneeId === currentEmpId) {
        const taskWithMeta = { ...task, projectId: project.id, projectName: project.name };
        allAssignedTasks.push(taskWithMeta);
        dashboardTaskMap[`${project.id}-${task.id}`] = { task, project };
      }
    });
  });

  if (!allAssignedTasks.length) {
    dashboardEmpty.style.display = "block";
    dashboardTasks.style.display = "none";
    return;
  }

  dashboardEmpty.style.display = "none";
  dashboardTasks.style.display = "block";

  const dashboardBoard = document.getElementById("dashboard-kanban-board");
  const dashboardControls = document.getElementById("dashboard-board-controls");
  dashboardBoard.innerHTML = "";
  dashboardControls.innerHTML = "";

  // Group tasks by phase
  const phases = {};
  allAssignedTasks.forEach((task) => {
    const phaseName = task.phase || "Unassigned";
    if (!phases[phaseName]) phases[phaseName] = [];
    phases[phaseName].push(task);
  });

  // Build columns for each phase
  Object.entries(phases).forEach(([phaseName, phaseTasks]) => {
    const col = document.createElement("div");
    col.className = "kanban-column";
    col.dataset.phase = phaseName;

    col.innerHTML = `
      <div class="kanban-column-header">
        <div class="kanban-column-title" data-phase-name="${phaseName}">${phaseName}</div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div class="kanban-column-count">${phaseTasks.length} task(s)</div>
          <button class="dashboard-edit-phase" data-phase="${phaseName}" title="Rename section" style="font-size:0.78rem;padding:4px 6px;">✎</button>
        </div>
      </div>
      <div class="kanban-tasks"></div>
    `;

    const listEl = col.querySelector(".kanban-tasks");

    phaseTasks.forEach((task) => {
      const lastComment =
        task.comments && task.comments.length
          ? task.comments[task.comments.length - 1]
          : null;

      const card = document.createElement("div");
      card.className = "kanban-card";
      card.draggable = true;
      card.dataset.taskId = String(task.id);
      card.dataset.projectId = task.projectId;

      const statusColor = task.status === "complete" ? "#28a745" : task.status === "started" ? "#ffc107" : "#ccc";
      const statusLabel = task.status === "complete" ? "Complete" : task.status === "started" ? "Started" : "Not Started";

      card.innerHTML = `
        <div class="kanban-card-header">
          <input
            type="text"
            class="kanban-title-input"
            data-task-id="${task.id}"
            data-project-id="${task.projectId}"
            value="${task.title}"
            title="Edit task title"
          />
          <div class="kanban-badge">${task.due || "No due date"}</div>
        </div>
        <div class="kanban-meta">
          <strong>Project:</strong> ${task.projectName}
          <br/>
          <strong>Status:</strong> <span style="display:inline-block;padding:2px 6px;border-radius:2px;background-color:${statusColor};color:white;font-size:0.7rem;">${statusLabel}</span>
        </div>
        <div class="kanban-status-row">
          <label>Status:</label>
          <select class="kanban-status-select" data-task-id="${task.id}" data-project-id="${task.projectId}">
            <option value="not-started">Not Yet Started</option>
            <option value="started">Started</option>
            <option value="complete">Complete</option>
          </select>
        </div>
        <div class="kanban-comment-latest">
          ${
            lastComment
              ? `"${lastComment.text}" — ${lastComment.author} (${lastComment.timestamp})`
              : "<span style='color:var(--text-muted);'>No comments yet.</span>"
          }
        </div>
        <input
          type="text"
          class="kanban-comment-input"
          data-task-id="${task.id}"
          data-project-id="${task.projectId}"
          placeholder="Add a comment…"
        />
        <div style="margin-top:6px;text-align:right;">
          <button class="dashboard-acknowledge-btn" data-task-id="${task.id}" data-project-id="${task.projectId}" style="padding:4px 8px;font-size:0.75rem;margin-right:4px;">Acknowledge</button>
          <button class="dashboard-delete-task" data-task-id="${task.id}" data-project-id="${task.projectId}" style="font-size:0.75rem;padding:4px 6px;color:#d9534f;">Delete</button>
        </div>
      `;

      // Drag events
      card.addEventListener("dragstart", (e) => {
        if (e.target.closest("input") || e.target.closest("select")) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData("text/plain", String(task.id));
        e.dataTransfer.setData("projectId", task.projectId);
        card.classList.add("dragging");
      });

      card.addEventListener("dragend", () => {
        card.classList.remove("dragging");
      });

      listEl.appendChild(card);
    });

    dashboardBoard.appendChild(col);

    // Hook up edit phase/section button
    const editBtn = col.querySelector('.dashboard-edit-phase');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        const titleEl = col.querySelector('.kanban-column-title');
        const oldName = phaseName;
        
        // Create inline input
        const input = document.createElement('input');
        input.type = 'text';
        input.value = oldName;
        input.style.cssText = `
          padding: 4px 8px;
          border: 2px solid var(--primary);
          border-radius: 4px;
          font-size: 1rem;
          font-weight: 600;
          min-width: 150px;
        `;
        
        titleEl.replaceWith(input);
        input.focus();
        input.select();
        
        const saveChanges = async () => {
          const newName = input.value.trim();
          
          // Replace input back with title
          const newTitleEl = document.createElement('div');
          newTitleEl.className = 'kanban-column-title';
          newTitleEl.dataset.phaseName = oldName;
          newTitleEl.textContent = oldName; // Temporarily keep old name
          input.replaceWith(newTitleEl);
          
          if (!newName || newName === oldName) return;
          
          // Update all tasks in all projects that have this phase name and are assigned to current employee
          let allUpdated = [];
          projects.forEach((project) => {
            (project.tasks || []).forEach((task) => {
              if (task.phase === oldName && task.assigneeId === currentEmpId) {
                task.phase = newName;
                allUpdated.push({ project, task });
              }
            });
          });

          // Persist each project's changes
          try {
            let allSuccess = true;
            for (const { project } of allUpdated) {
              const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/tasks`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tasks: project.tasks }),
              });
              if (!res.ok) {
                allSuccess = false;
                break;
              }
            }
            if (allSuccess) {
              renderDashboard();
            } else {
              throw new Error('One or more saves failed');
            }
          } catch (err) {
            console.error('Failed to persist section rename', err);
            // Revert changes
            allUpdated.forEach(({ task }) => {
              task.phase = oldName;
            });
            renderDashboard();
            alert('Failed to save section rename. Changes reverted.');
          }
        };
        
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            saveChanges();
          } else if (e.key === 'Escape') {
            const titleEl = document.createElement('div');
            titleEl.className = 'kanban-column-title';
            titleEl.dataset.phaseName = oldName;
            titleEl.textContent = oldName;
            input.replaceWith(titleEl);
          }
        });
        
        input.addEventListener('blur', saveChanges);
      });
    }
  });

  // Hook up status change dropdowns
  dashboardBoard.querySelectorAll(".kanban-status-select").forEach((selectEl) => {
    const taskId = Number(selectEl.dataset.taskId);
    const projectId = selectEl.dataset.projectId;
    const { task, project } = dashboardTaskMap[`${projectId}-${taskId}`] || {};
    
    if (!task || !project) return;
    selectEl.value = task.status || "not-started";

    selectEl.addEventListener("change", async (e) => {
      task.status = e.target.value;
      
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/tasks`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tasks: project.tasks }),
        });
        if (!res.ok) throw new Error('Save failed');
        renderDashboard();
      } catch (err) {
        console.error('Failed to save status', err);
        alert('Failed to save status');
        selectEl.value = task.status; // Revert
      }
    });
  });

  // Hook up comment inputs
  dashboardBoard.querySelectorAll(".kanban-comment-input").forEach((inputEl) => {
    const taskId = Number(inputEl.dataset.taskId);
    const projectId = inputEl.dataset.projectId;
    const { task, project } = dashboardTaskMap[`${projectId}-${taskId}`] || {};
    
    if (!task || !project) return;

    inputEl.addEventListener("keydown", async (e) => {
      if (e.key === "Enter" && inputEl.value.trim()) {
        const now = new Date();
        const ts = now.toISOString().slice(0, 16).replace("T", " ");
        task.comments = task.comments || [];
        task.comments.push({
          text: inputEl.value.trim(),
          author: currentUser.email,
          timestamp: ts,
        });
        inputEl.value = "";

        try {
          const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/tasks`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tasks: project.tasks }),
          });
          if (!res.ok) throw new Error('Save failed');
          renderDashboard();
        } catch (err) {
          console.error('Failed to save comment', err);
          alert('Failed to save comment');
          task.comments.pop(); // Revert
        }
      }
    });
  });

  // Hook up acknowledge buttons
  dashboardBoard.querySelectorAll(".dashboard-acknowledge-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const taskId = Number(btn.dataset.taskId);
      const projectId = btn.dataset.projectId;
      const { task, project } = dashboardTaskMap[`${projectId}-${taskId}`] || {};
      
      if (!task || !project) return;

      const now = new Date();
      const ts = now.toISOString().slice(0, 16).replace("T", " ");
      task.comments = task.comments || [];
      task.comments.push({
        text: `Task acknowledged by ${currentUser.email}`,
        author: currentUser.email,
        timestamp: ts,
      });

      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/tasks`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tasks: project.tasks }),
        });
        if (!res.ok) throw new Error('Save failed');
        btn.disabled = true;
        btn.textContent = "✓ Acknowledged";
        btn.style.backgroundColor = "#6c757d";
      } catch (err) {
        console.error('Failed to acknowledge task', err);
        alert('Failed to acknowledge task');
      }
    });
  });

  // Hook up delete buttons
  dashboardBoard.querySelectorAll(".dashboard-delete-task").forEach((deleteBtn) => {
    const taskId = Number(deleteBtn.dataset.taskId);
    const projectId = deleteBtn.dataset.projectId;
    
    deleteBtn.addEventListener("click", async () => {
      if (!confirm("Delete this task?")) return;
      
      const { task, project } = dashboardTaskMap[`${projectId}-${taskId}`] || {};
      if (!project) return;
      
      const tasks = project.tasks || [];
      const idx = tasks.findIndex((t) => t.id === taskId);
      if (idx >= 0) {
        const deletedTask = tasks[idx];
        tasks.splice(idx, 1);

        try {
          const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/tasks`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tasks }),
          });
          if (!res.ok) throw new Error('Save failed');
          renderDashboard();
        } catch (err) {
          console.error('Failed to delete task', err);
          tasks.splice(idx, 0, deletedTask);
          renderDashboard();
          alert('Failed to delete task');
        }
      }
    });
  });

  // Drag & drop for moving between phases
  const columns = dashboardBoard.querySelectorAll(".kanban-column");
  columns.forEach((col) => {
    col.addEventListener("dragover", (e) => {
      e.preventDefault();
      col.classList.add("drop-target");
    });

    col.addEventListener("dragleave", () => {
      col.classList.remove("drop-target");
    });

    col.addEventListener("drop", async (e) => {
      e.preventDefault();
      col.classList.remove("drop-target");
      const taskId = e.dataTransfer.getData("text/plain");
      const projectId = e.dataTransfer.getData("projectId");
      const phaseName = col.dataset.phase || "Unassigned";
      
      const { task, project } = dashboardTaskMap[`${projectId}-${taskId}`] || {};
      if (!task) return;

      task.phase = phaseName;
      
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/tasks`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tasks: project.tasks }),
        });
        if (!res.ok) throw new Error('Save failed');
        renderDashboard();
      } catch (err) {
        console.error('Failed to move task', err);
        alert('Failed to move task');
      }
    });
  });

  // Add new task button
  const addTaskBtn = document.createElement("button");
  addTaskBtn.textContent = "+ New Task";
  addTaskBtn.style.cssText = "padding:8px 12px;font-size:0.85rem;";
  addTaskBtn.addEventListener("click", async () => {
    // Show inline modal for task creation
    const modalOverlay = document.createElement('div');
    modalOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    `;
    
    const modalBox = document.createElement('div');
    modalBox.style.cssText = `
      background: white;
      padding: 24px;
      border-radius: 8px;
      max-width: 400px;
      width: 90%;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2);
    `;
    
    const projectsWithNames = projects.map((p) => p.name).join(", ");
    modalBox.innerHTML = `
      <h3 style="margin-top:0;">Create New Task</h3>
      <div style="margin-bottom:12px;">
        <label style="display:block;margin-bottom:4px;font-weight:500;">Task Title:</label>
        <input type="text" id="new-task-title" placeholder="Enter task title" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
      </div>
      <div style="margin-bottom:12px;">
        <label style="display:block;margin-bottom:4px;font-weight:500;">Project:</label>
        <select id="new-task-project" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
          ${projects.map((p, i) => `<option value="${p.id}" ${i === 0 ? 'selected' : ''}>${p.name}</option>`).join('')}
        </select>
      </div>
      <div style="margin-bottom:16px;">
        <label style="display:block;margin-bottom:4px;font-weight:500;">Section:</label>
        <input type="text" id="new-task-section" placeholder="e.g., Unassigned" value="Unassigned" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button id="modal-cancel" style="padding:8px 16px;background:#ccc;border:none;border-radius:4px;cursor:pointer;">Cancel</button>
        <button id="modal-save" style="padding:8px 16px;background:var(--primary);color:white;border:none;border-radius:4px;cursor:pointer;">Create Task</button>
      </div>
    `;
    
    modalOverlay.appendChild(modalBox);
    document.body.appendChild(modalOverlay);
    
    const titleInput = modalBox.querySelector('#new-task-title');
    const projectSelect = modalBox.querySelector('#new-task-project');
    const sectionInput = modalBox.querySelector('#new-task-section');
    const saveBtn = modalBox.querySelector('#modal-save');
    const cancelBtn = modalBox.querySelector('#modal-cancel');
    
    titleInput.focus();
    
    const cleanup = () => {
      modalOverlay.remove();
    };
    
    saveBtn.addEventListener('click', async () => {
      const title = titleInput.value.trim();
      const section = sectionInput.value.trim() || 'Unassigned';
      const projectId = projectSelect.value;
      const project = projects.find((p) => p.id === projectId);
      
      if (!title || !project) {
        alert('Please fill in all fields');
        return;
      }
      
      const newId = Math.max(...(project.tasks?.map((t) => t.id) || []), 0) + 1;
      const newTask = {
        id: newId,
        title: title,
        phase: section,
        status: "not-started",
        assigneeId: currentEmpId,
        due: null,
        comments: [],
      };
      (project.tasks = project.tasks || []).push(newTask);
      
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/tasks`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tasks: project.tasks }),
        });
        if (!res.ok) throw new Error('Save failed');
        cleanup();
        renderDashboard();
      } catch (err) {
        console.error('Failed to create task', err);
        alert('Failed to create task');
        project.tasks.pop();
      }
    });
    
    cancelBtn.addEventListener('click', cleanup);
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) cleanup();
    });
  });

  // Add new section button
  const addPhaseBtn = document.createElement("button");
  addPhaseBtn.textContent = "+ New Section";
  addPhaseBtn.style.cssText = "padding:8px 12px;font-size:0.85rem;";
  addPhaseBtn.addEventListener("click", () => {
    // Show inline modal for section creation
    const modalOverlay = document.createElement('div');
    modalOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    `;
    
    const modalBox = document.createElement('div');
    modalBox.style.cssText = `
      background: white;
      padding: 24px;
      border-radius: 8px;
      max-width: 400px;
      width: 90%;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2);
    `;
    
    modalBox.innerHTML = `
      <h3 style="margin-top:0;">Create New Section</h3>
      <div style="margin-bottom:12px;">
        <label style="display:block;margin-bottom:4px;font-weight:500;">Section Name:</label>
        <input type="text" id="new-section-name" placeholder="Enter section name" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
      </div>
      <div style="margin-bottom:16px;">
        <label style="display:block;margin-bottom:4px;font-weight:500;">Project:</label>
        <select id="new-section-project" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
          ${projects.map((p, i) => `<option value="${p.id}" ${i === 0 ? 'selected' : ''}>${p.name}</option>`).join('')}
        </select>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button id="modal-cancel" style="padding:8px 16px;background:#ccc;border:none;border-radius:4px;cursor:pointer;">Cancel</button>
        <button id="modal-save" style="padding:8px 16px;background:var(--primary);color:white;border:none;border-radius:4px;cursor:pointer;">Create Section</button>
      </div>
    `;
    
    modalOverlay.appendChild(modalBox);
    document.body.appendChild(modalOverlay);
    
    const nameInput = modalBox.querySelector('#new-section-name');
    const projectSelect = modalBox.querySelector('#new-section-project');
    const saveBtn = modalBox.querySelector('#modal-save');
    const cancelBtn = modalBox.querySelector('#modal-cancel');
    
    nameInput.focus();
    
    const cleanup = () => {
      modalOverlay.remove();
    };
    
    saveBtn.addEventListener('click', async () => {
      const sectionName = nameInput.value.trim();
      const projectId = projectSelect.value;
      const project = projects.find((p) => p.id === projectId);
      
      if (!sectionName || !project) {
        alert('Please fill in all fields');
        return;
      }
      
      const newId = Math.max(...(project.tasks?.map((t) => t.id) || []), 0) + 1;
      const newTask = {
        id: newId,
        title: `New task in ${sectionName}`,
        phase: sectionName,
        status: "not-started",
        assigneeId: currentEmpId,
        due: null,
        comments: [],
      };
      (project.tasks = project.tasks || []).push(newTask);
      
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/tasks`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tasks: project.tasks }),
        });
        if (!res.ok) throw new Error('Save failed');
        cleanup();
        renderDashboard();
      } catch (err) {
        console.error('Failed to create section', err);
        alert('Failed to create section');
        project.tasks.pop();
      }
    });
    
    cancelBtn.addEventListener('click', cleanup);
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) cleanup();
    });
  });

  dashboardControls.appendChild(addTaskBtn);
  dashboardControls.appendChild(addPhaseBtn);
}

// ===========================
// CLIENT VIEW LOGIC
// ===========================
const clientSelectEl = document.getElementById("client-select");
const clientProjectListEl = document.getElementById("client-project-list");
const clientProjectCountEl = document.getElementById("client-project-count");
const clientDetailTitle = document.getElementById("client-detail-title");
const clientDetailSubtitle = document.getElementById("client-detail-subtitle");
const clientDetailBadge = document.getElementById("client-detail-badge");
const clientInfoGrid = document.getElementById("client-info-grid");
const clientRetainerReminder = document.getElementById(
  "client-retainer-reminder"
);
const clientBillingKpis = document.getElementById("client-billing-kpis");
const clientBillingDetails = document.getElementById(
  "client-billing-details"
);
const clientProgressKpis = document.getElementById("client-progress-kpis");
const clientPhaseBubbles = document.getElementById("client-phase-bubbles");
const clientChatBox = document.getElementById("client-chat-box");
const clientChatInput = document.getElementById("client-chat-input");
const clientChatSend = document.getElementById("client-chat-send");

let activeClientId = null;
let activeClientProjectId = null;

function initClientSelect() {
  if (!clients.length && currentUserRole === "client" && projects.length) {
    // fallback: client has one implicit id from their projects
    const firstClientId = projects[0].clientId;
    activeClientId = firstClientId;
    clientSelectEl.innerHTML = `<option value="${firstClientId}">${projects[0].clientName ||
      "Client"}</option>`;
    clientSelectEl.value = firstClientId;
  } else {
    activeClientId = clients[0]?.id || null;
    clientSelectEl.innerHTML = clients
      .map((c) => `<option value="${c.id}">${c.name}</option>`)
      .join("");
    if (activeClientId) clientSelectEl.value = activeClientId;
  }

  clientSelectEl.addEventListener("change", () => {
    activeClientId = clientSelectEl.value;
    renderClientProjectList();
    resetClientDetail();
  });
}

function renderClientProjectList() {
  const list = projects.filter((p) =>
    activeClientId ? p.clientId === activeClientId : true
  );
  clientProjectListEl.innerHTML = "";
  clientProjectCountEl.textContent = `${list.length} project(s)`;
  list.forEach((project) => {
    const totalOwed =
      (project.retainers || []).reduce(
        (sum, r) => sum + (!r.paid ? r.amount : 0),
        0
      ) || 0;
    const item = document.createElement("div");
    item.className = "project-item";
    item.dataset.projectId = project.id;
    item.innerHTML = `
      <div class="project-main">
        <div class="project-title">${project.id} – ${project.name}</div>
        <div class="project-subtitle">
          Start: ${project.startDate || ""} • Owed: ${formatCurrency(
      totalOwed
    )}
        </div>
      </div>
      <div class="project-metric">
        <span>${formatCurrency(totalOwed)}</span>
        <span class="label">Amount Owed</span>
      </div>
    `;
    item.addEventListener("click", () => selectClientProject(project.id));
    clientProjectListEl.appendChild(item);
  });
}

function resetClientDetail() {
  activeClientProjectId = null;
  clientDetailTitle.textContent = "Select a project";
  clientDetailSubtitle.textContent =
    "Retainer status, billing, and progress will appear here.";
  clientDetailBadge.style.display = "none";
  clientInfoGrid.innerHTML = "";
  clientRetainerReminder.style.display = "none";
  clientBillingKpis.innerHTML = "";
  clientBillingDetails.innerHTML = "";
  clientProgressKpis.innerHTML = "";
  clientPhaseBubbles.innerHTML = "";
  clientChatBox.innerHTML = "";
}

function selectClientProject(projectId) {
  activeClientProjectId = projectId;
  document
    .querySelectorAll("#client-project-list .project-item")
    .forEach((el) => el.classList.remove("active"));
  const activeEl = document.querySelector(
    `#client-project-list .project-item[data-project-id="${projectId}"]`
  );
  if (activeEl) activeEl.classList.add("active");

  const project = projects.find((p) => p.id === projectId);
  if (!project) return;

  clientDetailTitle.textContent = `${project.id} – ${project.name}`;
  clientDetailSubtitle.textContent = `PM: ${project.pmName || ""}`;
  clientDetailBadge.style.display = "inline-block";
  clientDetailBadge.textContent = `Project start: ${project.startDate || "-"}`;

  renderClientInfo(project);
  renderClientBilling(project);
  renderClientProgress(project);
  renderClientComms(project);
}

function renderClientInfo(project) {
  clientInfoGrid.innerHTML = `
    <div class="info-field">
      <label>Project Name</label>
      <span>${project.name}</span>
    </div>
    <div class="info-field">
      <label>Project Number</label>
      <span>${project.id}</span>
    </div>
    <div class="info-field">
      <label>Project Start Date</label>
      <span>${project.startDate || "-"}</span>
    </div>
    <div class="info-field">
      <label>Project Manager</label>
      <span>${project.pmName || "-"}</span>
    </div>
    <div class="info-field">
      <label>Project Manager Email</label>
      <span>pm@example.com</span>
    </div>
    <div class="info-field">
      <label>Client Name</label>
      <span>${project.clientName || "-"}</span>
    </div>
    <div class="info-field">
      <label>Client Contact</label>
      <span>${project.clientContact || "-"}</span>
    </div>
  `;

  const initialRetainer = (project.retainers || [])[0];
  if (initialRetainer && !initialRetainer.paid) {
    clientRetainerReminder.style.display = "inline-block";
  } else {
    clientRetainerReminder.style.display = "none";
  }
}

function renderClientBilling(project) {
  const retainers = project.retainers || [];
  const totalRetainers = retainers.reduce((sum, r) => sum + r.amount, 0);
  const paidRetainers = retainers.reduce(
    (sum, r) => sum + (r.paid ? r.amount : 0),
    0
  );

  clientBillingKpis.innerHTML = `
    <div class="kpi">
      <div class="kpi-label">Contract Total</div>
      <div class="kpi-value">${formatCurrency(
        project.billing?.contractTotal || 0
      )}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total Retainers</div>
      <div class="kpi-value">${formatCurrency(totalRetainers)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Retainers Paid</div>
      <div class="kpi-value">${formatCurrency(paidRetainers)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Retainers Remaining</div>
      <div class="kpi-value">${formatCurrency(
        totalRetainers - paidRetainers
      )}</div>
    </div>
  `;

  const retainerRows = retainers
    .map(
      (r) => `
    <tr>
      <td>${r.label}</td>
      <td>${formatCurrency(r.amount)}</td>
      <td>${r.due}</td>
      <td>${r.paid ? "Paid" : "Not Paid"}</td>
      <td>${r.paidDate || "-"}</td>
    </tr>
  `
    )
    .join("");

  clientBillingDetails.innerHTML = `
    <h4 style="margin:8px 0;font-size:0.9rem;">Retainer Schedule</h4>
    <table>
      <thead>
        <tr>
          <th>Retainer</th>
          <th>Amount</th>
          <th>Due Date</th>
          <th>Status</th>
          <th>Paid Date</th>
        </tr>
      </thead>
      <tbody>
        ${
          retainerRows ||
          `<tr><td colspan="5" style="text-align:center;font-size:0.78rem;color:var(--text-muted);">No retainers set up yet.</td></tr>`
        }
      </tbody>
    </table>
  `;
}

function renderClientProgress(project) {
  const phases = project.billing?.phases || [];
  const tasks = project.tasks || [];

  const phaseStats = {};
  tasks.forEach((t) => {
    if (!phaseStats[t.phase]) {
      phaseStats[t.phase] = { total: 0, complete: 0, started: 0 };
    }
    phaseStats[t.phase].total++;
    if (t.status === "complete") phaseStats[t.phase].complete++;
    if (t.status === "started") phaseStats[t.phase].started++;
  });

  const totalPhases = phases.length;
  let phasesComplete = 0;
  let phasesInProgress = 0;
  phases.forEach((p) => {
    const s = phaseStats[p.name];
    if (!s || !s.total) return;
    if (s.complete === s.total) phasesComplete++;
    else if (s.started > 0 || s.complete > 0) phasesInProgress++;
  });
  const phasesNotStarted = totalPhases - phasesComplete - phasesInProgress;

  clientProgressKpis.innerHTML = `
    <div class="kpi">
      <div class="kpi-label">Total Phases</div>
      <div class="kpi-value">${totalPhases}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Phases Complete</div>
      <div class="kpi-value">${phasesComplete}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">In Progress</div>
      <div class="kpi-value">${phasesInProgress}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Not Yet Started</div>
      <div class="kpi-value">${phasesNotStarted}</div>
    </div>
  `;

  clientPhaseBubbles.innerHTML = "";
  phases.forEach((p) => {
    const s = phaseStats[p.name] || { total: 0, complete: 0, started: 0 };
    let statusClass = "danger";
    let label = "Not Yet Started";
    if (s.total && s.complete === s.total) {
      statusClass = "ok";
      label = "Complete";
    } else if (s.total && (s.started > 0 || s.complete > 0)) {
      statusClass = "warn";
      label = "In Progress";
    }
    const bubble = document.createElement("div");
    bubble.className = "phase-bubble";
    bubble.innerHTML = `
      <span style="font-weight:600;">${p.name}</span>
      <span class="status-pill ${statusClass}">
        <span class="bubble"></span>
        ${label}
      </span>
      <span style="font-size:0.7rem;color:var(--text-muted);">
        Contract: ${formatCurrency(p.budget)}
      </span>
    `;
    clientPhaseBubbles.appendChild(bubble);
  });

  if (project.erosionReports && project.erosionReports.length) {
    const wrap = document.createElement("div");
    wrap.style.marginTop = "8px";
    wrap.innerHTML = `<div style="font-size:0.8rem;font-weight:600;margin-bottom:4px;">Erosion Monitoring Reports</div>`;
    project.erosionReports.forEach((r) => {
      const link = document.createElement("div");
      link.style.fontSize = "0.78rem";
      link.innerHTML = `• <a href="${r.href}" target="_blank">${r.linkText}</a> (${r.date})`;
      wrap.appendChild(link);
    });
    clientPhaseBubbles.appendChild(wrap);
  }
}

function renderClientComms(project) {
  const projId = project.id;
  if (!localChats.client[projId]) {
    localChats.client[projId] = [...(project.chats?.client || [])];
  }
  const messages = localChats.client[projId];
  clientChatBox.innerHTML = messages.length
    ? messages
        .map(
          (m) => `
      <div class="chat-message">
        <div><strong>${m.from}</strong>: ${m.text}</div>
        <div class="chat-meta">${m.timestamp}</div>
      </div>
    `
        )
        .join("")
    : `<div class="empty-state">No communication yet. Use this space to store all project messages.</div>`;
}

clientChatSend.addEventListener("click", () => {
  if (!activeClientProjectId || !clientChatInput.value.trim()) return;
  const projId = activeClientProjectId;
  const now = new Date();
  const timestamp = now.toISOString().slice(0, 16).replace("T", " ");
  localChats.client[projId] = localChats.client[projId] || [];
  localChats.client[projId].push({
    from: "Client",
    text: clientChatInput.value.trim(),
    timestamp,
  });
  clientChatInput.value = "";
  const project = projects.find((p) => p.id === projId);
  if (project) renderClientComms(project);
});

document.querySelectorAll("[data-client-tab]").forEach((tabEl) => {
  tabEl.addEventListener("click", () => {
    const tabName = tabEl.dataset.clientTab;
    document
      .querySelectorAll("[data-client-tab]")
      .forEach((t) => t.classList.remove("active"));
    tabEl.classList.add("active");
    document
      .querySelectorAll("[id^='client-panel-']")
      .forEach((panel) => panel.classList.remove("active"));
    document
      .getElementById(`client-panel-${tabName}`)
      .classList.add("active");
  });
});

// ===========================
// SUBCONTRACTOR VIEW LOGIC
// ===========================
const subSelectEl = document.getElementById("sub-select");
const subDeliverableListEl = document.getElementById(
  "sub-deliverable-list"
);
const subDeliverableCountEl = document.getElementById(
  "sub-deliverable-count"
);
const subDetailTitle = document.getElementById("sub-detail-title");
const subDetailSubtitle = document.getElementById("sub-detail-subtitle");
const subDetailBadge = document.getElementById("sub-detail-badge");
const subInfoGrid = document.getElementById("sub-info-grid");
const subProgressWrapper = document.getElementById("sub-progress-wrapper");
const subChatBox = document.getElementById("sub-chat-box");
const subChatInput = document.getElementById("sub-chat-input");
const subChatSend = document.getElementById("sub-chat-send");
const subAddDeliverableBtn = document.getElementById("sub-add-deliverable-btn");

let activeSubId = null;
let activeDeliverableId = null;

// Add deliverable button handler
if (subAddDeliverableBtn) {
  subAddDeliverableBtn.addEventListener('click', () => {
    // Show inline modal for deliverable creation
    const modalOverlay = document.createElement('div');
    modalOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    `;
    
    const modalBox = document.createElement('div');
    modalBox.style.cssText = `
      background: white;
      padding: 24px;
      border-radius: 8px;
      max-width: 400px;
      width: 90%;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2);
    `;
    
    modalBox.innerHTML = `
      <h3 style="margin-top:0;">Create New Deliverable</h3>
      <div style="margin-bottom:12px;">
        <label style="display:block;margin-bottom:4px;font-weight:500;">Title:</label>
        <input type="text" id="new-deliverable-title" placeholder="Enter deliverable title" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
      </div>
      <div style="margin-bottom:12px;">
        <label style="display:block;margin-bottom:4px;font-weight:500;">Project Name:</label>
        <input type="text" id="new-deliverable-project" placeholder="Enter project name" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
      </div>
      <div style="margin-bottom:16px;">
        <label style="display:block;margin-bottom:4px;font-weight:500;">Due Date:</label>
        <input type="date" id="new-deliverable-due" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button id="modal-cancel" style="padding:8px 16px;background:#ccc;border:none;border-radius:4px;cursor:pointer;">Cancel</button>
        <button id="modal-save" style="padding:8px 16px;background:var(--primary);color:white;border:none;border-radius:4px;cursor:pointer;">Create Deliverable</button>
      </div>
    `;
    
    modalOverlay.appendChild(modalBox);
    document.body.appendChild(modalOverlay);
    
    const titleInput = modalBox.querySelector('#new-deliverable-title');
    const projectInput = modalBox.querySelector('#new-deliverable-project');
    const dueInput = modalBox.querySelector('#new-deliverable-due');
    const saveBtn = modalBox.querySelector('#modal-save');
    const cancelBtn = modalBox.querySelector('#modal-cancel');
    
    // Set default due date to today
    dueInput.value = new Date().toISOString().slice(0, 10);
    titleInput.focus();
    
    const cleanup = () => {
      modalOverlay.remove();
    };
    
    saveBtn.addEventListener('click', () => {
      const title = titleInput.value.trim();
      const projectName = projectInput.value.trim();
      const dueDate = dueInput.value;
      
      if (!title || !projectName) {
        alert('Please fill in title and project name');
        return;
      }
      
      const newId = 'deliv-' + Date.now();
      const newDeliverable = {
        id: newId,
        subcontractorId: activeSubId,
        projectId: projectName.toLowerCase().replace(/\s+/g, '-'),
        projectName: projectName,
        title: title,
        requestedDate: new Date().toISOString().slice(0, 10),
        dueDate: dueDate || new Date().toISOString().slice(0, 10),
        status: 'not-started',
        progressPercent: 0,
        chats: []
      };
      
      subcontractorDeliverables.push(newDeliverable);
      cleanup();
      renderSubDeliverables();
      selectSubDeliverable(newId);
    });
    
    cancelBtn.addEventListener('click', cleanup);
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) cleanup();
    });
  });
}

function initSubSelect() {
  if (currentUserRole === "subcontractor") {
    // Automatically use the logged-in subcontractor's ID
    const subMeta = subcontractors[0];
    if (subMeta) {
      activeSubId = subMeta.id;
    }
  } else {
    // For other roles (shouldn't happen, but fallback)
    activeSubId = subcontractors[0]?.id || null;
  }
}

function renderSubDeliverables() {
  const list = subcontractorDeliverables.filter((d) =>
    activeSubId ? d.subcontractorId === activeSubId : true
  );
  subDeliverableListEl.innerHTML = "";
  subDeliverableCountEl.textContent = `${list.length} deliverable(s)`;
  list.forEach((d) => {
    const item = document.createElement("div");
    item.className = "project-item";
    item.dataset.deliverableId = d.id;
    
    const isComplete = d.status === "complete";
    
    item.innerHTML = `
      <input 
        type="checkbox" 
        class="deliverable-checkbox" 
        data-deliverable-id="${d.id}"
        ${isComplete ? 'checked' : ''}
        style="margin-right:12px;width:18px;height:18px;cursor:pointer;flex-shrink:0;"
      />
      <div class="project-main">
        <div class="project-title" style="${isComplete ? 'text-decoration:line-through;opacity:0.6;' : ''}">${d.title}</div>
        <div class="project-subtitle">
          Project: ${d.projectName} • Requested: ${d.requestedDate}
        </div>
      </div>
      <div class="project-metric">
        <span>${
          d.status === "complete"
            ? "Complete"
            : d.status === "in-progress"
            ? "In Progress"
            : "Not Started"
        }</span>
      </div>
    `;
    
    // Handle checkbox clicks
    const checkbox = item.querySelector('.deliverable-checkbox');
    checkbox.addEventListener('click', (e) => {
      e.stopPropagation();
      const checked = checkbox.checked;
      d.status = checked ? "complete" : "not-started";
      d.progressPercent = checked ? 100 : 0;
      renderSubDeliverables();
      if (activeDeliverableId === d.id) {
        selectSubDeliverable(d.id);
      }
    });
    
    item.addEventListener("click", (e) => {
      // Don't navigate if clicking checkbox
      if (e.target.closest('.deliverable-checkbox')) return;
      selectSubDeliverable(d.id);
    });
    subDeliverableListEl.appendChild(item);
  });
}

function resetSubDetail() {
  activeDeliverableId = null;
  subDetailTitle.textContent = "Select a deliverable";
  subDetailSubtitle.textContent =
    "Request details and communication will appear here.";
  subDetailBadge.style.display = "none";
  subInfoGrid.innerHTML = "";
  subProgressWrapper.innerHTML = "";
  subChatBox.innerHTML = "";
}

function selectSubDeliverable(delivId) {
  activeDeliverableId = delivId;
  document
    .querySelectorAll("#sub-deliverable-list .project-item")
    .forEach((el) => el.classList.remove("active"));
  const activeEl = document.querySelector(
    `#sub-deliverable-list .project-item[data-deliverable-id="${delivId}"]`
  );
  if (activeEl) activeEl.classList.add("active");

  const d = subcontractorDeliverables.find((x) => x.id === delivId);
  if (!d) return;

  subDetailTitle.textContent = d.title;
  subDetailSubtitle.textContent = `Project: ${d.projectName}`;
  subDetailBadge.style.display = "inline-block";
  subDetailBadge.textContent = `Requested: ${d.requestedDate}`;

  renderSubInfo(d);
  renderSubProgress(d);
  renderSubComms(d);
}

function renderSubInfo(d) {
  const sub = subcontractors.find((s) => s.id === d.subcontractorId);
  const project = projects.find((p) => p.id === d.projectId);
  subInfoGrid.innerHTML = `
    <div class="info-field">
      <label>Deliverable</label>
      <input type="text" id="sub-deliv-title" value="${d.title}" style="flex:1;padding:6px 8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;" />
    </div>
    <div class="info-field">
      <label>Subcontractor</label>
      <span>${sub ? sub.name : d.subcontractorId}</span>
    </div>
    <div class="info-field">
      <label>Project</label>
      <input type="text" id="sub-deliv-project" value="${d.projectName}" style="flex:1;padding:6px 8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;" />
    </div>
    <div class="info-field">
      <label>Requested Date</label>
      <input type="date" id="sub-deliv-requested" value="${d.requestedDate}" style="flex:1;padding:6px 8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;" />
    </div>
    <div class="info-field">
      <label>Due Date</label>
      <input type="date" id="sub-deliv-due" value="${d.dueDate}" style="flex:1;padding:6px 8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;" />
    </div>
    <div class="info-field">
      <label>Status</label>
      <span>${d.status}</span>
    </div>
    <div style="margin-top:12px;">
      <button id="sub-delete-deliv" style="padding:8px 16px;font-size:0.85rem;background:#d9534f;color:white;border:none;border-radius:4px;cursor:pointer;">Delete Deliverable</button>
    </div>
  `;
  
  // Add change handlers for editable fields
  document.getElementById('sub-deliv-title').addEventListener('change', (e) => {
    d.title = e.target.value;
    renderSubDeliverables();
    subDetailTitle.textContent = d.title;
  });
  
  document.getElementById('sub-deliv-project').addEventListener('change', (e) => {
    d.projectName = e.target.value;
    renderSubDeliverables();
    subDetailSubtitle.textContent = `Project: ${d.projectName}`;
  });
  
  document.getElementById('sub-deliv-requested').addEventListener('change', (e) => {
    d.requestedDate = e.target.value;
    renderSubDeliverables();
    subDetailBadge.textContent = `Requested: ${d.requestedDate}`;
  });
  
  document.getElementById('sub-deliv-due').addEventListener('change', (e) => {
    d.dueDate = e.target.value;
  });
  
  // Delete handler
  document.getElementById('sub-delete-deliv').addEventListener('click', () => {
    if (confirm('Are you sure you want to delete this deliverable?')) {
      const index = subcontractorDeliverables.findIndex(deliv => deliv.id === d.id);
      if (index > -1) {
        subcontractorDeliverables.splice(index, 1);
        renderSubDeliverables();
        resetSubDetail();
      }
    }
  });
}

function renderSubProgress(d) {
  subProgressWrapper.innerHTML = `
    <div style="margin-top:6px;">
      <label style="font-size:0.85rem;font-weight:500;margin-right:8px;">Update Status:</label>
      <select id="sub-status-select" class="task-status" style="padding:6px 8px;font-size:0.85rem;">
        <option value="not-started">Not Started</option>
        <option value="in-progress">In Progress</option>
        <option value="complete">Complete</option>
      </select>
    </div>
  `;
  const statusSelect = document.getElementById("sub-status-select");
  statusSelect.value = d.status;

  statusSelect.addEventListener("change", () => {
    d.status = statusSelect.value;
    d.progressPercent = d.status === "complete" ? 100 : d.status === "in-progress" ? 50 : 0;
    renderSubDeliverables();
  });
}

function renderSubComms(d) {
  const id = d.id;
  if (!localChats.subcontractor[id]) {
    localChats.subcontractor[id] = [...(d.chats || [])];
  }
  const messages = localChats.subcontractor[id];
  subChatBox.innerHTML = messages.length
    ? messages
        .map(
          (m) => `
      <div class="chat-message">
        <div><strong>${m.from}</strong>: ${m.text}</div>
        <div class="chat-meta">${m.timestamp}</div>
      </div>
    `
        )
        .join("")
    : `<div class="empty-state">No communication yet for this deliverable.</div>`;
}

subChatSend.addEventListener("click", () => {
  if (!activeDeliverableId || !subChatInput.value.trim()) return;
  const id = activeDeliverableId;
  const now = new Date();
  const timestamp = now.toISOString().slice(0, 16).replace("T", " ");
  localChats.subcontractor[id] = localChats.subcontractor[id] || [];
  localChats.subcontractor[id].push({
    from: "Subcontractor",
    text: subChatInput.value.trim(),
    timestamp,
  });
  subChatInput.value = "";
  const d = subcontractorDeliverables.find((x) => x.id === id);
  if (d) renderSubComms(d);
});

document.querySelectorAll("[data-sub-tab]").forEach((tabEl) => {
  tabEl.addEventListener("click", () => {
    const tabName = tabEl.dataset.subTab;
    document
      .querySelectorAll("[data-sub-tab]")
      .forEach((t) => t.classList.remove("active"));
    tabEl.classList.add("active");
    document
      .querySelectorAll("[id^='sub-panel-']")
      .forEach((panel) => panel.classList.remove("active"));
    document
      .getElementById(`sub-panel-${tabName}`)
      .classList.add("active");
  });
});

// ===========================
// INIT
// ===========================
checkAuthAndInit();
