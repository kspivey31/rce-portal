// ===========================
// GLOBAL DATA (filled from backend)
// ===========================
let employees = [];
let clients = [];
let subcontractors = [];
let projects = [];
let proposals = [];
let subcontractorDeliverables = [];

const localChats = {
  employee: {
    client: {},
    subcontractor: {},
  },
  client: {},
  subcontractor: {},
};

// Track unread messages
const unreadMessages = {
  subcontractor: {},
  client: {}
};

let currentUserRole = null;
let currentUser = null;

// ===========================
// Notification Helpers
// ===========================
function requestNotificationPermission() {
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
  }
}

function showNotification(title, body, icon = null) {
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, {
      body: body,
      icon: icon,
      badge: icon
    });
  }
}

function playNotificationSound() {
  // Simple beep sound using Web Audio API
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();
  
  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);
  
  oscillator.frequency.value = 800;
  oscillator.type = 'sine';
  
  gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
  
  oscillator.start(audioContext.currentTime);
  oscillator.stop(audioContext.currentTime + 0.3);
}

function updateUnreadBadges() {
  // Update subcontractor comms tab badge
  const subTab = document.querySelector('[data-emp-tab="subcomms"]');
  const clientTab = document.querySelector('[data-emp-tab="clientcomms"]');
  
  if (subTab) {
    const totalUnread = Object.values(unreadMessages.subcontractor).reduce((sum, count) => sum + count, 0);
    
    // Check for acknowledged requests if employee
    if (currentUserRole === 'employee' && activeEmpProjectId) {
      fetch(`/api/projects/${activeEmpProjectId}/acknowledged-requests`)
        .then(res => res.json())
        .then(data => {
          const acknowledgedCount = (data.requests || []).length;
          const totalNotifications = totalUnread + acknowledgedCount;
          
          if (totalNotifications > 0) {
            subTab.innerHTML = `Subcontractor Comms <span style="background:#f44336;color:white;border-radius:10px;padding:2px 6px;font-size:0.7rem;margin-left:4px;">${totalNotifications}</span>`;
          } else {
            subTab.textContent = 'Subcontractor Comms';
          }
        })
        .catch(() => {
          if (totalUnread > 0) {
            subTab.innerHTML = `Subcontractor Comms <span style="background:#f44336;color:white;border-radius:10px;padding:2px 6px;font-size:0.7rem;margin-left:4px;">${totalUnread}</span>`;
          } else {
            subTab.textContent = 'Subcontractor Comms';
          }
        });
    } else {
      if (totalUnread > 0) {
        subTab.innerHTML = `Subcontractor Comms <span style="background:#f44336;color:white;border-radius:10px;padding:2px 6px;font-size:0.7rem;margin-left:4px;">${totalUnread}</span>`;
      } else {
        subTab.textContent = 'Subcontractor Comms';
      }
    }
  }
  
  if (clientTab) {
    const totalUnread = Object.values(unreadMessages.client).reduce((sum, count) => sum + count, 0);
    if (totalUnread > 0) {
      clientTab.innerHTML = `Client Comms <span style="background:#f44336;color:white;border-radius:10px;padding:2px 6px;font-size:0.7rem;margin-left:4px;">${totalUnread}</span>`;
    } else {
      clientTab.textContent = 'Client Comms';
    }
  }
  
  // Update red indicators on project list items
  if (currentUserRole === 'employee' && empProjectListEl) {
    const projectItems = empProjectListEl.querySelectorAll('.project-item');
    projectItems.forEach(item => {
      const projectId = item.dataset.projectId;
      const hasUnreadSub = unreadMessages.subcontractor[projectId] > 0;
      const hasUnreadClient = unreadMessages.client[projectId] > 0;
      const hasUnread = hasUnreadSub || hasUnreadClient;
      
      // Update border and background
      if (hasUnread) {
        item.style.borderLeft = "4px solid #f44336";
        item.style.background = "rgba(244, 67, 54, 0.05)";
      } else {
        item.style.borderLeft = "";
        item.style.background = "";
      }
      
      // Update red dot indicator in title
      const titleEl = item.querySelector('.project-title');
      if (titleEl) {
        const titleText = titleEl.textContent.trim();
        // Remove existing dot if present
        const baseTitle = titleText.replace(/\s*$/, '').split('\n')[0];
        
        if (hasUnread && !titleEl.querySelector('.unread-dot')) {
          const dot = document.createElement('span');
          dot.className = 'unread-dot';
          dot.style.cssText = 'display:inline-block;width:8px;height:8px;background:#f44336;border-radius:50%;margin-left:6px;';
          titleEl.appendChild(dot);
        } else if (!hasUnread) {
          const existingDot = titleEl.querySelector('.unread-dot');
          if (existingDot) existingDot.remove();
        }
      }
    });
  }
}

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
const loginUsername = document.getElementById("login-username");
const loginPassword = document.getElementById("login-password");
const loginError = document.getElementById("login-error");
const loggedInAs = document.getElementById("logged-in-as");
const portalSubtitle = document.getElementById("portal-subtitle");
const btnLogout = document.getElementById("btn-logout");

async function checkAuthAndInit() {
  try {
    const res = await fetch("/api/session", { credentials: "include" });
    const data = await res.json();
    if (!data.authenticated) {
      // not logged in
      loginScreen.style.display = "block";
      portalShell.style.display = "none";
      return;
    }
    currentUser = data.user;
    currentUserRole = data.user.role;

  await loadBootstrap();
    
    // Request notification permission
    requestNotificationPermission();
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
  currentUserRole = data.user?.role;

  employees = data.employees || [];
  window.employeesData = employees; // Store for modal access
  clients = data.clients || [];
  subcontractors = data.subcontractors || [];
  projects = data.projects || [];
  proposals = data.proposals || [];
  subcontractorDeliverables = data.subcontractorDeliverables || [];
  // Show main portal, hide login
  loginScreen.style.display = "none";
  portalShell.style.display = "block";

  applyRoleVisibility();

  if (currentUserRole === "employee") {
    renderEmployeeProjects();
    renderEmployeeProposals();
    if (projects.length > 0) {
      selectEmpProject(projects[0].id);
    }
    showView("employee");
    // Show welcome page on login, user can click to navigate
  } else if (currentUserRole === "pm") {
    renderPMProjects();
    if (projects.filter(p => p.pmId === currentUser.user_id).length > 0) {
      selectPMProject(projects.filter(p => p.pmId === currentUser.user_id)[0].id);
    }
    showView("pm");
  } else if (currentUserRole === "client") {
    initClientView();
    renderClientProjectList();
    showView("client");
    // Show welcome page on login, user can click to navigate
  } else if (currentUserRole === "subcontractor") {
    renderSubProjects();
    showView("subcontractor");
  } else if (currentUserRole === "admin") {
    initAdminView();
    showView("admin");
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
        username: loginUsername.value.trim(),
        password: loginPassword.value.trim(),
      }),
    });
    
    const data = await res.json();
    
    if (!data.success) {
      loginError.textContent = data.message || "Login failed";
      return;
    }
    
    loginUsername.value = "";
    loginPassword.value = "";
    
    // Set current user and role from response
    currentUser = data.user;
    currentUserRole = data.user.role;
    window.currentUserRole = currentUserRole;
    console.log('currentUserRole:', currentUserRole);
    console.log('emp-add-project-btn display:', document.getElementById('emp-add-project-btn')?.style.display);
    console.log('pm-add-project-btn display:', document.getElementById('pm-add-project-btn')?.style.display);

    // Show/hide and hook up Add Project buttons for employee and PM
    const empAddProjectBtn = document.getElementById('emp-add-project-btn');
    if (empAddProjectBtn) {
      if (currentUserRole === 'employee') {
        empAddProjectBtn.style.display = 'inline-block';
        empAddProjectBtn.addEventListener('click', showAddProjectModal);
      } else {
        empAddProjectBtn.style.display = 'none';
      }
    }

    const pmAddProjectBtn = document.getElementById('pm-add-project-btn');
    if (pmAddProjectBtn) {
      if (currentUserRole === 'pm') {
        pmAddProjectBtn.style.display = 'inline-block';
        pmAddProjectBtn.addEventListener('click', showAddProjectModal);
      } else {
        pmAddProjectBtn.style.display = 'none';
      }
    }

    await loadBootstrap();
  } catch (err) {
    console.error(err);
    loginError.textContent = "An error occurred. Please try again.";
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
const proposalsViewEl = document.getElementById("proposals-view");

const employeeViewEl = document.getElementById("employee-view");
const pmViewEl = document.getElementById("pm-view");
const clientViewEl = document.getElementById("client-view");
const subcontractorViewEl = document.getElementById("subcontractor-view");
const teamTasksViewEl = document.getElementById("team-tasks-view");
const capacityViewEl = document.getElementById("capacity-view");
const adminViewEl = document.getElementById("admin-view");

const btnDashboard = document.getElementById("btn-dashboard");
const btnProposals = document.getElementById("btn-proposals");
const btnEmployee = document.getElementById("btn-employee");
const btnPM = document.getElementById("btn-pm");
const btnTeamTasks = document.getElementById("btn-team-tasks");
const btnClient = document.getElementById("btn-client");
const btnSubcontractor = document.getElementById("btn-subcontractor");
const btnCapacity = document.getElementById("btn-capacity");

// Make sure only ONE header button is highlighted at a time
function setActiveViewButton(view) {
  // Remove highlight from ALL buttons first
  [btnDashboard, btnProposals, btnEmployee, btnPM, btnTeamTasks, btnClient, btnSubcontractor, btnCapacity].forEach((btn) => {
    if (btn) btn.classList.remove("view-active", "active");
  });

  // Then add it only to the one we care about
  if (view === "dashboard" && btnDashboard) {
    btnDashboard.classList.add("view-active", "active");
  } else if (view === "proposals" && btnProposals) {
    btnProposals.classList.add("view-active", "active");
  } else if (view === "employee" && btnEmployee) {
    btnEmployee.classList.add("view-active", "active");
  } else if (view === "pm" && btnPM) {
    btnPM.classList.add("view-active", "active");
  } else if (view === "team-tasks" && btnTeamTasks) {
    btnTeamTasks.classList.add("view-active", "active");
  } else if (view === "capacity" && btnCapacity) {
    btnCapacity.classList.add("view-active", "active");
  } else if (view === "client" && btnClient) {
    btnClient.classList.add("view-active", "active");
  } else if (view === "subcontractor" && btnSubcontractor) {
    btnSubcontractor.classList.add("view-active", "active");
  }
}

function showView(view) {
  // Switch which big panel is visible
  [dashboardViewEl, proposalsViewEl, employeeViewEl, pmViewEl, teamTasksViewEl, capacityViewEl, clientViewEl, subcontractorViewEl, adminViewEl].forEach((v) => {
    if (v) v.classList.remove("active");
  });

  if (view === "dashboard" && dashboardViewEl) {
    dashboardViewEl.classList.add("active");
    renderDashboard();
  } else if (view === "proposals" && proposalsViewEl) {
    proposalsViewEl.classList.add("active");
    renderProposals();
  } else if (view === "employee" && employeeViewEl) {
    employeeViewEl.classList.add("active");
  } else if (view === "pm" && pmViewEl) {
    pmViewEl.classList.add("active");
    // TODO: renderPMProjects();
  } else if (view === "team-tasks" && teamTasksViewEl) {
    teamTasksViewEl.classList.add("active");
    renderTeamTasks();
  } else if (view === "capacity" && capacityViewEl) {
    capacityViewEl.classList.add("active");
    renderCapacityTracking();
  } else if (view === "client" && clientViewEl) {
    clientViewEl.classList.add("active");
    // If viewing as employee, auto-select first client's projects
    if (currentUserRole === "employee" && !activeClientId && projects.length > 0) {
      activeClientId = projects[0].clientId;
    }
    renderClientProjectList();
  } else if (view === "subcontractor" && subcontractorViewEl) {
    subcontractorViewEl.classList.add("active");
    renderSubProjects();
  } else if (view === "admin" && adminViewEl) {
    adminViewEl.classList.add("active");
  }

  // Keep header buttons in sync
  setActiveViewButton(view);
}

// Refresh all views when task data changes
function refreshAllViews() {
  // Refresh dashboard if it's currently active
  if (dashboardViewEl && dashboardViewEl.classList.contains('active')) {
    renderDashboard();
  }
  
  // Refresh team tasks if it's currently active
  if (teamTasksViewEl && teamTasksViewEl.classList.contains('active')) {
    renderTeamTasks();
  }
  
  // Refresh employee project detail if a project is selected
  if (employeeViewEl && employeeViewEl.classList.contains('active') && activeEmpProjectId) {
    const project = projects.find(p => p.id === activeEmpProjectId);
    if (project) {
      renderEmpTasks(project);
      renderEmpPhaseTracker(project);
    }
  }
}

btnDashboard.addEventListener("click", () => {
  if (currentUserRole !== "employee") return;
  showView("dashboard");
});
btnProposals.addEventListener("click", () => {
  if (currentUserRole !== "employee") return;
  showView("proposals");
});

// Add search input listener for proposals
const proposalsSearchInput = document.getElementById('proposals-search');
if (proposalsSearchInput) {
  proposalsSearchInput.addEventListener('input', () => {
    renderProposals();
  });
}

btnEmployee.addEventListener("click", () => {
  if (currentUserRole !== "employee") return;
  showView("employee");
});
btnTeamTasks.addEventListener("click", () => {
  if (currentUserRole !== "employee") return;
  showView("team-tasks");
});
btnCapacity.addEventListener("click", () => {
  if (currentUserRole !== "employee") return;
  showView("capacity");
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
  if (!empProjectSearchInput) {
    empProjectSearchInput = document.getElementById("emp-project-search");
    if (empProjectSearchInput && !empProjectSearchInput.dataset.bound) {
      empProjectSearchInput.addEventListener("input", () => {
        renderEmployeeProjects();
      });
      empProjectSearchInput.dataset.bound = "true";
    }
  }
}

function applyRoleVisibility() {
  const role = currentUserRole;
  if (!role || !currentUser) return;

  // Header text
  let roleLabel = "";
  if (role === "employee") roleLabel = "Employee";
  else if (role === "pm") roleLabel = "Project Manager";
  else if (role === "client") roleLabel = "Client";
  else if (role === "subcontractor") roleLabel = "Subcontractor";
  else if (role === "admin") roleLabel = "Admin";
  loggedInAs.textContent = `${currentUser.email} • ${roleLabel}`;

  if (role === "employee") {
    btnDashboard.style.display = "inline-flex";
    btnProposals.style.display = "inline-flex";
    btnEmployee.style.display = "inline-flex";
    btnTeamTasks.style.display = "inline-flex";
    btnCapacity.style.display = "inline-flex";
    btnClient.style.display = "none";
    btnSubcontractor.style.display = "none";
    btnPM.style.display = "none";
    portalSubtitle.textContent = "Employee Workbench – Internal View";
  } else if (role === "pm") {
    btnDashboard.style.display = "none";
    btnProposals.style.display = "none";
    btnEmployee.style.display = "none";
    btnTeamTasks.style.display = "none";
    btnCapacity.style.display = "none";
    btnClient.style.display = "none";
    btnSubcontractor.style.display = "none";
    btnPM.style.display = "inline-flex";
    portalSubtitle.textContent = "Project Manager Portal – Manage your projects.";
  } else if (role === "client") {
    btnDashboard.style.display = "none";
    btnProposals.style.display = "none";
    btnEmployee.style.display = "none";
    btnTeamTasks.style.display = "none";
    btnCapacity.style.display = "none";
    btnClient.style.display = "inline-flex";
    btnSubcontractor.style.display = "none";
    btnPM.style.display = "none";
    portalSubtitle.textContent =
      "Client Portal – View your projects, retainers, and progress.";
  } else if (role === "subcontractor") {
    btnDashboard.style.display = "none";
    btnProposals.style.display = "none";
    btnEmployee.style.display = "none";
    btnTeamTasks.style.display = "none";
    btnCapacity.style.display = "none";
    btnClient.style.display = "none";
    btnSubcontractor.style.display = "inline-flex";
    btnPM.style.display = "none";
    portalSubtitle.textContent =
      "Subcontractor Portal – View your deliverables and communicate with RCE.";
  } else if (role === "admin") {
    btnDashboard.style.display = "none";
    btnProposals.style.display = "none";
    btnEmployee.style.display = "none";
    btnTeamTasks.style.display = "none";
    btnCapacity.style.display = "none";
    btnClient.style.display = "none";
    btnSubcontractor.style.display = "none";
    btnPM.style.display = "none";
    portalSubtitle.textContent =
      "Administrator – User Management";
  }
}
// ===========================
// PROJECT MANAGER VIEW LOGIC
// ===========================
let pmProjectListEl = document.getElementById("pm-project-list");
let pmProjectCountEl = document.getElementById("pm-project-count");
let pmProjectStatusFilter = document.getElementById("pm-project-status-filter");
let pmProjectSearchInput = document.getElementById("pm-project-search");

function ensurePMProjectDomRefs() {
  if (!pmProjectListEl) {
    pmProjectListEl = document.getElementById("pm-project-list");
  }
  if (!pmProjectCountEl) {
    pmProjectCountEl = document.getElementById("pm-project-count");
  }
  if (!pmProjectStatusFilter) {
    pmProjectStatusFilter = document.getElementById("pm-project-status-filter");
    if (pmProjectStatusFilter && !pmProjectStatusFilter.dataset.bound) {
      pmProjectStatusFilter.addEventListener("change", () => {
        renderPMProjects();
      });
      pmProjectStatusFilter.dataset.bound = "true";
    }
  }
  if (!pmProjectSearchInput) {
    pmProjectSearchInput = document.getElementById("pm-project-search");
    if (pmProjectSearchInput && !pmProjectSearchInput.dataset.bound) {
      pmProjectSearchInput.addEventListener("input", () => {
        renderPMProjects();
      });
      pmProjectSearchInput.dataset.bound = "true";
    }
  }
}

function renderPMProjects() {
  ensurePMProjectDomRefs();

  pmProjectListEl.innerHTML = "";
  // Only show projects where current user is PM
  const pmId = currentUser.user_id;
  let filteredProjects = projects.filter(p => p.pmId === pmId);

  // Get filter values
  const statusFilter = pmProjectStatusFilter ? pmProjectStatusFilter.value : "";
  const searchQuery = pmProjectSearchInput ? pmProjectSearchInput.value.toLowerCase() : "";

  if (statusFilter) {
    filteredProjects = filteredProjects.filter(p => p.status === statusFilter);
  }
  if (searchQuery) {
    filteredProjects = filteredProjects.filter(p =>
      (p.name && p.name.toLowerCase().includes(searchQuery)) ||
      (p.id && p.id.toLowerCase().includes(searchQuery)) ||
      (p.clientName && p.clientName.toLowerCase().includes(searchQuery))
    );
  }

  pmProjectCountEl.textContent = `${filteredProjects.length} project(s)`;

  filteredProjects.forEach((project) => {
    const item = document.createElement("div");
    item.className = "project-item";
    item.dataset.projectId = project.id;
    item.dataset.projectStatus = project.status || "active";
    item.innerHTML = `
      <div class="project-main">
        <div class="project-title">
          ${project.id} – ${project.name}
        </div>
        <div class="project-subtitle">
          PM: ${project.pmName || ""} ${project.clientName ? "• Client: " + project.clientName : ""}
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
        <span class="label">${project.status || "active"}</span>
      </div>
    `;
    item.addEventListener("click", (e) => {
      if (e.target.closest(".project-status-select")) return;
      selectPMProject(project.id);
    });
    pmProjectListEl.appendChild(item);
  });

  // Hook up status change handlers
  pmProjectListEl.querySelectorAll(".project-status-select").forEach((select) => {
    select.addEventListener("change", (e) => {
      const projectId = select.dataset.projectId;
      const project = projects.find(p => p.id === projectId);
      if (project) {
        project.status = e.target.value;
        renderPMProjects();
      }
    });
  });
}

function selectPMProject(projectId) {
  // Highlight selected project in PM list
  document
    .querySelectorAll("#pm-project-list .project-item")
    .forEach((el) => el.classList.remove("active"));
  const activeEl = document.querySelector(
    `#pm-project-list .project-item[data-project-id="${projectId}"]`
  );
  if (activeEl) activeEl.classList.add("active");
  // You can add more detail rendering for PM here if needed
}

// ===========================
// EMPLOYEE VIEW LOGIC
// ===========================
let empProjectListEl;
let empProjectCountEl;
let empProjectStatusFilter;
let empProjectSearchInput;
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
const empPhaseTrackerBody = document.getElementById("emp-phase-tracker-body");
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
  
  // Get filter values
  const statusFilter = empProjectStatusFilter ? empProjectStatusFilter.value : "";
  const searchQuery = empProjectSearchInput ? empProjectSearchInput.value.toLowerCase() : "";
  
  // Filter projects based on status
  let filteredProjects = statusFilter 
    ? projects.filter(p => p.status === statusFilter)
    : projects;
  
  // Apply search filter
  if (searchQuery) {
    filteredProjects = filteredProjects.filter(p => 
      (p.name && p.name.toLowerCase().includes(searchQuery)) ||
      (p.id && p.id.toLowerCase().includes(searchQuery)) ||
      (p.clientName && p.clientName.toLowerCase().includes(searchQuery)) ||
      (p.pmName && p.pmName.toLowerCase().includes(searchQuery))
    );
  }
  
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
    
    // Check for unread messages
    const hasUnreadSub = unreadMessages.subcontractor[project.id] > 0;
    const hasUnreadClient = unreadMessages.client[project.id] > 0;
    const hasUnread = hasUnreadSub || hasUnreadClient;
    
    const item = document.createElement("div");
    item.className = "project-item";
    item.dataset.projectId = project.id;
    item.dataset.projectStatus = project.status || "active";
    
    // Add red notification indicator styling if there are unread messages
    if (hasUnread) {
      item.style.borderLeft = "4px solid #f44336";
      item.style.background = "rgba(244, 67, 54, 0.05)";
    }
    
    item.innerHTML = `
      <div class="project-main">
        <div class="project-title">
          ${project.id} – ${project.name}
          ${hasUnread ? '<span style="display:inline-block;width:8px;height:8px;background:#f44336;border-radius:50%;margin-left:6px;"></span>' : ''}
        </div>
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
        <span>${percentUsed.toFixed(0)}% Budget Used</span>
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

// Add Project functionality
function showAddProjectModal() {
  const modalOverlay = document.createElement('div');
  modalOverlay.className = 'modal-overlay';
  modalOverlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000;';
  
  const modalBox = document.createElement('div');
  modalBox.style.cssText = 'background:white;padding:24px;border-radius:8px;max-width:500px;width:90%;max-height:90vh;overflow-y:auto;';
  
  modalBox.innerHTML = `
    <h2 style="margin-top:0;">Add New Project</h2>
    <div style="display:flex;flex-direction:column;gap:12px;">
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Project ID</label>
        <input type="text" id="new-project-id" placeholder="e.g., PRJ-2024-001" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Project Name</label>
        <input type="text" id="new-project-name" placeholder="e.g., Website Redesign" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Client</label>
        <select id="new-project-client-dropdown" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;">
          <option value="">Select Client...</option>
        </select>
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Assign Subcontractors</label>
        <select id="new-project-subcontractor-dropdown" multiple size="3" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;"></select>
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Project Manager</label>
        <select id="new-project-pm" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;">
          <option value="">Select Project Manager...</option>
        </select>
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Assign Employees</label>
        <select id="new-project-team" multiple size="5" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;"></select>
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Start Date</label>
        <input type="date" id="new-project-start-date" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Status</label>
        <select id="new-project-status" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;">
          <option value="active">Active</option>
          <option value="on-hold">On Hold</option>
          <option value="completed">Completed</option>
        </select>
      </div>
      <div style="display:flex;gap:8px;margin-top:16px;">
        <button id="modal-add-project" style="flex:1;padding:10px;background:var(--primary);color:white;border:none;border-radius:4px;cursor:pointer;font-weight:500;">Add Project</button>
        <button id="modal-cancel-project" style="flex:1;padding:10px;background:#ccc;color:#333;border:none;border-radius:4px;cursor:pointer;font-weight:500;">Cancel</button>
      </div>
    </div>
  `;
    // Populate employee multi-select
      // Populate client dropdown
      const clientDropdown = modalBox.querySelector('#new-project-client-dropdown');
      fetch('/api/clients')
        .then(res => res.json())
        .then(data => {
          if (data.clients && data.clients.length > 0) {
            data.clients.forEach(client => {
              const option = document.createElement('option');
              option.value = client.id;
              option.textContent = client.name;
              clientDropdown.appendChild(option);
            });
          }
        });

      // Populate subcontractor dropdown
      const subDropdown = modalBox.querySelector('#new-project-subcontractor-dropdown');
      fetch('/api/subcontractors')
        .then(res => res.json())
        .then(data => {
          if (data.subcontractors && data.subcontractors.length > 0) {
            data.subcontractors.forEach(sub => {
              const option = document.createElement('option');
              option.value = sub.id;
              option.textContent = sub.name;
              subDropdown.appendChild(option);
            });
          }
        });
    const teamSelect = modalBox.querySelector('#new-project-team');
    if (teamSelect && Array.isArray(employees)) {
      employees.forEach(emp => {
        const option = document.createElement('option');
        option.value = emp.id;
        option.textContent = emp.name || emp.username || emp.email;
        teamSelect.appendChild(option);
      });
    }
  
  modalOverlay.appendChild(modalBox);
  document.body.appendChild(modalOverlay);
  
  const projectIdInput = modalBox.querySelector('#new-project-id');
  const projectNameInput = modalBox.querySelector('#new-project-name');
  const clientInput = modalBox.querySelector('#new-project-client');
  const clientIdInput = modalBox.querySelector('#new-project-client-id');
  const pmSelect = modalBox.querySelector('#new-project-pm');
  const startDateInput = modalBox.querySelector('#new-project-start-date');
  const statusSelect = modalBox.querySelector('#new-project-status');
  const addBtn = modalBox.querySelector('#modal-add-project');
  const cancelBtn = modalBox.querySelector('#modal-cancel-project');
  
  // Populate project manager dropdown from database
  fetch('/api/project-managers')
    .then(res => res.json())
    .then(data => {
      if (data.projectManagers && data.projectManagers.length > 0) {
        data.projectManagers.forEach(pm => {
          const option = document.createElement('option');
          option.value = pm.id;
          option.textContent = pm.full_name;
          pmSelect.appendChild(option);
        });
      }
    });
  
  // Set default start date to today
  startDateInput.value = new Date().toISOString().split('T')[0];
  
  const cleanup = () => {
    modalOverlay.remove();
  };
  
  addBtn.addEventListener('click', async () => {
    const projectId = projectIdInput.value.trim();
    const projectName = projectNameInput.value.trim();
    const clientId = clientDropdown.value;
    const subcontractorIds = Array.from(subDropdown.selectedOptions).map(opt => opt.value);
    const pmId = pmSelect.value;
    const pmName = pmSelect.options[pmSelect.selectedIndex]?.text || 'Unassigned';
    const startDate = startDateInput.value;
    const status = statusSelect.value;
    
    if (!projectId) {
      alert('Please enter a Project ID');
      return;
    }
    if (!projectName) {
      alert('Please enter a Project Name');
      return;
    }
    if (!pmId) {
      alert('Please select a Project Manager');
      return;
    }
    
    // Check if project ID already exists
    if (projects.find(p => p.id === projectId)) {
      alert('A project with this ID already exists');
      return;
    }
    
    try {
      // Collect selected employee IDs
      const selectedTeam = Array.from(teamSelect.selectedOptions).map(opt => parseInt(opt.value, 10));
      // Save to database with correct keys for backend
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: projectName,
          client_id: clientId || null,
          pm_user_id: pmId,
          start_date: startDate,
          status: status,
          team: selectedTeam,
          subcontractors: subcontractorIds
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        // Create new project in local array
        const newProject = {
          id: projectId,
          name: projectName,
          clientName: clientName || 'N/A',
          clientId: clientId || projectId.toLowerCase(),
          pmName: pmName,
          pmId: pmId,
          startDate: startDate,
          status: status,
          billing: {
            phases: []
          },
          tasks: [],
          documents: {
            sections: []
          },
          team: selectedTeam
        };
        
        projects.push(newProject);
        renderEmployeeProjects();
        cleanup();
        
        // Auto-select the new project
        selectEmpProject(projectId);
        alert('Project created successfully!');
      } else {
        alert('Error creating project: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      console.error('Error creating project:', err);
      alert('Failed to create project. Please try again.');
    }
  });
  
  cancelBtn.addEventListener('click', cleanup);
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) cleanup();
  });
}

async function deleteProject(projectId) {
  const project = projects.find(p => p.id === projectId);
  if (!project) return;
  
  const confirmMsg = `Are you sure you want to delete project "${project.name}" (${projectId})?\n\nThis will permanently delete:\n- All project data\n- All erosion reports\n- All messages\n- All deliverables\n- All subcontractor requests\n\nThis action cannot be undone.`;
  
  if (!confirm(confirmMsg)) {
    return;
  }
  
  try {
    const response = await fetch(`/api/projects/${projectId}`, {
      method: 'DELETE'
    });
    
    const data = await response.json();
    
    if (data.success) {
      // Remove from local projects array
      const index = projects.findIndex(p => p.id === projectId);
      if (index > -1) {
        projects.splice(index, 1);
      }
      
      // Clear active project
      activeEmpProjectId = null;
      
      // Hide delete button
      const deleteBtn = document.getElementById('emp-delete-project-btn');
      if (deleteBtn) deleteBtn.style.display = 'none';
      
      // Refresh project list
      renderEmployeeProjects();
      
      // Reset detail view
      empDetailTitle.textContent = 'Select a project';
      empDetailSubtitle.textContent = 'Project info, billing, tasking, and communications will appear here.';
      empDetailBadge.style.display = 'none';
      empInfoGrid.innerHTML = '';
      
      alert('Project deleted successfully!');
    } else {
      alert('Error deleting project: ' + (data.error || 'Unknown error'));
    }
  } catch (err) {
    console.error('Error deleting project:', err);
    alert('Failed to delete project. Please try again.');
  }
}

// Hook up Add Project button
document.addEventListener('DOMContentLoaded', () => {
  const addProjectBtn = document.getElementById('emp-add-project-btn');
  if (addProjectBtn) {
    addProjectBtn.addEventListener('click', showAddProjectModal);
  }
});

function renderProposals() {
  const proposalsListEl = document.getElementById('proposals-list');
  const proposalsCountEl = document.getElementById('proposals-count');
  const proposalsStatusFilter = document.getElementById('proposals-status-filter');
  const proposalsSearchInput = document.getElementById('proposals-search');
  const proposalsAddBtn = document.getElementById('proposals-add-btn');
  
  if (!proposalsListEl) return;
  
  proposalsListEl.innerHTML = "";
  
  // Get filter values
  const statusFilter = proposalsStatusFilter ? proposalsStatusFilter.value : "";
  const searchQuery = proposalsSearchInput ? proposalsSearchInput.value.toLowerCase() : "";
  
  // Filter proposals based on status and search
  let filteredProposals = statusFilter 
    ? proposals.filter(p => p.status === statusFilter)
    : proposals;
  
  // Apply search filter
  if (searchQuery) {
    filteredProposals = filteredProposals.filter(p => 
      (p.name && p.name.toLowerCase().includes(searchQuery)) ||
      (p.id && p.id.toLowerCase().includes(searchQuery)) ||
      (p.clientName && p.clientName.toLowerCase().includes(searchQuery)) ||
      (p.pm && p.pm.toLowerCase().includes(searchQuery))
    );
  }
  
  if (proposalsCountEl) {
    proposalsCountEl.textContent = `${filteredProposals.length} proposal(s)`;
  }
  
  filteredProposals.forEach((proposal) => {
    const item = document.createElement("div");
    item.className = "project-item";
    item.dataset.proposalId = proposal.id;
    item.dataset.proposalStatus = proposal.status || "draft";
    
    // Determine status badge color
    let statusClass = "";
    if (proposal.status === "won") statusClass = "ok";
    else if (proposal.status === "submitted") statusClass = "warn";
    else if (proposal.status === "lost") statusClass = "danger";
    else if (proposal.status === "draft") statusClass = "draft";
    
    item.innerHTML = `
      <div class="project-main">
        <div class="project-title">${proposal.id} – ${proposal.name}</div>
        <div class="project-subtitle">
          Client: ${proposal.clientName || ""} • PM: ${proposal.pm || "Unassigned"}
        </div>
        <div style="margin-top:8px;">
          <label style="font-size:0.8rem;">Status:</label>
          <select class="proposal-status-select" data-proposal-id="${proposal.id}" style="padding:4px 6px;font-size:0.8rem;">
            <option value="draft" ${proposal.status === 'draft' ? 'selected' : ''}>Draft</option>
            <option value="submitted" ${proposal.status === 'submitted' ? 'selected' : ''}>Submitted</option>
            <option value="won" ${proposal.status === 'won' ? 'selected' : ''}>Won</option>
            <option value="lost" ${proposal.status === 'lost' ? 'selected' : ''}>Lost</option>
          </select>
        </div>
      </div>
      <div class="project-metric">
        <span style="font-size:0.8rem;">Value: ${formatCurrency(proposal.proposedValue || 0)}</span>
        <span style="font-size:0.8rem;">Created On: ${proposal.createdDate || 'No date'}</span>
        ${statusClass ? `<span class="status-pill ${statusClass}">${proposal.status.charAt(0).toUpperCase() + proposal.status.slice(1)}</span>` : ''}
      </div>
    `;
    
    // Click to edit
    item.addEventListener('click', (e) => {
      if (!e.target.closest('.proposal-status-select') && !e.target.closest('.proposal-title-input')) {
        showEditProposalModal(proposal);
      }
    });
    
    proposalsListEl.appendChild(item);
    
    // Add event listener for title input
    const titleInput = item.querySelector('.proposal-title-input');
    if (titleInput) {
      titleInput.addEventListener('blur', (e) => {
        const newName = e.target.value.trim();
        if (newName && newName !== proposal.name) {
          proposal.name = newName;
          // Could add fetch here to save to backend
        }
      });
      titleInput.addEventListener('click', (e) => e.stopPropagation());
    }
  });
  
  // Hook up status change handlers
  proposalsListEl.querySelectorAll(".proposal-status-select").forEach((select) => {
    select.addEventListener("change", (e) => {
      const proposalId = select.dataset.proposalId;
      const proposal = proposals.find(p => p.id === proposalId);
      if (proposal) {
        proposal.status = e.target.value;
        renderProposals();
      }
    });
  });
  
  // Setup filter handler
  if (proposalsStatusFilter) {
    proposalsStatusFilter.removeEventListener('change', renderProposals);
    proposalsStatusFilter.addEventListener('change', renderProposals);
  }
  
  // Setup add proposal button
  if (proposalsAddBtn) {
    proposalsAddBtn.onclick = () => showCreateProposalModal();
  }
}

function renderEmployeeProposals() {
  const empProposalListEl = document.getElementById('emp-proposal-list');
  const empProposalCountEl = document.getElementById('emp-proposal-count');
  const empProposalStatusFilter = document.getElementById('emp-proposal-status-filter');
  const empAddProposalBtn = document.getElementById('emp-add-proposal-btn');
  
  if (!empProposalListEl) return;
  
  empProposalListEl.innerHTML = "";
  
  // Get filter value
  const statusFilter = empProposalStatusFilter ? empProposalStatusFilter.value : "";
  
  // Filter proposals based on status
  const filteredProposals = statusFilter 
    ? proposals.filter(p => p.status === statusFilter)
    : proposals;
  
  if (empProposalCountEl) {
    empProposalCountEl.textContent = `${filteredProposals.length} proposal(s)`;
  }
  
  filteredProposals.forEach((proposal) => {
    const item = document.createElement("div");
    item.className = "project-item";
    item.dataset.proposalId = proposal.id;
    item.dataset.proposalStatus = proposal.status || "draft";
    
    // Determine status badge color
    let statusClass = "";
    if (proposal.status === "won") statusClass = "ok";
    else if (proposal.status === "submitted") statusClass = "warn";
    else if (proposal.status === "lost") statusClass = "danger";
    else if (proposal.status === "draft") statusClass = "draft";
    
    item.innerHTML = `
      <div class="project-main">
        <div class="project-title">${proposal.id} – ${proposal.name}</div>
        <div class="project-subtitle">
          Client: ${proposal.clientName || ""} • PM: ${proposal.pm || "Unassigned"}
        </div>
        <div style="margin-top:8px;display:flex;gap:8px;align-items:center;">
          <label style="font-size:0.8rem;">Status:</label>
          <select class="proposal-status-select" data-proposal-id="${proposal.id}" style="padding:4px 6px;font-size:0.8rem;">
            <option value="draft" ${proposal.status === 'draft' ? 'selected' : ''}>Draft</option>
            <option value="submitted" ${proposal.status === 'submitted' ? 'selected' : ''}>Submitted</option>
            <option value="won" ${proposal.status === 'won' ? 'selected' : ''}>Won</option>
            <option value="lost" ${proposal.status === 'lost' ? 'selected' : ''}>Lost</option>
          </select>
          <button class="proposal-docs-btn" data-proposal-id="${proposal.id}" style="padding:4px 8px;font-size:0.75rem;margin-left:auto;">📎 Documents${proposal.documents && proposal.documents.length > 0 ? ' (' + proposal.documents.length + ')' : ''}</button>
        </div>
      </div>
      <div class="project-metric">
        <span style="font-size:0.8rem;">Value: ${formatCurrency(proposal.proposedValue || 0)}</span>
        <span style="font-size:0.8rem;">Created On: ${proposal.createdDate || 'No date'}</span>
        ${statusClass ? `<span class="status-pill ${statusClass}">${proposal.status.charAt(0).toUpperCase() + proposal.status.slice(1)}</span>` : ''}
      </div>
    `;
    
    // Click to edit
    item.addEventListener('click', (e) => {
      if (!e.target.closest('.proposal-status-select') && !e.target.closest('.proposal-title-input') && !e.target.closest('.proposal-docs-btn')) {
        showEditProposalModal(proposal);
      }
    });
    
    empProposalListEl.appendChild(item);
    
    // Add event listener for title input
    const titleInput = item.querySelector('.proposal-title-input');
    if (titleInput) {
      titleInput.addEventListener('blur', (e) => {
        const newName = e.target.value.trim();
        if (newName && newName !== proposal.name) {
          proposal.name = newName;
          // Could add fetch here to save to backend
        }
      });
      titleInput.addEventListener('click', (e) => e.stopPropagation());
    }
  });
  
  // Hook up status change handlers
  empProposalListEl.querySelectorAll(".proposal-status-select").forEach((select) => {
    select.addEventListener("change", (e) => {
      const proposalId = select.dataset.proposalId;
      const proposal = proposals.find(p => p.id === proposalId);
      if (proposal) {
        proposal.status = e.target.value;
        renderEmployeeProposals();
      }
    });
  });
  
  // Hook up documents button handlers
  empProposalListEl.querySelectorAll(".proposal-docs-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const proposalId = btn.dataset.proposalId;
      const proposal = proposals.find(p => p.id === proposalId);
      if (proposal) {
        showProposalDocsModal(proposal);
      }
    });
  });
  
  // Setup filter handler
  if (empProposalStatusFilter) {
    empProposalStatusFilter.removeEventListener('change', renderEmployeeProposals);
    empProposalStatusFilter.addEventListener('change', renderEmployeeProposals);
  }
  
  // Setup add proposal button
  if (empAddProposalBtn) {
    empAddProposalBtn.onclick = () => showCreateProposalModal();
  }
}

function showCreateProposalModal() {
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
    max-width: 500px;
    width: 90%;
    box-shadow: 0 10px 40px rgba(0,0,0,0.2);
  `;
  
  modalBox.innerHTML = `
    <h3 style="margin-top:0;">Create New Proposal</h3>
    <div style="margin-bottom:12px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Proposal Title:</label>
      <input type="text" id="new-proposal-title" placeholder="Enter proposal title" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
    </div>
    <div style="margin-bottom:12px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Client Name:</label>
      <input type="text" id="new-proposal-client" placeholder="Enter client name" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
    </div>
    <div style="margin-bottom:12px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Project Manager:</label>
      <select id="new-proposal-pm" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
        <option value="">Unassigned</option>
        <option value="Brian Hunt">Brian Hunt</option>
        <option value="Kelsey Spivey">Kelsey Spivey</option>
        <option value="JV">JV</option>
      </select>
    </div>
    <div style="margin-bottom:12px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Proposed Value:</label>
      <input type="number" id="new-proposal-value" placeholder="0" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
    </div>
    <div style="margin-bottom:12px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Creation Date:</label>
      <input type="date" id="new-proposal-date" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
    </div>
    <div style="margin-bottom:16px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Status:</label>
      <select id="new-proposal-status" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
        <option value="draft">Draft</option>
        <option value="submitted">Submitted</option>
        <option value="won">Won</option>
        <option value="lost">Lost</option>
      </select>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;">
      <button id="modal-cancel" style="padding:8px 16px;background:#ccc;border:none;border-radius:4px;cursor:pointer;">Cancel</button>
      <button id="modal-save" style="padding:8px 16px;background:var(--primary);color:white;border:none;border-radius:4px;cursor:pointer;">Create Proposal</button>
    </div>
  `;
  
  modalOverlay.appendChild(modalBox);
  document.body.appendChild(modalOverlay);
  
  const titleInput = modalBox.querySelector('#new-proposal-title');
  const clientInput = modalBox.querySelector('#new-proposal-client');
  const pmInput = modalBox.querySelector('#new-proposal-pm');
  const valueInput = modalBox.querySelector('#new-proposal-value');
  const dateInput = modalBox.querySelector('#new-proposal-date');
  const statusSelect = modalBox.querySelector('#new-proposal-status');
  const saveBtn = modalBox.querySelector('#modal-save');
  const cancelBtn = modalBox.querySelector('#modal-cancel');
  
  dateInput.value = new Date().toISOString().slice(0, 10);
  titleInput.focus();
  
  const cleanup = () => {
    modalOverlay.remove();
  };
  
  saveBtn.addEventListener('click', () => {
    const title = titleInput.value.trim();
    const clientName = clientInput.value.trim();
    const pm = pmInput.value.trim();
    const value = parseFloat(valueInput.value) || 0;
    const createdDate = dateInput.value;
    const status = statusSelect.value;
    
    if (!title) {
      alert('Please enter a proposal title');
      return;
    }
    
    const newId = 'PROP-' + new Date().getFullYear() + '-' + String(proposals.length + 1).padStart(3, '0');
    const newProposal = {
      id: newId,
      name: title,
      clientName: clientName,
      pm: pm,
      status: status,
      proposedValue: value,
      createdDate: createdDate,
      submittedDate: status === 'submitted' ? createdDate : null,
      description: ''
    };
    
    proposals.push(newProposal);
    cleanup();
    renderProposals();
  });
  
  cancelBtn.addEventListener('click', cleanup);
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) cleanup();
  });
}

function showEditProposalModal(proposal) {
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
    max-width: 500px;
    width: 90%;
    box-shadow: 0 10px 40px rgba(0,0,0,0.2);
  `;
  
  modalBox.innerHTML = `
    <h3 style="margin-top:0;">Edit Proposal</h3>
    <div style="margin-bottom:12px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Proposal Title:</label>
      <input type="text" id="edit-proposal-title" value="${proposal.name}" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
    </div>
    <div style="margin-bottom:12px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Client Name:</label>
      <input type="text" id="edit-proposal-client" value="${proposal.clientName || ''}" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
    </div>
    <div style="margin-bottom:12px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Project Manager:</label>
      <select id="edit-proposal-pm" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
        <option value="" ${!proposal.pm ? 'selected' : ''}>Unassigned</option>
        <option value="Brian Hunt" ${proposal.pm === 'Brian Hunt' ? 'selected' : ''}>Brian Hunt</option>
        <option value="Kelsey Spivey" ${proposal.pm === 'Kelsey Spivey' ? 'selected' : ''}>Kelsey Spivey</option>
        <option value="JV" ${proposal.pm === 'JV' ? 'selected' : ''}>JV</option>
      </select>
    </div>
    <div style="margin-bottom:12px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Proposed Value:</label>
      <input type="number" id="edit-proposal-value" value="${proposal.proposedValue || 0}" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
    </div>
    <div style="margin-bottom:12px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Creation Date:</label>
      <input type="date" id="edit-proposal-date" value="${proposal.createdDate || ''}" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
    </div>
    <div style="margin-bottom:16px;">
      <label style="display:block;margin-bottom:4px;font-weight:500;">Status:</label>
      <select id="edit-proposal-status" style="width:100%;padding:8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
        <option value="draft" ${proposal.status === 'draft' ? 'selected' : ''}>Draft</option>
        <option value="submitted" ${proposal.status === 'submitted' ? 'selected' : ''}>Submitted</option>
        <option value="won" ${proposal.status === 'won' ? 'selected' : ''}>Won</option>
        <option value="lost" ${proposal.status === 'lost' ? 'selected' : ''}>Lost</option>
      </select>
    </div>
    <div style="display:flex;gap:8px;justify-content:space-between;">
      <button id="modal-delete" style="padding:8px 16px;background:#dc3545;color:white;border:none;border-radius:4px;cursor:pointer;">Delete</button>
      <div style="display:flex;gap:8px;">
        <button id="modal-cancel" style="padding:8px 16px;background:#ccc;border:none;border-radius:4px;cursor:pointer;">Cancel</button>
        <button id="modal-save" style="padding:8px 16px;background:var(--primary);color:white;border:none;border-radius:4px;cursor:pointer;">Save Changes</button>
      </div>
    </div>
  `;
  
  modalOverlay.appendChild(modalBox);
  document.body.appendChild(modalOverlay);
  
  const titleInput = modalBox.querySelector('#edit-proposal-title');
  const clientInput = modalBox.querySelector('#edit-proposal-client');
  const pmInput = modalBox.querySelector('#edit-proposal-pm');
  const valueInput = modalBox.querySelector('#edit-proposal-value');
  const dateInput = modalBox.querySelector('#edit-proposal-date');
  const statusSelect = modalBox.querySelector('#edit-proposal-status');
  const saveBtn = modalBox.querySelector('#modal-save');
  const cancelBtn = modalBox.querySelector('#modal-cancel');
  const deleteBtn = modalBox.querySelector('#modal-delete');
  
  const cleanup = () => {
    modalOverlay.remove();
  };
  
  saveBtn.addEventListener('click', () => {
    const title = titleInput.value.trim();
    const clientName = clientInput.value.trim();
    const pm = pmInput.value.trim();
    const value = parseFloat(valueInput.value) || 0;
    const createdDate = dateInput.value;
    const status = statusSelect.value;
    
    if (!title) {
      alert('Please enter a proposal title');
      return;
    }
    
    proposal.name = title;
    proposal.clientName = clientName;
    proposal.pm = pm;
    proposal.proposedValue = value;
    proposal.createdDate = createdDate;
    proposal.status = status;
    
    cleanup();
    renderProposals();
  });
  
  deleteBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to delete this proposal?')) {
      const index = proposals.findIndex(p => p.id === proposal.id);
      if (index > -1) {
        proposals.splice(index, 1);
      }
      cleanup();
      renderProposals();
    }
  });
  
  cancelBtn.addEventListener('click', cleanup);
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) cleanup();
  });
}

function showProposalDocsModal(proposal) {
  const modal = document.getElementById('proposal-docs-modal');
  const modalTitle = document.getElementById('proposal-docs-modal-title');
  const modalSubtitle = document.getElementById('proposal-docs-modal-subtitle');
  const docsList = document.getElementById('proposal-docs-list');
  const uploadBtn = document.getElementById('proposal-doc-upload-btn');
  const uploadInput = document.getElementById('proposal-doc-upload');
  const closeBtn = document.getElementById('proposal-docs-close');
  
  if (!modal) return;
  
  // Initialize documents array if it doesn't exist
  if (!proposal.documents) {
    proposal.documents = [];
  }
  
  modalTitle.textContent = `Documents: ${proposal.name}`;
  modalSubtitle.textContent = `${proposal.id} - Manage proposal documents`;
  
  function renderDocsList() {
    docsList.innerHTML = '';
    if (proposal.documents.length === 0) {
      docsList.innerHTML = '<p style="color:var(--text-muted);font-size:0.85rem;">No documents uploaded yet.</p>';
      return;
    }
    
    proposal.documents.forEach((doc, index) => {
      const docItem = document.createElement('div');
      docItem.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#f9fafb;border-radius:4px;border:1px solid var(--border);';
      docItem.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;flex:1;">
          <span style="font-size:1.2rem;">📄</span>
          <div>
            <div style="font-size:0.9rem;font-weight:500;">${doc.name}</div>
            <div style="font-size:0.75rem;color:var(--text-muted);">${doc.uploadDate} • ${doc.size}</div>
          </div>
        </div>
        <button class="doc-delete-btn" data-doc-index="${index}" style="padding:4px 8px;font-size:0.75rem;background:var(--danger);color:white;border:none;border-radius:4px;cursor:pointer;">Delete</button>
      `;
      docsList.appendChild(docItem);
    });
    
    // Add delete handlers
    docsList.querySelectorAll('.doc-delete-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const index = parseInt(btn.dataset.docIndex);
        if (confirm('Delete this document?')) {
          proposal.documents.splice(index, 1);
          renderDocsList();
          renderEmployeeProposals(); // Update the document count in the list
        }
      });
    });
  }
  
  renderDocsList();
  
  // Upload button handler
  const uploadHandler = () => {
    uploadInput.click();
  };
  
  const fileChangeHandler = (e) => {
    const files = Array.from(e.target.files);
    files.forEach(file => {
      const now = new Date();
      const uploadDate = now.toISOString().slice(0, 10);
      const sizeKB = (file.size / 1024).toFixed(1);
      
      proposal.documents.push({
        name: file.name,
        uploadDate: uploadDate,
        size: `${sizeKB} KB`,
        file: file // In production, this would be uploaded to server
      });
    });
    
    renderDocsList();
    renderEmployeeProposals(); // Update the document count in the list
    uploadInput.value = ''; // Reset input
  };
  
  const closeHandler = () => {
    modal.classList.add('hidden');
    uploadBtn.removeEventListener('click', uploadHandler);
    uploadInput.removeEventListener('change', fileChangeHandler);
    closeBtn.removeEventListener('click', closeHandler);
  };
  
  uploadBtn.addEventListener('click', uploadHandler);
  uploadInput.addEventListener('change', fileChangeHandler);
  closeBtn.addEventListener('click', closeHandler);
  
  modal.classList.remove('hidden');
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
  
  // Show delete button
  const deleteBtn = document.getElementById('emp-delete-project-btn');
  if (deleteBtn) {
    deleteBtn.style.display = 'block';
    deleteBtn.onclick = () => deleteProject(projectId);
  }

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
      <select class="emp-editable-field" data-field="pmId" style="padding:6px 8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
        <option value="">-- Select Project Manager --</option>
        ${employees.map(e => `<option value="${e.id}" ${project.pmId === e.id ? 'selected' : ''}>${e.name}</option>`).join('')}
      </select>
    </div>
    <div class="info-field">
      <label>Client Name</label>
      <input type="text" class="emp-editable-field" data-field="clientName" value="${project.clientName || ""}" />
    </div>
    <div class="info-field">
      <label>Client ID (Assign Project)</label>
      <select class="emp-editable-field" data-field="clientId" style="padding:6px 8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
        <option value="">-- Select Client --</option>
        ${clients.map(c => `<option value="${c.id}" ${project.clientId === c.id ? 'selected' : ''}>${c.name} (${c.id})</option>`).join('')}
      </select>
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
      <label>Project Status</label>
      <select class="emp-editable-field" data-field="status" style="padding:6px 8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;">
        <option value="active" ${project.status === 'active' ? 'selected' : ''}>Active</option>
        <option value="on-hold" ${project.status === 'on-hold' ? 'selected' : ''}>On Hold</option>
        <option value="completed" ${project.status === 'completed' ? 'selected' : ''}>Completed</option>
      </select>
    </div>
    <div class="info-field">
      <label>Team Members</label>
      <input type="text" class="emp-editable-field" data-field="teamDisplay" value="${(project.team || [])
        .map((id) => getEmployeeNameById(id))
        .join(", ")}" title="Comma-separated employee names" />
    </div>
  `;

  // Add Save button
  const saveButtonContainer = document.createElement('div');
  saveButtonContainer.style.cssText = 'margin-top:16px;padding-top:16px;border-top:1px solid var(--border);';
  saveButtonContainer.innerHTML = `
    <button id="emp-save-project-info-btn" style="padding:10px 24px;background:var(--primary);color:white;border:none;border-radius:6px;font-weight:600;cursor:pointer;font-size:0.95rem;">
      💾 Save All Changes
    </button>
    <span id="emp-save-status" style="margin-left:12px;font-size:0.9rem;color:var(--text-muted);"></span>
  `;
  empInfoGrid.appendChild(saveButtonContainer);

  // Hook up save button
  const saveBtn = document.getElementById('emp-save-project-info-btn');
  const saveStatus = document.getElementById('emp-save-status');
  
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    saveBtn.textContent = '⏳ Saving...';
    saveStatus.textContent = '';
    
    const updates = [];
    
    empInfoGrid.querySelectorAll('.emp-editable-field').forEach((inputEl) => {
      const field = inputEl.dataset.field;
      let newValue = inputEl.value.trim();
      let saveField = field;
      let oldValue = project[field];

      // Special handling for pmId dropdown
      if (field === 'pmId') {
        if (newValue !== oldValue && newValue) {
          // Also update pmName to match
          const matchingEmployee = employees.find(e => e.id === newValue);
          if (matchingEmployee) {
            updates.push({ field: 'pmId', value: newValue });
            updates.push({ field: 'pmName', value: matchingEmployee.name });
            project.pmId = newValue;
            project.pmName = matchingEmployee.name;
          }
        }
        return;
      }

      // Special handling for clientId dropdown
      if (field === 'clientId') {
        if (newValue !== oldValue && newValue) {
          // Also update clientName to match
          const matchingClient = clients.find(c => c.id === newValue);
          if (matchingClient) {
            updates.push({ field: 'clientId', value: newValue });
            project.clientId = newValue;
            project.clientName = matchingClient.name;
          }
        }
        return;
      }

      // Special handling for clientName: also update clientId
      if (field === 'clientName') {
        const matchingClient = clients.find(c => c.name.toLowerCase() === newValue.toLowerCase());
        if (matchingClient && matchingClient.id !== project.clientId) {
          updates.push({ field: 'clientId', value: matchingClient.id });
          project.clientName = matchingClient.name;
          project.clientId = matchingClient.id;
        }
        return;
      }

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
        if (JSON.stringify(newIds) !== JSON.stringify(oldValue)) {
          updates.push({ field: 'team', value: newIds });
          project.team = newIds;
        }
        return;
      }

      // For all other fields
      if (newValue !== oldValue && newValue !== '') {
        updates.push({ field: saveField, value: newValue });
        project[saveField] = newValue;
      }
    });

    // Save all updates to backend
    if (updates.length === 0) {
      saveBtn.disabled = false;
      saveBtn.textContent = '💾 Save All Changes';
      saveStatus.textContent = 'No changes to save';
      saveStatus.style.color = 'var(--text-muted)';
      return;
    }

    try {
      let savedCount = 0;
      for (const update of updates) {
        const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/update-field`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ field: update.field, value: update.value }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Save failed');
        }
        savedCount++;
      }
      
      saveBtn.disabled = false;
      saveBtn.textContent = '✓ Saved!';
      saveStatus.textContent = `${savedCount} field${savedCount > 1 ? 's' : ''} saved successfully`;
      saveStatus.style.color = '#4CAF50';
      
      setTimeout(() => {
        saveBtn.textContent = '💾 Save All Changes';
        saveStatus.textContent = '';
      }, 3000);
      
      // Refresh the project view to show updated values
      selectEmpProject(project.id);
    } catch (err) {
      console.error('Failed to save changes', err);
      saveBtn.disabled = false;
      saveBtn.textContent = '💾 Save All Changes';
      saveStatus.textContent = '❌ Save failed';
      saveStatus.style.color = '#f44336';
      alert('Failed to save some changes. Please try again.');
    }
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

  // Always show the controls for adding tasks
  const empTasksControls = document.getElementById("emp-tasks-controls");
  if (empTasksControls) {
    empTasksControls.innerHTML = `
      <button id="emp-btn-add-task" style="padding:8px 12px;font-size:0.85rem;">+ New Task</button>
      <button id="emp-btn-add-phase" style="padding:8px 12px;font-size:0.85rem;">+ New Phase</button>
    `;

    // Hook up "Add Task" button - opens modal for creating task
    const addTaskBtn = empTasksControls.querySelector("#emp-btn-add-task");
    if (addTaskBtn) {
      addTaskBtn.addEventListener("click", () => {
        openTaskCreateModal(project);
      });
    }

    // Hook up "Add Phase" button
    const addPhaseBtn = empTasksControls.querySelector("#emp-btn-add-phase");
    if (addPhaseBtn) {
      addPhaseBtn.addEventListener("click", async () => {
        const phaseName = prompt("Enter new phase name:");
        if (!phaseName) return;
        const trimmed = phaseName.trim();
        if (!trimmed) return;
        
        try {
          const response = await fetch(`/api/projects/${encodeURIComponent(project.id)}/phases`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: trimmed })
          });
          
          const data = await response.json();
          
          if (data.success) {
            // Add phase to project's phases array if it doesn't exist
            if (!project.phases) {
              project.phases = [];
            }
            if (!project.phases.find(p => p.name === trimmed)) {
              project.phases.push(data.phase);
            }
            alert(`Phase "${trimmed}" created! You can now add tasks to this phase.`);
            // Always re-render to show the new empty phase column
            renderEmpTasks(project);
          } else {
            alert('Error creating phase: ' + (data.error || 'Unknown error'));
          }
        } catch (err) {
          console.error('Error creating phase:', err);
          alert('Failed to create phase. Please try again.');
        }
      });
    }
  }

  // Check if we have saved phases even without tasks
  const hasSavedPhases = project.phases && project.phases.length > 0;
  
  if (!tasks.length && !hasSavedPhases) {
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
  
  // Add saved phases that might not have tasks yet
  if (hasSavedPhases) {
    project.phases.forEach(phase => {
      if (!phases[phase.name]) {
        phases[phase.name] = [];
      }
    });
  }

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
          <button class="kanban-delete-phase" data-phase="${phaseName}" title="Delete phase" style="font-size:0.78rem;padding:4px 6px;color:#d9534f;">🗑</button>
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

      const assigneeName = task.assigneeId
        ? (employees.find(e => e.id === task.assigneeId)?.name || "Unassigned")
        : "Unassigned";

      const statusText = task.status === "not-started" ? "Not Yet Started" :
                        task.status === "started" ? "Started" :
                        task.status === "complete" ? "Complete" : "Not Yet Started";

      const card = document.createElement("div");
      card.className = "kanban-card";
      card.draggable = false;
      card.dataset.taskId = String(task.id);

      card.innerHTML = `
        <div class="kanban-card-header">
          <div class="kanban-card-title" style="font-weight:600;">${project.id} - ${project.name}: ${task.title}</div>
          <div class="kanban-badge">${task.due || "No due date"}</div>
        </div>
        <div class="kanban-meta">
          Assignee: ${assigneeName}<br/>
          Status: ${statusText}<br/>
          Phase: ${task.phase || "Unassigned"}
        </div>
        <div class="kanban-comment-latest">
          ${
            lastComment
              ? `"${lastComment.text}" — ${lastComment.author} (${lastComment.timestamp})`
              : "<span style='color:var(--text-muted);'>No comments yet.</span>"
          }
        </div>
        <div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;">
          <button class="kanban-edit-task" data-task-id="${task.id}" style="font-size:0.75rem;padding:4px 8px;">Edit</button>
          <button class="kanban-delete-task" data-task-id="${task.id}" style="font-size:0.75rem;padding:4px 6px;color:#d9534f;">Delete</button>
        </div>
      `;
// Clicking the card (but not the inline inputs/selects) opens the comments modal
card.addEventListener("click", (e) => {
  // Don’t trigger when clicking on title input, status, assignee, or comment input
  if (
    e.target.closest("button")
  ) {
    return;
  }

  openTaskEditModal(task, project);
});

      // Edit button
      const editBtn = card.querySelector('.kanban-edit-task');
      if (editBtn) {
        editBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openTaskEditModal(task, project);
        });
      }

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

    // Hook up delete button for this phase column
    const deleteBtn = col.querySelector('.kanban-delete-phase');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', async () => {
        const tasksInPhase = phaseTasks.length;
        const confirmMsg = tasksInPhase > 0
          ? `Delete phase "${phaseName}"? This will delete ${tasksInPhase} task(s).`
          : `Delete phase "${phaseName}"?`;
        
        if (!confirm(confirmMsg)) return;

        try {
          // Delete phase from database
          const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/phases/${encodeURIComponent(phaseName)}`, {
            method: 'DELETE'
          });
          
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Delete failed');
          }

          // Remove phase from project.phases array
          if (project.phases) {
            project.phases = project.phases.filter(p => p.name !== phaseName);
          }

          // Remove all tasks in this phase
          const updatedTasks = tasks.filter(t => t.phase !== phaseName);
          project.tasks = updatedTasks;

          // Re-render
          renderEmpTasks(project);
          console.log('Phase deleted successfully');
        } catch (err) {
          console.error('Failed to delete phase', err);
          alert('Failed to delete phase: ' + err.message);
        }
      });
    }
  });

  // Hook up delete task buttons
  empTasksBoard
    .querySelectorAll(".kanban-delete-task")
    .forEach((deleteBtn) => {
      const taskId = Number(deleteBtn.dataset.taskId);
      deleteBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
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
            const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/tasks/${taskId}`, {
              method: 'DELETE'
            });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || 'Delete failed');
            }
            console.log('Task deleted successfully');
          } catch (err) {
            console.error('Failed to delete task', err);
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

    col.addEventListener("drop", async (e) => {
      e.preventDefault();
      col.classList.remove("drop-target");
      const taskId = e.dataTransfer.getData("text/plain");
      const phaseName = col.dataset.phase || "Unassigned";
      const task = tasks.find((t) => String(t.id) === taskId);
      if (!task) return;

      const oldPhase = task.phase;
      
      // Update the phase on the task and re-render
      task.phase = phaseName;
      renderEmpTasks(project);
      renderEmpTracker(project);
      renderClientProgress(project);
      renderDashboard();
      
      // Persist to backend
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/tasks/${task.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phase: phaseName }),
        });
        if (!res.ok) {
          throw new Error('Failed to update phase');
        }
        console.log('Task phase updated successfully');
      } catch (err) {
        console.error('Error updating task phase', err);
        // Revert on failure
        task.phase = oldPhase;
        renderEmpTasks(project);
        alert('Failed to update task phase. Reverted.');
      }
    });
  });
}

function renderEmpTracker(project) {
  const tasks = project.tasks || [];
  if (!tasks.length) {
    empTrackerEmpty.style.display = "block";
    empTrackerContent.style.display = "none";
    empPhaseTrackerBody.innerHTML = "";
    return;
  }

  empTrackerEmpty.style.display = "none";
  empTrackerContent.style.display = "block";
  empPhaseTrackerBody.innerHTML = "";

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
    
    const row = document.createElement("tr");
    row.innerHTML = `
      <td style="font-weight:600;">${phaseName}</td>
      <td>
        <span class="status-pill ${statusClass}">
          <span class="bubble"></span>
          ${label}
        </span>
      </td>
      <td style="text-align:center;">${stats.complete} / ${stats.total}</td>
    `;
    empPhaseTrackerBody.appendChild(row);
  });

  // Render erosion reports list
  renderEmpErosionReports(project);

  // Setup upload button handler
  const uploadBtn = document.getElementById('emp-upload-erosion-btn');
  if (uploadBtn) {
    uploadBtn.onclick = () => handleEmpErosionUpload(project);
  }
}

function renderEmpErosionReports(project) {
  const reportsList = document.getElementById('emp-erosion-reports-list');
  if (!reportsList) return;

  reportsList.innerHTML = '<div style="font-size:0.78rem;color:var(--text-muted);font-style:italic;">Loading reports...</div>';

  // Fetch reports from database
  fetch(`/api/projects/${project.id}/erosion-reports`)
    .then(res => res.json())
    .then(data => {
      const reports = data.reports || [];
      
      if (reports.length === 0) {
        reportsList.innerHTML = '<div style="font-size:0.78rem;color:var(--text-muted);font-style:italic;">No erosion monitoring reports uploaded yet.</div>';
        return;
      }

      reportsList.innerHTML = `
        <div style="font-size:0.8rem;font-weight:600;margin-bottom:6px;">Erosion Monitoring Reports</div>
        ${reports.map((r) => `
          <div style="font-size:0.78rem;margin-bottom:4px;display:flex;align-items:center;gap:8px;">
            <span>📄 <a href="${r.file_data}" target="_blank" style="color:var(--primary);">${r.file_name}</a></span>
            <span style="color:var(--text-muted);font-size:0.7rem;">(${r.upload_date})</span>
            <button onclick="deleteEmpErosionReport('${project.id}', ${r.id})" style="font-size:0.7rem;padding:2px 6px;background:#dc3545;color:white;border:none;border-radius:3px;cursor:pointer;">Delete</button>
          </div>
        `).join('')}
      `;
    })
    .catch(err => {
      console.error('Error loading erosion reports:', err);
      reportsList.innerHTML = '<div style="font-size:0.78rem;color:#dc3545;">Error loading reports</div>';
    });
}

function handleEmpErosionUpload(project) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.pdf,.doc,.docx,.xls,.xlsx';
  
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    // Check file size (limit to 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB in bytes
    if (file.size > maxSize) {
      alert('File is too large. Please select a file smaller than 10MB.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const response = await fetch(`/api/projects/${project.id}/erosion-reports`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            fileData: reader.result,
            uploadDate: new Date().toISOString().slice(0, 10)
          })
        });
        
        if (!response.ok) {
          if (response.status === 413) {
            throw new Error('File is too large. Please select a smaller file.');
          }
          throw new Error(`Server error: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success) {
          renderEmpErosionReports(project);
          alert('Erosion monitoring report uploaded successfully!');
        } else {
          alert('Error uploading report: ' + (data.error || 'Unknown error'));
        }
      } catch (err) {
        console.error('Error uploading erosion report:', err);
        alert(err.message || 'Failed to upload erosion monitoring report. Please try again.');
      }
    };
    reader.readAsDataURL(file);
  };
  
  input.click();
}

async function deleteEmpErosionReport(projectId, reportId) {
  if (!confirm('Are you sure you want to delete this erosion monitoring report?')) {
    return;
  }
  
  try {
    const response = await fetch(`/api/projects/${projectId}/erosion-reports/${reportId}`, {
      method: 'DELETE'
    });
    
    const data = await response.json();
    
    if (data.success) {
      const project = projects.find(p => p.id === projectId);
      if (project) {
        renderEmpErosionReports(project);
      }
    } else {
      alert('Error deleting report: ' + (data.error || 'Unknown error'));
    }
  } catch (err) {
    console.error('Error deleting erosion report:', err);
    alert('Failed to delete erosion monitoring report. Please try again.');
  }
}

function renderEmpComms(project) {
  const projId = project.id;

  // Fetch messages from API
  fetch(`/api/projects/${projId}/messages`)
    .then(res => res.json())
    .then(data => {
      const messages = data.messages || [];
      
      // Clear unread counts when viewing this project's comms
      if (unreadMessages.subcontractor[projId]) {
        unreadMessages.subcontractor[projId] = 0;
        updateUnreadBadges();
      }
      if (unreadMessages.client[projId]) {
        unreadMessages.client[projId] = 0;
        updateUnreadBadges();
      }
      
      // Filter messages by role for subcontractor and client tabs
      const subMessages = messages.filter(m => m.from_role === 'RCE' || m.from_role === 'Subcontractor' || m.from_role === 'SurveyCo, LLC');
      const clientMessages = messages.filter(m => m.from_role === 'RCE' || m.from_role === 'Client');
      
      empSubChat.innerHTML = subMessages.length
        ? subMessages
            .map(
              (m) => `
          <div class="chat-message">
            <div><strong>${m.from_role}</strong>: ${m.text}</div>
            <div class="chat-meta">${m.timestamp}</div>
          </div>
        `
            )
            .join("")
        : `<div class="empty-state">No subcontractor communications yet.</div>`;
      
      empClientChat.innerHTML = clientMessages.length
        ? clientMessages
            .map(
              (m) => `
          <div class="chat-message">
            <div><strong>${m.from_role}</strong>: ${m.text}</div>
            <div class="chat-meta">${m.timestamp}</div>
          </div>
        `
            )
            .join("")
        : `<div class="empty-state">No client communications yet.</div>`;
      
      // Mark messages as read
      fetch(`/api/projects/${projId}/messages/mark-read`, {
        method: 'PUT'
      });
    })
    .catch(err => {
      console.error('Error fetching messages:', err);
      empSubChat.innerHTML = '<div class="empty-state" style="color:red;">Error loading messages</div>';
      empClientChat.innerHTML = '<div class="empty-state" style="color:red;">Error loading messages</div>';
    });
}

empSubSend.addEventListener("click", () => {
  if (!activeEmpProjectId || !empSubInput.value.trim()) return;
  const projId = activeEmpProjectId;
  const now = new Date();
  const timestamp = now.toISOString().slice(0, 16).replace("T", " ");
  const text = empSubInput.value.trim();
  
  // Save message to database
  fetch(`/api/projects/${projId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'RCE',
      text: text,
      timestamp: timestamp
    })
  })
  .then(res => res.json())
  .then(data => {
    console.log('Message sent:', data);
    empSubInput.value = "";
    const project = projects.find((p) => p.id === projId);
    if (project) renderEmpComms(project);
    
    // If subcontractor is viewing this project, update their view
    if (currentUserRole === 'subcontractor' && activeSubProjectId === projId) {
      const subProject = projects.find((p) => p.id === projId);
      if (subProject) renderSubProjectComms(subProject);
    }
  })
  .catch(err => {
    console.error('Error sending message:', err);
    alert('Failed to send message. Please try again.');
  });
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
  const text = empClientInput.value.trim();
  
  // Save message to database
  fetch(`/api/projects/${projId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'RCE',
      text: text,
      timestamp: timestamp
    })
  })
  .then(res => res.json())
  .then(data => {
    console.log('Message sent to client:', data);
    empClientInput.value = "";
    const project = projects.find((p) => p.id === projId);
    if (project) renderEmpComms(project);
  })
  .catch(err => {
    console.error('Error sending message to client:', err);
    alert('Failed to send message. Please try again.');
  });
});

empClientInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    empClientSend.click();
  }
});

// Create subcontractor request handler
const empSubCreateRequestBtn = document.getElementById("emp-sub-create-request-btn");
if (empSubCreateRequestBtn) {
  empSubCreateRequestBtn.addEventListener("click", async () => {
    const contractorSelect = document.getElementById("emp-sub-request-contractor");
    const titleInput = document.getElementById("emp-sub-request-title");
    const dueInput = document.getElementById("emp-sub-request-due");
    
    if (!activeEmpProjectId) {
      alert("Please select a project first");
      return;
    }
    
    const subcontractorId = contractorSelect.value;
    const title = titleInput.value.trim();
    const dueDate = dueInput.value;
    
    if (!subcontractorId) {
      alert("Please select a subcontractor");
      return;
    }
    
    if (!title) {
      alert("Please enter a request title");
      return;
    }
    
    try {
      const response = await fetch(`/api/projects/${activeEmpProjectId}/subcontractor-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subcontractorId,
          title,
          dueDate
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        alert('Request sent to subcontractor successfully!');
        // Clear form
        contractorSelect.value = '';
        titleInput.value = '';
        dueInput.value = '';
      } else {
        alert('Failed to send request: ' + (data.message || 'Unknown error'));
      }
    } catch (err) {
      console.error('Error creating subcontractor request:', err);
      alert('Failed to create request. Please try again.');
    }
  });
}

// Function to render acknowledged requests in employee view
function renderAcknowledgedRequests() {
  const container = document.getElementById('emp-acknowledged-requests');
  if (!container || !activeEmpProjectId) return;
  
  fetch(`/api/projects/${activeEmpProjectId}/acknowledged-requests`)
    .then(res => res.json())
    .then(data => {
      const requests = data.requests || [];
      
      if (requests.length === 0) {
        container.innerHTML = '';
        return;
      }
      
      const requestsHTML = requests.map(request => {
        const acknowledgedDate = new Date(request.updated_at).toLocaleString();
        const dueDate = request.due_date ? new Date(request.due_date).toLocaleDateString() : 'No due date';
        
        return `
          <div style="margin-bottom:12px;padding:12px;background:#e8f5e9;border-left:4px solid #4caf50;border-radius:4px;">
            <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px;">
              <div>
                <div style="font-weight:600;color:#2e7d32;margin-bottom:4px;">✓ Request Acknowledged: ${request.title}</div>
                <div style="font-size:0.85rem;color:#666;">Acknowledged: ${acknowledgedDate}</div>
                <div style="font-size:0.85rem;color:#666;">Due: ${dueDate}</div>
              </div>
              <button onclick="dismissAcknowledgment(${request.id})" style="background:#4caf50;color:white;border:none;padding:6px 12px;border-radius:4px;cursor:pointer;font-size:0.8rem;">Dismiss</button>
            </div>
          </div>
        `;
      }).join('');
      
      container.innerHTML = `
        <div style="margin-bottom:20px;">
          <h3 style="margin-top:0;margin-bottom:12px;color:#4caf50;">Acknowledged Requests</h3>
          ${requestsHTML}
        </div>
      `;
    })
    .catch(err => {
      console.error('Error loading acknowledged requests:', err);
      container.innerHTML = '';
    });
}

// Function to dismiss an acknowledgment
window.dismissAcknowledgment = async function(requestId) {
  try {
    const response = await fetch(`/api/subcontractor-requests/${requestId}/dismiss`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' }
    });
    
    const data = await response.json();
    
    if (data.success) {
      renderAcknowledgedRequests();
      updateUnreadBadges();
    } else {
      alert('Failed to dismiss acknowledgment');
    }
  } catch (err) {
    console.error('Error dismissing acknowledgment:', err);
    alert('Error dismissing acknowledgment');
  }
}


if (empClientSend) {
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
}

if (empClientInput) {
  empClientInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (empClientSend) empClientSend.click();
    }
  });
}

// Simulate message buttons for testing notifications
const empSubSimulate = document.getElementById("emp-sub-simulate");
const empClientSimulate = document.getElementById("emp-client-simulate");

if (empSubSimulate) {
  empSubSimulate.addEventListener("click", () => {
    if (!activeEmpProjectId) return;
    const projId = activeEmpProjectId;
    const now = new Date();
    const timestamp = now.toISOString().slice(0, 16).replace("T", " ");
    
    localChats.employee.subcontractor[projId] = localChats.employee.subcontractor[projId] || [];
    localChats.employee.subcontractor[projId].push({
      from: "Subcontractor",
      text: "This is a simulated message from the subcontractor",
      timestamp,
    });
    
    // Increment unread count
    unreadMessages.subcontractor[projId] = (unreadMessages.subcontractor[projId] || 0) + 1;
    updateUnreadBadges();
    
    // Show notification
    const project = projects.find(p => p.id === projId);
    showNotification(
      "New Subcontractor Message",
      `${project ? project.name : projId}: New message from subcontractor`,
      null
    );
    playNotificationSound();
    
    renderEmpComms(project);
  });
}

if (empClientSimulate) {
  empClientSimulate.addEventListener("click", () => {
    if (!activeEmpProjectId) return;
    const projId = activeEmpProjectId;
    const now = new Date();
    const timestamp = now.toISOString().slice(0, 16).replace("T", " ");
    
    localChats.employee.client[projId] = localChats.employee.client[projId] || [];
    localChats.employee.client[projId].push({
      from: "Client",
      text: "This is a simulated message from the client",
      timestamp,
    });
    
    // Increment unread count
    unreadMessages.client[projId] = (unreadMessages.client[projId] || 0) + 1;
    updateUnreadBadges();
    
    // Show notification
    const project = projects.find(p => p.id === projId);
    showNotification(
      "New Client Message",
      `${project ? project.name : projId}: New message from client`,
      null
    );
    playNotificationSound();
    
    renderEmpComms(project);
  });
}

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
  tabEl.addEventListener("click", (e) => {
    console.log('Tab clicked:', tabEl.dataset.empTab);
    const tabName = tabEl.dataset.empTab;
    document
      .querySelectorAll("[data-emp-tab]")
      .forEach((t) => t.classList.remove("active"));
    tabEl.classList.add("active");
    document
      .querySelectorAll("[id^='emp-panel-']")
      .forEach((panel) => panel.classList.remove("active"));
    const targetPanel = document.getElementById(`emp-panel-${tabName}`);
    if (targetPanel) {
      targetPanel.classList.add("active");
      
      // If switching to subcomms tab, load acknowledged requests
      if (tabName === 'subcomms' && activeEmpProjectId) {
        renderAcknowledgedRequests();
      }
    } else {
      console.error('Panel not found:', `emp-panel-${tabName}`);
    }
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
            value="${task.projectId} - ${task.projectName}: ${task.title}"
            title="Edit task title"
          />
          <div class="kanban-badge">${task.due || "No due date"}</div>
        </div>
        <div class="kanban-meta">
          <strong style="font-size:0.95rem;">Project:</strong> ${task.projectName}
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
              refreshAllViews();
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
        refreshAllViews();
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
          refreshAllViews();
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
        refreshAllViews();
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
          refreshAllViews();
        } catch (err) {
          console.error('Failed to delete task', err);
          tasks.splice(idx, 0, deletedTask);
          refreshAllViews();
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
        refreshAllViews();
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
        refreshAllViews();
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
        refreshAllViews();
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

function renderTeamTasks() {
  const teamTasksBoard = document.getElementById("team-tasks-kanban-board");
  if (!teamTasksBoard) return;
  
  teamTasksBoard.innerHTML = "";
  
  // Get all tasks from all projects, grouped by assignee
  const tasksByEmployee = {};
  
  employees.forEach(emp => {
    tasksByEmployee[emp.id] = {
      name: emp.name,
      tasks: []
    };
  });
  
  projects.forEach(project => {
    (project.tasks || []).forEach(task => {
      if (task.assigneeId && tasksByEmployee[task.assigneeId]) {
        tasksByEmployee[task.assigneeId].tasks.push({
          ...task,
          projectId: project.id,
          projectName: project.name
        });
      }
    });
  });
  
  // Create a column for each employee
  Object.entries(tasksByEmployee).forEach(([empId, empData]) => {
    const col = document.createElement("div");
    col.className = "kanban-column";
    col.dataset.assignee = empId;
    
    const taskCount = empData.tasks.length;
    
    col.innerHTML = `
      <div class="kanban-column-header">
        <div class="kanban-column-title">${empData.name}</div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div class="kanban-column-count">${taskCount} task(s)</div>
          <button class="kanban-edit-employee" data-emp-id="${empId}" title="Rename employee" style="font-size:0.78rem;padding:4px 6px;">✎</button>
        </div>
      </div>
      <div class="kanban-tasks"></div>
    `;
    
    const listEl = col.querySelector(".kanban-tasks");
    
    empData.tasks.forEach(task => {
      const statusColor = task.status === "complete" ? "#28a745" : task.status === "started" ? "#ffc107" : "#ccc";
      const statusLabel = task.status === "complete" ? "Complete" : task.status === "started" ? "Started" : "Not Started";
      
      // Find the actual project to pass to edit modal
      const project = projects.find(p => p.id === task.projectId);
      
      const card = document.createElement("div");
      card.className = "kanban-card";
      card.style.cursor = "pointer";
      card.innerHTML = `
        <div class="kanban-card-header">
          <div style="font-weight:600;font-size:0.9rem;">${task.projectId} - ${task.projectName}: ${task.title}</div>
          <div class="kanban-badge">${task.due || "No due date"}</div>
        </div>
        <div class="kanban-meta">
          <strong style="font-size:0.95rem;">Project:</strong> ${task.projectName}
          <br/>
          <strong>Phase:</strong> ${task.phase || "Unassigned"}
          <br/>
          <strong>Status:</strong> <span style="display:inline-block;padding:2px 6px;border-radius:2px;background-color:${statusColor};color:white;font-size:0.7rem;">${statusLabel}</span>
        </div>
        <div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;">
          <button class="team-task-edit-btn" style="font-size:0.75rem;padding:4px 8px;">Edit</button>
        </div>
      `;
      
      // Add click handler to open edit modal
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        if (project) {
          openTaskEditModal(task, project);
        }
      });
      
      // Edit button handler
      const editBtn = card.querySelector('.team-task-edit-btn');
      if (editBtn) {
        editBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (project) {
            openTaskEditModal(task, project);
          }
        });
      }
      
      listEl.appendChild(card);
    });
    
    // Hook up employee rename button
    const editEmpBtn = col.querySelector('.kanban-edit-employee');
    if (editEmpBtn) {
      editEmpBtn.addEventListener('click', () => {
        const empId = editEmpBtn.dataset.empId;
        const employee = employees.find(e => e.id === empId);
        if (!employee) return;
        
        const oldName = employee.name;
        const newName = prompt('Rename employee', oldName);
        if (!newName) return;
        const trimmed = newName.trim();
        if (!trimmed || trimmed === oldName) return;
        
        // Update employee name
        employee.name = trimmed;
        
        // Re-render team tasks view
        renderTeamTasks();
        
        // Optionally persist to backend
        console.log('Employee renamed:', empId, 'from', oldName, 'to', trimmed);
      });
    }
    
    teamTasksBoard.appendChild(col);
  });
}

// ===========================
// CAPACITY TRACKING VIEW LOGIC
// ===========================

async function renderCapacityTracking() {
  const tableBody = document.getElementById("capacity-table-body");
  const weekInput = document.getElementById("capacity-week-input");
  const timelineChart = document.getElementById("project-timeline-chart");
  const projectsPhasesBody = document.getElementById("active-projects-phases-body");
  
  if (!tableBody) return;
  
  tableBody.innerHTML = "<tr><td colspan='6' style='text-align:center;'>Loading capacity data...</td></tr>";
  
  // Render active projects and phases table
  if (projectsPhasesBody) {
    renderActiveProjectsPhases(projectsPhasesBody);
  }
  
  // Render project timeline
  if (timelineChart) {
    renderProjectTimeline(timelineChart);
  }
  
  try {
    // Fetch capacity data from API (populated by OneDrive sync worker)
    const response = await fetch('/api/capacity');
    if (!response.ok) {
      throw new Error('Failed to fetch capacity data');
    }
    
    const data = await response.json();
    
    // Update week input if data contains week information
    if (weekInput && data.weekOf) {
      weekInput.value = data.weekOf;
    } else if (weekInput && !weekInput.value) {
      // Set default week value if empty (current week's Monday)
      const today = new Date();
      const dayOfWeek = today.getDay();
      const daysToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(today);
      monday.setDate(today.getDate() + daysToMonday);
      
      const options = { month: 'short', day: 'numeric', year: 'numeric' };
      weekInput.value = monday.toLocaleDateString('en-US', options);
    }
    
    tableBody.innerHTML = "";
    
    // Check if we have capacity data from Excel
    if (!data.employees || data.employees.length === 0) {
      tableBody.innerHTML = "<tr><td colspan='6' style='text-align:center;color:var(--text-muted);'>No capacity data available. Waiting for OneDrive sync...</td></tr>";
      return;
    }
    
    // Render each employee's capacity from Excel data
    data.employees.forEach(empData => {
      const totalHours = empData.totalHours || 0;
      const billableHours = empData.billableHours || 0;
      const nonBillableHours = empData.nonBillableHours || 0;
      const weeklyCapacity = 40;
      const utilization = (totalHours / weeklyCapacity) * 100;
      
      let statusClass = "available";
      let statusText = "Available";
      let barClass = "low";
      
      if (utilization >= 100) {
        statusClass = "overbooked";
        statusText = "Overbooked";
        barClass = "over";
      } else if (utilization >= 80) {
        statusClass = "busy";
        statusText = "At Capacity";
        barClass = "high";
      } else if (utilization >= 60) {
        statusClass = "moderate";
        statusText = "Moderate";
        barClass = "medium";
      }
      
      const row = document.createElement("tr");
      row.innerHTML = `
        <td style="font-weight:600;">
          <a href="#" onclick="openEmployeeCalendar('${empData.employeeName}'); return false;" style="color:var(--primary);text-decoration:underline;cursor:pointer;">
            ${empData.employeeName}
          </a>
        </td>
        <td style="text-align:center;">${totalHours.toFixed(1)} hrs</td>
        <td style="text-align:center;">${billableHours.toFixed(1)} hrs</td>
        <td style="text-align:center;">${nonBillableHours.toFixed(1)} hrs</td>
        <td>
          <div class="capacity-bar-container">
            <div class="capacity-bar ${barClass}" style="width: ${Math.min(utilization, 100)}%">
              ${utilization.toFixed(0)}%
            </div>
          </div>
        </td>
        <td style="text-align:center;">
          <span class="capacity-status ${statusClass}">${statusText}</span>
        </td>
      `;
      tableBody.appendChild(row);
    });
  } catch (error) {
    console.error('Error loading capacity data:', error);
    tableBody.innerHTML = "<tr><td colspan='6' style='text-align:center;color:#e74c3c;'>Error loading capacity data. Please try again later.</td></tr>";
  }
}

function renderProjectTimeline(container) {
  // Get all active projects with start and end dates
  const activeProjects = projects.filter(p => 
    p.status === 'active' && p.startDate && p.endDate
  );
  
  if (activeProjects.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:20px;">No active projects with dates to display.</p>';
    return;
  }
  
  // Find date range
  const today = new Date();
  const allDates = [];
  activeProjects.forEach(p => {
    allDates.push(new Date(p.startDate));
    allDates.push(new Date(p.endDate));
  });
  
  const minDate = new Date(Math.min(...allDates));
  const maxDate = new Date(Math.max(...allDates));
  const totalDays = Math.ceil((maxDate - minDate) / (1000 * 60 * 60 * 24)) + 1;
  
  // Build timeline HTML
  let html = '<div style="position:relative;padding:10px 0;">';
  
  // Timeline header with month markers
  html += '<div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:0.85rem;color:var(--text-muted);">';
  html += `<span>${minDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span>`;
  html += '<span style="color:#e74c3c;font-weight:600;">Today</span>';
  html += `<span>${maxDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span>`;
  html += '</div>';
  
  // Today marker line
  const todayPosition = ((today - minDate) / (maxDate - minDate)) * 100;
  if (todayPosition >= 0 && todayPosition <= 100) {
    html += `<div style="position:absolute;left:${todayPosition}%;top:35px;bottom:0;width:2px;background:#e74c3c;z-index:10;"></div>`;
  }
  
  // Project bars
  activeProjects.forEach((project, idx) => {
    const startDate = new Date(project.startDate);
    const endDate = new Date(project.endDate);
    
    const startPercent = ((startDate - minDate) / (maxDate - minDate)) * 100;
    const widthPercent = ((endDate - startDate) / (maxDate - minDate)) * 100;
    
    const colors = ['#3498db', '#2ecc71', '#9b59b6', '#f39c12', '#1abc9c', '#e67e22'];
    const color = colors[idx % colors.length];
    
    html += `
      <div style="margin-bottom:12px;">
        <div style="font-size:0.9rem;margin-bottom:4px;font-weight:600;color:var(--text);">
          ${project.title || 'Untitled Project'}
        </div>
        <div style="position:relative;height:28px;background:#e9ecef;border-radius:4px;">
          <div style="position:absolute;left:${startPercent}%;width:${widthPercent}%;height:100%;background:${color};border-radius:4px;display:flex;align-items:center;justify-content:center;color:white;font-size:0.75rem;font-weight:600;box-shadow:0 2px 4px rgba(0,0,0,0.1);">
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 8px;">
              ${startDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${endDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </span>
          </div>
        </div>
      </div>
    `;
  });
  
  html += '</div>';
  
  // Summary stats
  html += `
    <div style="display:flex;gap:24px;margin-top:16px;padding-top:16px;border-top:1px solid #dee2e6;font-size:0.9rem;">
      <div>
        <span style="color:var(--text-muted);">Active Projects:</span>
        <strong style="margin-left:6px;color:var(--primary);">${activeProjects.length}</strong>
      </div>
      <div>
        <span style="color:var(--text-muted);">Timeline Span:</span>
        <strong style="margin-left:6px;color:var(--primary);">${totalDays} days</strong>
      </div>
    </div>
  `;
  
  container.innerHTML = html;
}

function renderActiveProjectsPhases(tbody) {
  // Get all active projects with dates
  const activeProjects = projects.filter(p => p.status === 'active');
  
  if (activeProjects.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-muted);">No active projects found.</td></tr>';
    return;
  }
  
  tbody.innerHTML = '';
  
  // Sort by start date
  activeProjects.sort((a, b) => {
    const dateA = a.startDate ? new Date(a.startDate) : new Date();
    const dateB = b.startDate ? new Date(b.startDate) : new Date();
    return dateA - dateB;
  });
  
  activeProjects.forEach(project => {
    const phases = project.phases || [];
    
    if (phases.length === 0) {
      // Project without phases
      const startDate = project.startDate ? new Date(project.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set';
      const endDate = project.endDate ? new Date(project.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set';
      
      let duration = 'N/A';
      if (project.startDate && project.endDate) {
        const days = Math.ceil((new Date(project.endDate) - new Date(project.startDate)) / (1000 * 60 * 60 * 24));
        duration = `${days} days`;
      }
      
      const row = document.createElement('tr');
      row.innerHTML = `
        <td style="padding:12px;border-bottom:1px solid #dee2e6;font-weight:600;">${project.title || 'Untitled Project'}</td>
        <td style="padding:12px;border-bottom:1px solid #dee2e6;color:var(--text-muted);font-style:italic;">No phases</td>
        <td style="padding:12px;border-bottom:1px solid #dee2e6;text-align:center;">${startDate}</td>
        <td style="padding:12px;border-bottom:1px solid #dee2e6;text-align:center;">${endDate}</td>
        <td style="padding:12px;border-bottom:1px solid #dee2e6;text-align:center;">${duration}</td>
        <td style="padding:12px;border-bottom:1px solid #dee2e6;text-align:center;">
          <span style="padding:4px 8px;border-radius:4px;font-size:0.85rem;background:#2ecc71;color:white;">Active</span>
        </td>
      `;
      tbody.appendChild(row);
    } else {
      // Project with phases
      phases.forEach((phase, idx) => {
        const startDate = phase.startDate ? new Date(phase.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set';
        const endDate = phase.endDate ? new Date(phase.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set';
        
        let duration = 'N/A';
        if (phase.startDate && phase.endDate) {
          const days = Math.ceil((new Date(phase.endDate) - new Date(phase.startDate)) / (1000 * 60 * 60 * 24));
          duration = `${days} days`;
        }
        
        // Determine phase status based on progress
        let phaseStatus = 'In Progress';
        let statusColor = '#3498db';
        if (phase.progressStatus === 'complete' || phase.tasksComplete === phase.totalTasks) {
          phaseStatus = 'Complete';
          statusColor = '#2ecc71';
        } else if (phase.progressStatus === 'pending' || phase.tasksComplete === 0) {
          phaseStatus = 'Not Started';
          statusColor = '#95a5a6';
        }
        
        const row = document.createElement('tr');
        row.innerHTML = `
          <td style="padding:12px;border-bottom:1px solid #dee2e6;${idx === 0 ? 'font-weight:600;' : 'padding-left:32px;color:var(--text-muted);'}">${idx === 0 ? project.title || 'Untitled Project' : ''}</td>
          <td style="padding:12px;border-bottom:1px solid #dee2e6;">${phase.title || `Phase ${idx + 1}`}</td>
          <td style="padding:12px;border-bottom:1px solid #dee2e6;text-align:center;">${startDate}</td>
          <td style="padding:12px;border-bottom:1px solid #dee2e6;text-align:center;">${endDate}</td>
          <td style="padding:12px;border-bottom:1px solid #dee2e6;text-align:center;">${duration}</td>
          <td style="padding:12px;border-bottom:1px solid #dee2e6;text-align:center;">
            <span style="padding:4px 8px;border-radius:4px;font-size:0.85rem;background:${statusColor};color:white;">${phaseStatus}</span>
          </td>
        `;
        tbody.appendChild(row);
      });
    }
  });
}

// ===========================
// CLIENT VIEW LOGIC
// ===========================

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

function initClientView() {
  // Auto-detect client from their login credentials
  // The server already filters projects to only show this client's projects
  if (currentUserRole === "client") {
    if (projects.length > 0) {
      activeClientId = projects[0].clientId;
    } else if (clients.length > 0) {
      activeClientId = clients[0].id;
    }
  }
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

  // Render erosion reports list (view-only for clients)
  renderClientErosionReports(project);
}

function renderClientErosionReports(project) {
  const reportsList = document.getElementById('client-erosion-reports-list');
  if (!reportsList) return;

  reportsList.innerHTML = '<div style="font-size:0.78rem;color:var(--text-muted);font-style:italic;">Loading reports...</div>';

  // Fetch reports from database
  fetch(`/api/projects/${project.id}/erosion-reports`)
    .then(res => res.json())
    .then(data => {
      const reports = data.reports || [];
      
      if (reports.length === 0) {
        reportsList.innerHTML = '<div style="font-size:0.78rem;color:var(--text-muted);font-style:italic;">No erosion monitoring reports available yet.</div>';
        return;
      }

      reportsList.innerHTML = `
        <div style="font-size:0.8rem;font-weight:600;margin-bottom:6px;">Erosion Monitoring Reports</div>
        ${reports.map((r) => `
          <div style="font-size:0.78rem;margin-bottom:4px;display:flex;align-items:center;gap:8px;">
            <span>📄 <a href="${r.file_data}" target="_blank" style="color:var(--primary);">${r.file_name}</a></span>
            <span style="color:var(--text-muted);font-size:0.7rem;">(${r.upload_date})</span>
          </div>
        `).join('')}
      `;
    })
    .catch(err => {
      console.error('Error loading erosion reports:', err);
      reportsList.innerHTML = '<div style="font-size:0.78rem;color:#dc3545;">Error loading reports</div>';
    });
}



function renderClientComms(project) {
  const projId = project.id;
  
  // Fetch messages from database
  fetch(`/api/projects/${projId}/messages`)
    .then(res => res.json())
    .then(data => {
      const messages = data.messages || [];
      
      clientChatBox.innerHTML = messages.length
        ? messages
            .map(
              (m) => `
          <div class="chat-message">
            <div><strong>${m.from_role}</strong>: ${m.text}</div>
            <div class="chat-meta">${m.timestamp}</div>
          </div>
        `
            )
            .join("")
        : `<div class="empty-state">No communication yet. Use this space to store all project messages.</div>`;
    })
    .catch(err => {
      console.error('Error loading messages:', err);
      clientChatBox.innerHTML = '<div class="empty-state" style="color:red;">Error loading messages</div>';
    });
}

clientChatSend.addEventListener("click", () => {
  if (!activeClientProjectId || !clientChatInput.value.trim()) return;
  const projId = activeClientProjectId;
  const now = new Date();
  const timestamp = now.toISOString().slice(0, 16).replace("T", " ");
  const text = clientChatInput.value.trim();
  
  // Save message to database
  fetch(`/api/projects/${projId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Client',
      text: text,
      timestamp: timestamp
    })
  })
  .then(res => res.json())
  .then(data => {
    console.log('Client message sent:', data);
    clientChatInput.value = "";
    const project = projects.find((p) => p.id === projId);
    if (project) renderClientComms(project);
  })
  .catch(err => {
    console.error('Error sending client message:', err);
    alert('Failed to send message. Please try again.');
  });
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
const subProjectListEl = document.getElementById("sub-project-list");
const subProjectCountEl = document.getElementById("sub-project-count");
const subDetailTitle = document.getElementById("sub-detail-title");
const subDetailSubtitle = document.getElementById("sub-detail-subtitle");
const subDetailBadge = document.getElementById("sub-detail-badge");
const subInfoGrid = document.getElementById("sub-info-grid");
const subChatBox = document.getElementById("sub-chat-box");
const subChatInput = document.getElementById("sub-chat-input");
const subChatSend = document.getElementById("sub-chat-send");

let activeSubProjectId = null;

// Store subcontractor requests globally
let subcontractorRequests = [];

function renderSubProjects() {
  if (!subProjectListEl) return;
  
  subProjectListEl.innerHTML = "";
  
  // Fetch subcontractor requests from database
  if (currentUser && currentUser.role === 'subcontractor') {
    const subcontractorId = currentUser.subcontractorId; // Use logged-in subcontractor's ID
    
    fetch(`/api/subcontractor-requests/${subcontractorId}`)
      .then(res => res.json())
      .then(data => {
        subcontractorRequests = data.requests || [];
        
        // Show count
        if (subProjectCountEl) {
          subProjectCountEl.textContent = `${projects.length} project(s)`;
        }
        
        // Display existing projects with requests under them
        renderExistingSubProjects();
      })
      .catch(err => {
        console.error('Error fetching subcontractor requests:', err);
        renderExistingSubProjects();
      });
  } else {
    renderExistingSubProjects();
  }
}

function renderExistingSubProjects() {
  // Clear the list first to prevent duplicates
  if (subProjectListEl) {
    subProjectListEl.innerHTML = '';
  }
  
  if (projects.length === 0) {
    if (subProjectListEl) {
      subProjectListEl.innerHTML = '<div class="empty-state">No projects available yet.</div>';
    }
    return;
  }
  
  projects.forEach((project) => {
    // Check for unread messages
    const projectMessages = localChats.employee.subcontractor[project.id] || [];
    const unreadCount = projectMessages.filter(m => m.from === "RCE" && !m.read).length;
    
    // Check for pending requests for this project
    const pendingRequests = subcontractorRequests.filter(r => 
      r.project_id === project.id && r.status === 'pending'
    );
    
    const item = document.createElement("div");
    item.className = "project-item";
    item.dataset.projectId = project.id;
    
    // Add active class if this is the selected project
    if (activeSubProjectId === project.id) {
      item.classList.add("active");
    }
    
    // Add notification indicator if there are unread messages or pending requests
    if (unreadCount > 0 || pendingRequests.length > 0) {
      item.style.borderLeft = "4px solid #f44336";
      item.style.background = "rgba(244, 67, 54, 0.05)";
    }
    
    item.innerHTML = `
      <div class="project-main">
        <div class="project-title" style="color:#000;">
          ${project.id} – ${project.name}
          ${unreadCount > 0 ? `<span style="display:inline-block;background:#f44336;color:white;border-radius:10px;padding:2px 6px;font-size:0.7rem;margin-left:6px;">${unreadCount}</span>` : ''}
          ${pendingRequests.length > 0 ? `<span style="display:inline-block;background:#2196F3;color:white;border-radius:10px;padding:2px 6px;font-size:0.7rem;margin-left:6px;">${pendingRequests.length} NEW</span>` : ''}
        </div>
        <div class="project-subtitle">
          PM: ${project.pmName || "N/A"}${project.subDeliverable ? " • Deliverable: " + project.subDeliverable : ""}
        </div>
      </div>
      <div class="project-metric">
        <span style="font-size:0.75rem;color:var(--text-muted);">${project.subDeliverable || "No deliverable set"}</span>
      </div>
    `;
    
    item.addEventListener("click", () => {
      selectSubProject(project.id);
    });
    
    subProjectListEl.appendChild(item);
  });
  
  // Auto-select first project if none selected
  if (projects.length > 0 && !activeSubProjectId) {
    selectSubProject(projects[0].id);
  }
}

function selectSubProject(projectId) {
  activeSubProjectId = projectId;
  
  // Update active state in list
  document.querySelectorAll("#sub-project-list .project-item").forEach((el) => {
    el.classList.remove("active");
  });
  const activeEl = document.querySelector(
    `#sub-project-list .project-item[data-project-id="${projectId}"]`
  );
  if (activeEl) activeEl.classList.add("active");

  const project = projects.find((p) => p.id === projectId);
  if (!project) return;

  // Load project data from database and merge with local data
  fetch(`/api/projects/${projectId}`)
    .then(res => res.json())
    .then(data => {
      if (data.ok && data.project) {
        // Merge database data with local project data
        if (data.project.pm_name) project.pmName = data.project.pm_name;
        if (data.project.start_date) project.startDate = data.project.start_date;
      }
      
      subDetailTitle.textContent = `${project.id} – ${project.name}`;
      subDetailSubtitle.textContent = `PM: ${project.pmName || "N/A"}`;
      subDetailBadge.style.display = "inline-block";
      subDetailBadge.textContent = project.status || "Active";

      renderSubProjectInfo(project);
      renderSubDeliverablesList(project);
      renderSubProjectComms(project);
      
      // Mark messages as read
      if (localChats.employee.subcontractor[projectId]) {
        localChats.employee.subcontractor[projectId].forEach(m => {
          if (m.from === "RCE") m.read = true;
        });
        renderSubProjects(); // Refresh to remove unread indicator
      }
    })
    .catch(err => {
      console.error('Error loading project data:', err);
      // Continue with local data if fetch fails
      subDetailTitle.textContent = `${project.id} – ${project.name}`;
      subDetailSubtitle.textContent = `PM: ${project.pmName || "N/A"}`;
      subDetailBadge.style.display = "inline-block";
      subDetailBadge.textContent = project.status || "Active";

      renderSubProjectInfo(project);
      renderSubDeliverablesList(project);
      renderSubProjectComms(project);
      
      if (localChats.employee.subcontractor[projectId]) {
        localChats.employee.subcontractor[projectId].forEach(m => {
          if (m.from === "RCE") m.read = true;
        });
        renderSubProjects();
      }
    });
}

function renderSubProjectInfo(project) {
  if (!subInfoGrid) return;
  
  subInfoGrid.innerHTML = `
    <div class="info-field">
      <label>Project ID</label>
      <span>${project.id}</span>
    </div>
    <div class="info-field">
      <label>Project Name</label>
      <span>${project.name}</span>
    </div>
    <div class="info-field">
      <label>Project Manager</label>
      <span>${project.pmName || "N/A"}</span>
    </div>
  `;
}

function renderSubDeliverablesList(project) {
  const listEl = document.getElementById('sub-deliverables-list');
  const inputEl = document.getElementById('sub-new-deliverable-input');
  const addBtn = document.getElementById('sub-add-deliverable-item-btn');
  
  if (!listEl) {
    console.error('sub-deliverables-list element not found');
    return;
  }
  
  console.log('Rendering deliverables for project:', project.id, 'User:', currentUser);
  
  // Fetch both deliverables and subcontractor requests
  Promise.all([
    fetch(`/api/projects/${project.id}/deliverables`).then(res => res.json()).catch(err => {
      console.error('Error fetching deliverables:', err);
      return { deliverables: [] };
    }),
    currentUser && currentUser.subcontractorId ? 
      fetch(`/api/subcontractor-requests/${currentUser.subcontractorId}`).then(res => res.json()).catch(err => {
        console.error('Error fetching subcontractor requests:', err);
        return { requests: [] };
      }) :
      Promise.resolve({ requests: [] })
  ])
    .then(([delivData, requestsData]) => {
      console.log('Fetched deliverables:', delivData);
      console.log('Fetched requests:', requestsData);
      
      const deliverables = delivData.deliverables || [];
      const allRequests = requestsData.requests || [];
      
      // Filter requests for this specific project
      const projectRequests = allRequests.filter(r => r.project_id === project.id);
      
      console.log('Project requests for', project.id, ':', projectRequests);
      
      // Render the list
      listEl.innerHTML = '';
      
      // Render subcontractor requests first
      if (projectRequests.length > 0) {
        projectRequests.forEach((request) => {
          const itemDiv = document.createElement('div');
          itemDiv.style.cssText = 'display:flex;align-items:center;gap:12px;padding:8px 12px;background:rgba(33,150,243,0.05);border:1px solid #2196F3;border-radius:4px;margin-bottom:8px;';
          
          const dueDate = request.due_date ? new Date(request.due_date).toLocaleDateString() : 'No due date';
          const isAcknowledged = request.status === 'acknowledged';
          
          itemDiv.innerHTML = `
            <input 
              type="checkbox" 
              class="request-checkbox" 
              data-request-id="${request.id}"
              ${isAcknowledged ? 'checked' : ''}
              style="width:18px;height:18px;cursor:pointer;flex-shrink:0;"
            />
            <div style="flex:1;">
              <div style="font-weight:600;color:#2196F3;font-size:0.9rem;${isAcknowledged ? 'text-decoration:line-through;opacity:0.7;' : ''}">${request.title}</div>
              <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Due: ${dueDate} • ${isAcknowledged ? 'Acknowledged' : 'Pending'}</div>
            </div>
          `;
          
          listEl.appendChild(itemDiv);
        });
        
        // Add event listeners for request checkboxes
        listEl.querySelectorAll('.request-checkbox').forEach(checkbox => {
          checkbox.addEventListener('change', async (e) => {
            const requestId = e.target.dataset.requestId;
            const isChecked = e.target.checked;
            
            if (isChecked) {
              try {
                const response = await fetch(`/api/subcontractor-requests/${requestId}/acknowledge`, {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' }
                });
                const data = await response.json();
                
                if (data.success) {
                  alert('Request acknowledged! The employee has been notified.');
                  renderSubDeliverablesList(project);
                  renderSubProjects(); // Refresh project list to remove notification badge
                } else {
                  alert('Failed to acknowledge request');
                  e.target.checked = false;
                }
              } catch (err) {
                console.error('Error acknowledging request:', err);
                alert('Error acknowledging request');
                e.target.checked = false;
              }
            }
          });
        });
      }
      
      // Render regular deliverables
      if (deliverables.length === 0 && projectRequests.length === 0) {
        listEl.innerHTML = '<div class="empty-state">No deliverables added yet. Add items below.</div>';
      } else if (deliverables.length > 0) {
        deliverables.forEach((item) => {
          const itemDiv = document.createElement('div');
          itemDiv.style.cssText = 'display:flex;align-items:center;gap:12px;padding:8px 12px;background:#f9fafb;border:1px solid var(--border);border-radius:4px;margin-bottom:8px;';
          
          itemDiv.innerHTML = `
            <input 
              type="checkbox" 
              class="deliverable-checkbox" 
              data-id="${item.id}"
              ${item.completed ? 'checked' : ''}
              style="width:18px;height:18px;cursor:pointer;flex-shrink:0;"
            />
            <input 
              type="text" 
              class="deliverable-text" 
              data-id="${item.id}"
              value="${item.text}"
              style="flex:1;padding:6px 8px;border:1px solid var(--border);border-radius:4px;font-size:0.9rem;${item.completed ? 'text-decoration:line-through;opacity:0.6;' : ''}"
            />
            <button 
              class="deliverable-delete" 
              data-id="${item.id}"
              style="padding:4px 8px;font-size:0.75rem;background:#d9534f;color:white;border:none;border-radius:4px;cursor:pointer;"
            >Delete</button>
          `;
          
          listEl.appendChild(itemDiv);
        });
        
        // Add event listeners for checkboxes
        listEl.querySelectorAll('.deliverable-checkbox').forEach(checkbox => {
          checkbox.addEventListener('change', async (e) => {
            const id = e.target.dataset.id;
            const completed = e.target.checked;
            
            try {
              await fetch(`/api/projects/${project.id}/deliverables/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ completed })
              });
              renderSubDeliverablesList(project);
            } catch (err) {
              console.error('Error updating deliverable:', err);
              alert('Failed to update deliverable');
            }
          });
        });
        
        // Add event listeners for text inputs
        listEl.querySelectorAll('.deliverable-text').forEach(input => {
          input.addEventListener('change', async (e) => {
            const id = e.target.dataset.id;
            const text = e.target.value.trim();
            
            if (!text) {
              alert('Deliverable text cannot be empty');
              renderSubDeliverablesList(project);
              return;
            }
            
            try {
              await fetch(`/api/projects/${project.id}/deliverables/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text })
              });
            } catch (err) {
              console.error('Error updating deliverable:', err);
              alert('Failed to update deliverable');
            }
          });
        });
        
        // Add event listeners for delete buttons
        listEl.querySelectorAll('.deliverable-delete').forEach(btn => {
          btn.addEventListener('click', async (e) => {
            const id = e.target.dataset.id;
            
            if (!confirm('Delete this deliverable item?')) return;
            
            try {
              await fetch(`/api/projects/${project.id}/deliverables/${id}`, {
                method: 'DELETE'
              });
              renderSubDeliverablesList(project);
            } catch (err) {
              console.error('Error deleting deliverable:', err);
              alert('Failed to delete deliverable');
            }
          });
        });
      }
      
      // Setup add button handler
      if (addBtn && inputEl) {
        console.log('Setting up add deliverable button');
        // Remove all existing event listeners
        addBtn.replaceWith(addBtn.cloneNode(true));
        const newAddBtn = document.getElementById('sub-add-deliverable-item-btn');
        
        inputEl.replaceWith(inputEl.cloneNode(true));
        const newInputEl = document.getElementById('sub-new-deliverable-input');
        
        const addDeliverable = async () => {
          const text = newInputEl.value.trim();
          console.log('Add deliverable clicked, text:', text);
          if (!text) return;
          
          try {
            console.log('Sending POST request to add deliverable');
            const response = await fetch(`/api/projects/${project.id}/deliverables`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ text })
            });
            const result = await response.json();
            console.log('Add deliverable response:', result);
            newInputEl.value = '';
            renderSubDeliverablesList(project);
          } catch (err) {
            console.error('Error adding deliverable:', err);
            alert('Failed to add deliverable');
          }
        };
        
        newAddBtn.addEventListener('click', (e) => {
          console.log('Button clicked!');
          addDeliverable();
        });
        
        newInputEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            console.log('Enter pressed!');
            e.preventDefault();
            addDeliverable();
          }
        });
      } else {
        console.error('Add button or input not found!', { addBtn, inputEl });
      }
    })
    .catch(err => {
      console.error('Error fetching deliverables:', err);
      listEl.innerHTML = '<div class="empty-state" style="color:red;">Error loading deliverables</div>';
    });
}

function renderSubProjectComms(project) {
  if (!subChatBox) {
    console.error("subChatBox element not found!");
    return;
  }
  
  const projId = project.id;
  
  // Fetch messages from API
  fetch(`/api/projects/${projId}/messages`)
    .then(res => res.json())
    .then(data => {
      const messages = data.messages || [];
      
      subChatBox.innerHTML = messages.length
        ? messages
            .map(
              (m) => `
          <div class="chat-message">
            <div><strong>${m.from_role}</strong>: ${m.text}</div>
            <div class="chat-meta">${m.timestamp}</div>
          </div>
        `
            )
            .join("")
        : `<div class="empty-state">No messages yet. Send a message to RCE.</div>`;
      
      // Auto-scroll to bottom
      setTimeout(() => {
        subChatBox.scrollTop = subChatBox.scrollHeight;
      }, 100);
      
      // Mark messages as read
      fetch(`/api/projects/${projId}/messages/mark-read`, {
        method: 'PUT'
      });
    })
    .catch(err => {
      console.error('Error fetching messages:', err);
      subChatBox.innerHTML = '<div class="empty-state" style="color:red;">Error loading messages</div>';
    });
}

// Send message from subcontractor
if (subChatSend) {
  subChatSend.addEventListener("click", () => {
    if (!activeSubProjectId || !subChatInput.value.trim()) return;
    
    const projId = activeSubProjectId;
    const now = new Date();
    const timestamp = now.toISOString().slice(0, 16).replace("T", " ");
    const text = subChatInput.value.trim();
    
    // Save message to database
    fetch(`/api/projects/${projId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Subcontractor',
        text: text,
        timestamp: timestamp
      })
    })
    .then(res => res.json())
    .then(data => {
      console.log('Message sent:', data);
      subChatInput.value = "";
      
      const project = projects.find((p) => p.id === projId);
      if (project) {
        renderSubProjectComms(project);
        
        // If employee is viewing this project, update their view
        if (currentUserRole === 'employee' && activeEmpProjectId === projId) {
          renderEmpComms(project);
        }
      }
    })
    .catch(err => {
      console.error('Error sending message:', err);
      alert('Failed to send message. Please try again.');
    });
  });
}

if (subChatInput) {
  subChatInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (subChatSend) subChatSend.click();
    }
  });
}

let activeSubId = null;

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

// Tab switching for subcontractor view - ensure DOM is ready
function initSubcontractorTabs() {
  document.querySelectorAll("[data-sub-tab]").forEach((tabEl) => {
    tabEl.addEventListener("click", (e) => {
      e.preventDefault();
      const tabName = tabEl.dataset.subTab;
      console.log("Switching to tab:", tabName);
      
      // Remove active from all tabs
      document
        .querySelectorAll("[data-sub-tab]")
        .forEach((t) => t.classList.remove("active"));
      
      // Add active to clicked tab
      tabEl.classList.add("active");
      
      // Hide all panels
      document
        .querySelectorAll("[id^='sub-panel-']")
        .forEach((panel) => panel.classList.remove("active"));
      
      // Show selected panel
      const panel = document.getElementById(`sub-panel-${tabName}`);
      if (panel) {
        panel.classList.add("active");
        console.log("Activated panel:", `sub-panel-${tabName}`);
      } else {
        console.error("Panel not found:", `sub-panel-${tabName}`);
      }
    });
  });
}

// Initialize tabs when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSubcontractorTabs);
} else {
  initSubcontractorTabs();
}

// ===========================
// TASK CREATE & EDIT MODALS
// ===========================
let currentEditingTask = null;
let currentEditingProject = null;

function openTaskCreateModal(project) {
  // Create modal overlay
  const modalOverlay = document.createElement('div');
  modalOverlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:1001;';
  
  const modalBox = document.createElement('div');
  modalBox.style.cssText = 'background:white;padding:24px;border-radius:8px;max-width:600px;width:90%;max-height:90vh;overflow-y:auto;';
  
  // Build employee options
  let employeeOptions = '<option value="">Unassigned</option>';
  employees.forEach(emp => {
    employeeOptions += `<option value="${emp.id}">${emp.name}</option>`;
  });
  
  modalBox.innerHTML = `
    <h2 style="margin-top:0;">Create New Task</h2>
    <div style="display:flex;flex-direction:column;gap:16px;">
      <div>
        <label style="display:block;margin-bottom:4px;font-weight:500;">Task Title *</label>
        <input type="text" id="new-task-title" placeholder="e.g., Design homepage mockup" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
      </div>
      
      <div>
        <label style="display:block;margin-bottom:4px;font-weight:500;">Phase</label>
        <input type="text" id="new-task-phase" placeholder="e.g., Design Phase (leave blank for 'Unassigned')" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
      </div>
      
      <div>
        <label style="display:block;margin-bottom:4px;font-weight:500;">Assign To</label>
        <select id="new-task-assignee" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;">
          ${employeeOptions}
        </select>
      </div>
      
      <div>
        <label style="display:block;margin-bottom:4px;font-weight:500;">Due Date</label>
        <input type="date" id="new-task-due" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
      </div>
      
      <div>
        <label style="display:block;margin-bottom:4px;font-weight:500;">Estimated Hours</label>
        <input type="number" id="new-task-hours" placeholder="0" min="0" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
      </div>
      
      <div style="display:flex;gap:8px;margin-top:16px;">
        <button id="create-task-btn" style="flex:1;padding:10px;background:var(--primary);color:white;border:none;border-radius:4px;cursor:pointer;font-weight:500;">Create Task</button>
        <button id="cancel-task-btn" style="flex:1;padding:10px;background:#ccc;color:#333;border:none;border-radius:4px;cursor:pointer;font-weight:500;">Cancel</button>
      </div>
    </div>
  `;
  
  modalOverlay.appendChild(modalBox);
  document.body.appendChild(modalOverlay);
  
  const titleInput = modalBox.querySelector('#new-task-title');
  const phaseInput = modalBox.querySelector('#new-task-phase');
  const assigneeSelect = modalBox.querySelector('#new-task-assignee');
  const dueInput = modalBox.querySelector('#new-task-due');
  const hoursInput = modalBox.querySelector('#new-task-hours');
  const createBtn = modalBox.querySelector('#create-task-btn');
  const cancelBtn = modalBox.querySelector('#cancel-task-btn');
  
  const cleanup = () => {
    modalOverlay.remove();
  };
  
  cancelBtn.addEventListener('click', cleanup);
  
  createBtn.addEventListener('click', async () => {
    const title = titleInput.value.trim();
    if (!title) {
      alert('Please enter a task title');
      return;
    }
    
    const phase = phaseInput.value.trim() || 'Unassigned';
    const assigneeId = assigneeSelect.value || null;
    const dueDate = dueInput.value || null;
    const hours = parseInt(hoursInput.value) || 0;
    
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(project.id)}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          phase,
          assigneeId,
          dueDate,
          hours
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        // Add task to local project
        project.tasks.push(data.task);
        renderEmpTasks(project);
        renderEmpTracker(project);
        renderClientProgress(project);
        cleanup();
        alert('Task created successfully!');
      } else {
        alert('Error creating task: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      console.error('Error creating task:', err);
      alert('Failed to create task. Please try again.');
    }
  });
}

function openTaskEditModal(task, project) {
  const taskEditModal = document.getElementById("task-edit-modal");
  const taskEditTitle = document.getElementById("task-edit-title");
  const taskEditPhase = document.getElementById("task-edit-phase");
  const taskEditDue = document.getElementById("task-edit-due");
  const taskEditAssignee = document.getElementById("task-edit-assignee");
  const taskEditStatus = document.getElementById("task-edit-status");
  
  if (!taskEditModal) {
    console.error("Task edit modal not found");
    return;
  }
  
  currentEditingTask = task;
  currentEditingProject = project;
  
  // Populate form
  taskEditTitle.value = task.title || "";
  taskEditPhase.value = task.phase || "";
  taskEditDue.value = task.due || "";
  taskEditStatus.value = task.status || "not-started";
  
  // Populate assignee dropdown
  taskEditAssignee.innerHTML = "";
  const noneOpt = document.createElement("option");
  noneOpt.value = "";
  noneOpt.textContent = "Unassigned";
  taskEditAssignee.appendChild(noneOpt);
  
  (employees || []).forEach((emp) => {
    const opt = document.createElement("option");
    opt.value = emp.id;
    opt.textContent = emp.name;
    taskEditAssignee.appendChild(opt);
  });
  
  if (task.assigneeId) {
    taskEditAssignee.value = task.assigneeId;
  }
  
  taskEditModal.classList.remove("hidden");
}

function closeTaskEditModal() {
  const taskEditModal = document.getElementById("task-edit-modal");
  if (taskEditModal) {
    taskEditModal.classList.add("hidden");
  }
  currentEditingTask = null;
  currentEditingProject = null;
}

// Setup event listeners when DOM is ready
document.addEventListener("DOMContentLoaded", () => {
  const taskEditSave = document.getElementById("task-edit-save");
  const taskEditCancel = document.getElementById("task-edit-cancel");
  const taskEditModal = document.getElementById("task-edit-modal");

  if (taskEditSave) {
    taskEditSave.addEventListener("click", async () => {
      if (!currentEditingTask || !currentEditingProject) return;
      
      const taskEditTitle = document.getElementById("task-edit-title");
      const taskEditPhase = document.getElementById("task-edit-phase");
      const taskEditDue = document.getElementById("task-edit-due");
      const taskEditAssignee = document.getElementById("task-edit-assignee");
      const taskEditStatus = document.getElementById("task-edit-status");
      
      // Update task object
      currentEditingTask.title = taskEditTitle.value.trim();
      currentEditingTask.phase = taskEditPhase.value.trim() || "Unassigned";
      currentEditingTask.due = taskEditDue.value.trim();
      currentEditingTask.assigneeId = taskEditAssignee.value || null;
      currentEditingTask.status = taskEditStatus.value;
      
      // Re-render views
      renderEmpTasks(currentEditingProject);
      renderEmpTracker(currentEditingProject);
      renderClientProgress(currentEditingProject);
      renderTeamTasks();
      renderDashboard();
      
      // Close modal
      closeTaskEditModal();
      
      // Persist to backend
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(currentEditingProject.id)}/tasks/${currentEditingTask.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            title: currentEditingTask.title,
            phase: currentEditingTask.phase,
            dueDate: currentEditingTask.due,
            assigneeId: currentEditingTask.assigneeId,
            status: currentEditingTask.status
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          console.error('Failed to save task edit:', err);
          alert('Failed to save task changes');
        } else {
          console.log('Task updated successfully');
        }
      } catch (err) {
        console.error('Error saving task edit', err);
        alert('Error saving task changes');
      }
    });
  }

  if (taskEditCancel) {
    taskEditCancel.addEventListener("click", () => {
      closeTaskEditModal();
    });
  }

  if (taskEditModal) {
    const backdrop = taskEditModal.querySelector('.modal-backdrop');
    if (backdrop) {
      backdrop.addEventListener("click", () => {
        closeTaskEditModal();
      });
    }
  }
});

// ===========================
// EMPLOYEE CALENDAR MODAL
// ===========================

let currentCalendarEmployee = null;
let currentCalendarWeekStart = null;

function openEmployeeCalendar(employeeName) {
  currentCalendarEmployee = employeeName;
  
  // Set to current week by default
  const today = new Date();
  const dayOfWeek = today.getDay();
  const daysToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  currentCalendarWeekStart = new Date(today);
  currentCalendarWeekStart.setDate(today.getDate() + daysToMonday);
  currentCalendarWeekStart.setHours(0, 0, 0, 0);
  
  renderEmployeeCalendar();
  
  const modal = document.getElementById('employee-calendar-modal');
  if (modal) {
    modal.classList.remove('hidden');
  }
}

function closeEmployeeCalendar() {
  const modal = document.getElementById('employee-calendar-modal');
  if (modal) {
    modal.classList.add('hidden');
  }
  currentCalendarEmployee = null;
  currentCalendarWeekStart = null;
}

function previousWeek() {
  if (currentCalendarWeekStart) {
    currentCalendarWeekStart.setDate(currentCalendarWeekStart.getDate() - 7);
    renderEmployeeCalendar();
  }
}

function nextWeek() {
  if (currentCalendarWeekStart) {
    currentCalendarWeekStart.setDate(currentCalendarWeekStart.getDate() + 7);
    renderEmployeeCalendar();
  }
}

function renderEmployeeCalendar() {
  if (!currentCalendarEmployee || !currentCalendarWeekStart) return;
  
  // Update title
  const titleEl = document.getElementById('employee-calendar-title');
  const subtitleEl = document.getElementById('employee-calendar-subtitle');
  const weekTitleEl = document.getElementById('calendar-week-title');
  
  if (titleEl) titleEl.textContent = `${currentCalendarEmployee}'s Schedule`;
  
  // Format week range
  const weekEnd = new Date(currentCalendarWeekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekRange = `${currentCalendarWeekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} - ${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
  
  if (weekTitleEl) weekTitleEl.textContent = weekRange;
  if (subtitleEl) subtitleEl.textContent = `Week of ${currentCalendarWeekStart.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`;
  
  // Find employee by name (matching capacity tracking employee name)
  const employee = employees.find(e => e.name === currentCalendarEmployee);
  if (!employee) {
    // If not found, show message
    const gridEl = document.getElementById('employee-calendar-grid');
    if (gridEl) {
      gridEl.innerHTML = `<div style="padding:20px;text-align:center;color:var(--text-muted);">Employee "${currentCalendarEmployee}" not found in system.</div>`;
    }
    return;
  }
  
  // Get all tasks assigned to this employee from Team Tasks
  const employeeTasks = [];
  projects.forEach(project => {
    (project.tasks || []).forEach(task => {
      if (task.assigneeId === employee.id) {
        employeeTasks.push({
          ...task,
          projectName: project.title || project.name,
          projectId: project.id
        });
      }
    });
  });
  
  // Build calendar grid
  const gridEl = document.getElementById('employee-calendar-grid');
  if (!gridEl) return;
  
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  const hours = Array.from({ length: 9 }, (_, i) => i + 8); // 8 AM to 4 PM
  
  let html = '<table style="width:100%;border-collapse:collapse;background:white;font-size:0.85rem;">';
  
  // Header row with days
  html += '<thead><tr style="background:#e9ecef;">';
  html += '<th style="padding:8px;border:1px solid #dee2e6;text-align:center;width:80px;">Time</th>';
  days.forEach((day, idx) => {
    const date = new Date(currentCalendarWeekStart);
    date.setDate(date.getDate() + idx);
    html += `<th style="padding:8px;border:1px solid #dee2e6;text-align:center;">
      ${day}<br>
      <span style="font-weight:normal;font-size:0.8rem;color:var(--text-muted);">
        ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
      </span>
    </th>`;
  });
  html += '</tr></thead><tbody>';
  
  // Hour rows
  hours.forEach(hour => {
    html += '<tr>';
    html += `<td style="padding:8px;border:1px solid #dee2e6;text-align:center;font-weight:600;background:#f8f9fa;">
      ${hour}:00
    </td>`;
    
    // Each day column
    days.forEach((day, dayIdx) => {
      const cellDate = new Date(currentCalendarWeekStart);
      cellDate.setDate(cellDate.getDate() + dayIdx);
      
      // Find tasks for this day and hour
      const tasksForCell = employeeTasks.filter(task => {
        if (!task.due) return false;
        const dueDate = new Date(task.due);
        return dueDate.toDateString() === cellDate.toDateString();
      });
      
      let cellContent = '';
      if (tasksForCell.length > 0 && hour === 9) { // Show tasks at 9 AM slot for simplicity
        tasksForCell.forEach(task => {
          // Map task status from team tasks to colors
          const statusColors = {
            'complete': '#28a745',
            'started': '#ffc107',
            'not-started': '#6c757d',
            'pending': '#6c757d'
          };
          const statusLabels = {
            'complete': '✓ Complete',
            'started': '▶ Started',
            'not-started': '○ Not Started',
            'pending': '○ Pending'
          };
          const color = statusColors[task.status] || '#6c757d';
          const statusLabel = statusLabels[task.status] || task.status;
          
          cellContent += `
            <div style="background:${color};color:white;padding:6px;margin:2px 0;border-radius:4px;font-size:0.75rem;box-shadow:0 1px 3px rgba(0,0,0,0.2);">
              <div style="font-weight:600;margin-bottom:2px;">${task.title}</div>
              <div style="opacity:0.9;font-size:0.7rem;">${task.projectName}</div>
              <div style="opacity:0.85;font-size:0.7rem;margin-top:2px;">${statusLabel}</div>
            </div>
          `;
        });
      }
      
      html += `<td style="padding:4px;border:1px solid #dee2e6;vertical-align:top;min-height:60px;background:${cellContent ? '#f8f9fa' : 'white'};">
        ${cellContent}
      </td>`;
    });
    
    html += '</tr>';
  });
  
  html += '</tbody></table>';
  
  // Summary
  const totalHours = employeeTasks.reduce((sum, task) => sum + (task.hours || 8), 0);
  html += `
    <div style="margin-top:16px;padding:12px;background:#f8f9fa;border-radius:4px;">
      <strong>Summary:</strong> ${employeeTasks.length} task(s) assigned | ${totalHours} total hours
    </div>
  `;
  
  gridEl.innerHTML = html;
}

// Make functions global
window.openEmployeeCalendar = openEmployeeCalendar;
window.closeEmployeeCalendar = closeEmployeeCalendar;
window.previousWeek = previousWeek;
window.nextWeek = nextWeek;

// ===========================
// ADMIN VIEW LOGIC
// ===========================
function initAdminView() {
  const createBtn = document.getElementById('admin-create-user-btn');
  const usernameInput = document.getElementById('admin-username');
  const passwordInput = document.getElementById('admin-password');
  const fullNameInput = document.getElementById('admin-fullname');
  const emailInput = document.getElementById('admin-email');
  const roleSelect = document.getElementById('admin-role');
  const userIdInput = document.getElementById('admin-userid');
  
  if (!createBtn) return;
  
  // Load existing users
  loadAdminUsers();
  
  // Create user handler
  createBtn.addEventListener('click', async () => {
    const username = usernameInput.value.trim();
    const password = passwordInput.value.trim();
    const fullName = fullNameInput.value.trim();
    const email = emailInput.value.trim();
    const role = roleSelect.value;
    const userId = userIdInput.value.trim() || username;
    
    if (!username || !password || !role) {
      alert('Username, password, and role are required');
      return;
    }
    
    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          password,
          role,
          email,
          fullName,
          userId
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        alert(`User created successfully!\n\nUsername: ${data.user.username}\nRole: ${data.user.role}\nUser ID: ${data.user.user_id}`);
        // Clear form
        usernameInput.value = '';
        passwordInput.value = '';
        fullNameInput.value = '';
        emailInput.value = '';
        roleSelect.value = '';
        userIdInput.value = '';
        // Reload users table
        loadAdminUsers();
        
        // If a client or subcontractor was created, refresh bootstrap to update dropdowns
        if (data.user.role === 'client' || data.user.role === 'subcontractor') {
          console.log(`New ${data.user.role} created, refreshing data...`);
          // Refresh bootstrap data to get updated clients/subcontractors arrays
          fetch('/api/bootstrap')
            .then(res => res.json())
            .then(bootstrapData => {
              if (bootstrapData.clients) {
                clients = bootstrapData.clients;
                console.log('Clients list updated:', clients);
              }
              if (bootstrapData.subcontractors) {
                subcontractors = bootstrapData.subcontractors;
                console.log('Subcontractors list updated:', subcontractors);
              }
            })
            .catch(err => console.error('Error refreshing bootstrap:', err));
        }
      } else {
        alert('Error: ' + (data.error || 'Failed to create user'));
      }
    } catch (err) {
      console.error('Error creating user:', err);
      alert('Failed to create user. Please try again.');
    }
  });
}

async function loadAdminUsers() {
  const tbody = document.getElementById('admin-users-tbody');
  if (!tbody) return;
  
  try {
    const response = await fetch('/api/admin/users');
    const data = await response.json();
    
    tbody.innerHTML = '';
    
    if (data.users && data.users.length > 0) {
      data.users.forEach(user => {
        const row = document.createElement('tr');
        row.style.borderBottom = '1px solid #eee';
        
        const roleColor = {
          'admin': '#9c27b0',
          'employee': '#2196F3',
          'client': '#4CAF50',
          'subcontractor': '#FF9800'
        }[user.role] || '#666';
        
        row.innerHTML = `
          <td style="padding:12px;">${user.username}</td>
          <td style="padding:12px;">${user.full_name || '-'}</td>
          <td style="padding:12px;">${user.email || '-'}</td>
          <td style="padding:12px;">
            <span style="padding:4px 8px;border-radius:4px;font-size:0.85rem;font-weight:500;background:${roleColor};color:white;">
              ${user.role.toUpperCase()}
            </span>
          </td>
          <td style="padding:12px;">${user.user_id || '-'}</td>
          <td style="padding:12px;">
            <button class="edit-user-btn" data-user-id="${user.id}" style="padding:6px 12px;background:#2196F3;color:white;border:none;border-radius:4px;cursor:pointer;font-size:0.85rem;margin-right:8px;">Edit</button>
            ${user.role !== 'admin' ? `<button class="delete-user-btn" data-user-id="${user.id}" data-username="${user.username}" style="padding:6px 12px;background:#d9534f;color:white;border:none;border-radius:4px;cursor:pointer;font-size:0.85rem;">Delete</button>` : ''}
          </td>
        `;
        
        tbody.appendChild(row);
      });
      
      // Add edit handlers
      tbody.querySelectorAll('.edit-user-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const userId = btn.dataset.userId;
          const user = data.users.find(u => u.id == userId);
          if (user) {
            showEditUserModal(user);
          }
        });
      });
      
      // Add delete handlers
      tbody.querySelectorAll('.delete-user-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const userId = btn.dataset.userId;
          const username = btn.dataset.username;
          
          if (!confirm(`Are you sure you want to delete user "${username}"? This cannot be undone.`)) {
            return;
          }
          
          try {
            const response = await fetch(`/api/admin/users/${userId}`, {
              method: 'DELETE'
            });
            
            const data = await response.json();
            
            if (data.success) {
              alert(`User "${username}" deleted successfully`);
              loadAdminUsers();
            } else {
              alert('Error: ' + (data.error || 'Failed to delete user'));
            }
          } catch (err) {
            console.error('Error deleting user:', err);
            alert('Failed to delete user. Please try again.');
          }
        });
      });
    } else {
      tbody.innerHTML = '<tr><td colspan="6" style="padding:20px;text-align:center;color:#999;">No users found</td></tr>';
    }
  } catch (err) {
    console.error('Error loading users:', err);
    tbody.innerHTML = '<tr><td colspan="6" style="padding:20px;text-align:center;color:#d9534f;">Error loading users</td></tr>';
  }
}

function showEditUserModal(user) {
  const modalOverlay = document.createElement('div');
  modalOverlay.className = 'modal-overlay';
  modalOverlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000;';
  
  const modalBox = document.createElement('div');
  modalBox.style.cssText = 'background:white;padding:24px;border-radius:8px;max-width:500px;width:90%;max-height:90vh;overflow-y:auto;';
  
  modalBox.innerHTML = `
    <h2 style="margin-top:0;">Edit User: ${user.username}</h2>
    <div style="display:flex;flex-direction:column;gap:12px;">
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Username</label>
        <input type="text" id="edit-username" value="${user.username}" disabled style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;background:#f5f5f5;" />
        <small style="color:#999;">Username cannot be changed</small>
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">New Password (leave blank to keep current)</label>
        <input type="password" id="edit-password" placeholder="Enter new password" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Full Name</label>
        <input type="text" id="edit-fullname" value="${user.full_name || ''}" placeholder="Full Name" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Email</label>
        <input type="email" id="edit-email" value="${user.email || ''}" placeholder="email@example.com" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">Role</label>
        <select id="edit-role" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;">
          <option value="employee" ${user.role === 'employee' ? 'selected' : ''}>Employee</option>
          <option value="client" ${user.role === 'client' ? 'selected' : ''}>Client</option>
          <option value="subcontractor" ${user.role === 'subcontractor' ? 'selected' : ''}>Subcontractor</option>
          <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Administrator</option>
        </select>
      </div>
      <div>
        <label style="display:block;margin-bottom:4px;font-size:0.9rem;font-weight:500;">User ID</label>
        <input type="text" id="edit-userid" value="${user.user_id || ''}" placeholder="User ID" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;" />
        <small style="color:#999;font-size:0.75rem;">Used for linking to clients/subcontractors/employees</small>
      </div>
      <div style="display:flex;gap:8px;margin-top:16px;">
        <button id="modal-update-user" style="flex:1;padding:10px;background:var(--primary);color:white;border:none;border-radius:4px;cursor:pointer;font-weight:500;">Update User</button>
        <button id="modal-cancel-edit" style="flex:1;padding:10px;background:#ccc;color:#333;border:none;border-radius:4px;cursor:pointer;font-weight:500;">Cancel</button>
      </div>
    </div>
  `;
  
  modalOverlay.appendChild(modalBox);
  document.body.appendChild(modalOverlay);
  
  const passwordInput = modalBox.querySelector('#edit-password');
  const fullnameInput = modalBox.querySelector('#edit-fullname');
  const emailInput = modalBox.querySelector('#edit-email');
  const roleSelect = modalBox.querySelector('#edit-role');
  const useridInput = modalBox.querySelector('#edit-userid');
  const updateBtn = modalBox.querySelector('#modal-update-user');
  const cancelBtn = modalBox.querySelector('#modal-cancel-edit');
  
  const cleanup = () => {
    modalOverlay.remove();
  };
  
  cancelBtn.addEventListener('click', cleanup);
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) cleanup();
  });
  
  updateBtn.addEventListener('click', async () => {
    const updates = {
      fullName: fullnameInput.value.trim(),
      email: emailInput.value.trim(),
      role: roleSelect.value,
      userId: useridInput.value.trim()
    };
    
    const newPassword = passwordInput.value.trim();
    if (newPassword) {
      updates.password = newPassword;
    }
    
    updateBtn.disabled = true;
    updateBtn.textContent = 'Updating...';
    
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      
      const data = await response.json();
      
      if (data.success) {
        alert('User updated successfully');
        
        cleanup();
        loadAdminUsers();
      } else {
        alert('Error: ' + (data.error || 'Failed to update user'));
        updateBtn.disabled = false;
        updateBtn.textContent = 'Update User';
      }
    } catch (err) {
      console.error('Error updating user:', err);
      alert('Failed to update user. Please try again.');
      updateBtn.disabled = false;
      updateBtn.textContent = 'Update User';
    }
  });
}

// ===========================
// INIT
// ===========================
checkAuthAndInit();
