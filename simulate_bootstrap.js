const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const indexPath = path.join(__dirname, 'public', 'index.html');
const appJsPath = path.join(__dirname, 'public', 'app.js');

const indexHtml = fs.readFileSync(indexPath, 'utf8');
const appJs = fs.readFileSync(appJsPath, 'utf8');

function makeBootstrapResponse(role) {
  // Minimal realistic bootstrap payloads for each role
  const base = {
    role,
    employees: [
      { id: 'e1', name: 'Sarah Johnson' },
      { id: 'e2', name: 'Mike Chen' },
      { id: 'e3', name: 'Emily Rodriguez' },
      { id: 'e4', name: 'David Kim' },
    ],
    clients: [
      { id: 'c1', name: 'ACME Corp' },
      { id: 'c2', name: 'TechStart Inc' },
    ],
    subcontractors: [{ id: 's1', name: 'SubCo' }],
    projects: [
      {
        id: 'P-100',
        title: 'Website Redesign',
        clientId: 'c1',
        clientName: 'ACME Corp',
        pmName: 'Pat Manager',
        status: 'active',
        startDate: '2025-12-01',
        endDate: '2026-02-28',
        billing: { contractTotal: 50000, phases: [{ name: 'Discovery', budget: 10000, usedDollars: 2000 }] },
        retainers: [{ label: 'Initial', amount: 5000, paid: false }],
        phases: [
          { 
            title: 'Discovery & Planning', 
            progressStatus: 'started', 
            tasksComplete: 2, 
            totalTasks: 5,
            startDate: '2025-12-01',
            endDate: '2025-12-20'
          },
          { 
            title: 'Design Phase', 
            progressStatus: 'pending', 
            tasksComplete: 0, 
            totalTasks: 8,
            startDate: '2025-12-21',
            endDate: '2026-01-15'
          },
          { 
            title: 'Development', 
            progressStatus: 'pending', 
            tasksComplete: 0, 
            totalTasks: 12,
            startDate: '2026-01-16',
            endDate: '2026-02-28'
          },
        ],
        tasks: [
          { id: 1, title: 'Client Kickoff Meeting', phase: 'Discovery & Planning', status: 'complete', assigneeId: 'e1', hours: 4, comments: [] },
          { id: 2, title: 'Requirements Gathering', phase: 'Discovery & Planning', status: 'started', assigneeId: 'e1', hours: 12, comments: [] },
          { id: 3, title: 'Technical Architecture', phase: 'Discovery & Planning', status: 'started', assigneeId: 'e2', hours: 16, comments: [] },
          { id: 4, title: 'Wireframe Homepage', phase: 'Design Phase', status: 'pending', assigneeId: 'e3', hours: 8, comments: [] },
          { id: 5, title: 'UI Component Library', phase: 'Design Phase', status: 'pending', assigneeId: 'e3', hours: 20, comments: [] },
        ],
        chats: { client: [], subcontractor: [] }
      },
      {
        id: 'P-101',
        title: 'Mobile App Development',
        clientId: 'c2',
        clientName: 'TechStart Inc',
        pmName: 'Alex Manager',
        status: 'active',
        startDate: '2025-11-15',
        endDate: '2026-03-30',
        billing: { contractTotal: 80000, phases: [] },
        retainers: [],
        phases: [
          { 
            title: 'MVP Development', 
            progressStatus: 'started', 
            tasksComplete: 5, 
            totalTasks: 10,
            startDate: '2025-11-15',
            endDate: '2026-01-30'
          },
          { 
            title: 'Testing & QA', 
            progressStatus: 'pending', 
            tasksComplete: 0, 
            totalTasks: 6,
            startDate: '2026-02-01',
            endDate: '2026-02-28'
          },
          { 
            title: 'Launch & Support', 
            progressStatus: 'pending', 
            tasksComplete: 0, 
            totalTasks: 4,
            startDate: '2026-03-01',
            endDate: '2026-03-30'
          },
        ],
        tasks: [
          { id: 6, title: 'API Integration', phase: 'MVP Development', status: 'started', assigneeId: 'e2', hours: 24, comments: [] },
          { id: 7, title: 'User Authentication', phase: 'MVP Development', status: 'started', assigneeId: 'e4', hours: 16, comments: [] },
          { id: 8, title: 'Dashboard UI', phase: 'MVP Development', status: 'started', assigneeId: 'e3', hours: 20, comments: [] },
          { id: 9, title: 'Push Notifications', phase: 'MVP Development', status: 'pending', assigneeId: 'e4', hours: 12, comments: [] },
        ],
        chats: { client: [], subcontractor: [] }
      },
      {
        id: 'P-102',
        title: 'E-commerce Platform',
        clientId: 'c1',
        clientName: 'ACME Corp',
        pmName: 'Pat Manager',
        status: 'active',
        startDate: '2025-12-15',
        endDate: '2026-04-15',
        billing: { contractTotal: 120000, phases: [] },
        retainers: [],
        phases: [
          { 
            title: 'Platform Setup', 
            progressStatus: 'pending', 
            tasksComplete: 0, 
            totalTasks: 8,
            startDate: '2025-12-15',
            endDate: '2026-01-15'
          },
          { 
            title: 'Feature Development', 
            progressStatus: 'pending', 
            tasksComplete: 0, 
            totalTasks: 15,
            startDate: '2026-01-16',
            endDate: '2026-03-31'
          },
          { 
            title: 'Go-Live', 
            progressStatus: 'pending', 
            tasksComplete: 0, 
            totalTasks: 5,
            startDate: '2026-04-01',
            endDate: '2026-04-15'
          },
        ],
        tasks: [
          { id: 10, title: 'Database Design', phase: 'Platform Setup', status: 'pending', assigneeId: 'e2', hours: 16, comments: [] },
          { id: 11, title: 'Payment Gateway Setup', phase: 'Platform Setup', status: 'pending', assigneeId: 'e4', hours: 20, comments: [] },
        ],
        chats: { client: [], subcontractor: [] }
      }
    ],
    subcontractorDeliverables: [
      {
        id: 'd1',
        subcontractorId: 's1',
        title: 'Design Mockups',
        projectId: 'P-100',
        projectName: 'Website Redesign',
        requestedDate: '2025-09-01',
        dueDate: '2025-09-10',
        status: 'in-progress',
        progressPercent: 40,
        chats: [],
      },
    ],
  };

  // Trim or adjust fields per role if desired (not strictly necessary)
  return base;
}

async function runRoleTest(role) {
  return new Promise((resolve) => {
    const dom = new JSDOM(indexHtml, {
      runScripts: 'dangerously',
      resources: 'usable',
      url: 'http://localhost/',
      beforeParse(window) {
        // Provide a global console that forwards to Node console
        window.console = console;

        // Stub fetch to respond to /api/me and /api/bootstrap
        window.fetch = async (url) => {
          if (url === '/api/me') {
            return {
              ok: true,
              json: async () => ({ user: { email: `${role}@example.com` } }),
            };
          }
          if (url === '/api/bootstrap') {
            const payload = makeBootstrapResponse(role);
            return {
              ok: true,
              json: async () => payload,
            };
          }
          return { ok: false, json: async () => ({}) };
        };

        // Provide minimal globals that front-end expects
        window.localStorage = {};
      },
    });

    // Because index.html includes <script src="app.js"></script>, JSDOM will try to load it
    // but to avoid timing issues we explicitly inject the app.js content after setting up fetch.
    const scriptEl = dom.window.document.createElement('script');
    scriptEl.textContent = appJs;
    dom.window.document.body.appendChild(scriptEl);

    // Give scripts a moment to run and render
    setTimeout(() => {
      const out = { role };

      // Check client view elements
      const clientCountEl = dom.window.document.getElementById('client-project-count');
      const clientList = dom.window.document.getElementById('client-project-list');
      out.clientProjectCount = clientCountEl ? clientCountEl.textContent : null;
      out.clientProjectItems = clientList ? clientList.querySelectorAll('.project-item').length : 0;

      // Check subcontractor view elements
      const subCountEl = dom.window.document.getElementById('sub-deliverable-count');
      const subList = dom.window.document.getElementById('sub-deliverable-list');
      out.subDeliverableCount = subCountEl ? subCountEl.textContent : null;
      out.subDeliverableItems = subList ? subList.querySelectorAll('.project-item').length : 0;

      // Check employee list
      const empCountEl = dom.window.document.getElementById('emp-project-count');
      const empList = dom.window.document.getElementById('emp-project-list');
      out.empProjectCount = empCountEl ? empCountEl.textContent : null;
      out.empProjectItems = empList ? empList.querySelectorAll('.project-item').length : 0;

      resolve(out);
    }, 400);
  });
}

(async () => {
  const roles = ['employee', 'client', 'subcontractor'];
  for (const role of roles) {
    try {
      const res = await runRoleTest(role);
      console.log('\n=== Role:', role, '===');
      console.log('Employee list count text:', res.empProjectCount);
      console.log('Employee .project-item count:', res.empProjectItems);
      console.log('Client list count text:', res.clientProjectCount);
      console.log('Client .project-item count:', res.clientProjectItems);
      console.log('Subcontractor list count text:', res.subDeliverableCount);
      console.log('Subcontractor .project-item count:', res.subDeliverableItems);
    } catch (err) {
      console.error('Error running test for role', role, err);
    }
  }
  console.log('\nsimulate_bootstrap.js finished.');
})();
