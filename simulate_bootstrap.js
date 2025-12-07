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
      { id: 'e1', name: 'Alice Project' },
      { id: 'e2', name: 'Bob Builder' },
    ],
    clients: [{ id: 'c1', name: 'ACME Corp' }],
    subcontractors: [{ id: 's1', name: 'SubCo' }],
    projects: [
      {
        id: 'P-100',
        name: 'Website Redesign',
        clientId: 'c1',
        clientName: 'ACME Corp',
        pmName: 'Pat Manager',
        startDate: '2025-08-01',
        billing: { contractTotal: 50000, phases: [{ name: 'Discovery', budget: 10000, usedDollars: 2000 }] },
        retainers: [{ label: 'Initial', amount: 5000, paid: false }],
        tasks: [
          { id: 1, title: 'Kickoff', phase: 'Discovery', status: 'started', comments: [] },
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
