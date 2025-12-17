-- Seed script for RCE Portal database
-- This populates initial data for testing

-- Clear existing data (if any)
DELETE FROM user_credentials;
DELETE FROM comments;
DELETE FROM document_sections;
DELETE FROM documents;
DELETE FROM subcontractor_deliverables;
DELETE FROM tasks;
DELETE FROM projects;
DELETE FROM subcontractors;
DELETE FROM clients;
DELETE FROM employees;

-- Insert Employees
INSERT INTO employees (id, name) VALUES
  ('brian', 'Brian Hunt'),
  ('kelsey', 'Kelsey Spivey'),
  ('jv', 'JV');

-- Insert Clients
INSERT INTO clients (id, name) VALUES
  ('oakridge', 'Oakridge Development, LLC'),
  ('survco', 'Survco, Inc.'),
  ('joshuaallen', 'Joshua Allen');

-- Insert Subcontractors
INSERT INTO subcontractors (id, name) VALUES
  ('survco', 'Survco, Inc.'),
  ('subcontractor2', 'Subcontractor Two');

-- Insert Projects
INSERT INTO projects (id, name, client_id, status) VALUES
  ('25143', 'Project Alpha', 'oakridge', 'active'),
  ('25088', 'Project Beta', 'survco', 'active'),
  ('proj-003', 'Project Gamma', 'oakridge', 'active'),
  ('proj-004', 'Project Delta', 'survco', 'active');

-- Insert Tasks (Phases)
INSERT INTO tasks (project_id, title, phase, status, assignee_id, due_date) VALUES
  ('25143', 'Design Phase', 'Design', 'in-progress', 'brian', '2025-12-20'),
  ('25143', 'Development', 'Development', 'not-started', 'kelsey', '2026-01-15'),
  ('25088', 'Planning', 'Planning', 'completed', 'jv', '2025-12-10'),
  ('25088', 'Execution', 'Execution', 'in-progress', 'brian', '2025-12-25');

-- Insert User Credentials
INSERT INTO user_credentials (email, password, user_type, user_id) VALUES
  ('employee@rce.com', 'emp123', 'employee', 'brian'),
  ('oakridge.client@example.com', 'client123', 'client', 'oakridge'),
  ('survco.client@example.com', 'client123', 'client', 'survco'),
  ('joshuaallen@example.com', 'client123', 'client', 'joshuaallen'),
  ('survco@example.com', 'sub123', 'subcontractor', 'survco');

-- Insert Subcontractor Deliverables
INSERT INTO subcontractor_deliverables (id, subcontractor_id, project_id, project_name, title, requested_date, due_date, status, progress_percent) VALUES
  ('deliv-1', 'survco', '25143', 'Project Alpha', 'Survey Report', '2025-12-01', '2025-12-15', 'in-progress', 50),
  ('deliv-2', 'survco', '25088', 'Project Beta', 'Site Plan', '2025-12-05', '2025-12-20', 'not-started', 0),
  ('deliv-3', 'survco', '25088', 'Project Beta', 'As-Built Documentation', '2025-12-10', '2025-12-30', 'not-started', 0);

-- Insert admin user if not exists (bcrypt hash for 'admin123')
INSERT INTO users (username, password_hash, role, user_id, full_name, is_active)
VALUES (
  'admin',
  '$2b$12$JU.oY4tI0mvAaULmwMNIvuERHOD7gwrQAvEjstdX0z.OxzRBhn5hq',
  'admin',
  'admin',
  'Administrator',
  true
)
ON CONFLICT (username) DO NOTHING;

-- Display confirmation
SELECT 'Database seeded successfully!' as message;
SELECT COUNT(*) as employee_count FROM employees;
SELECT COUNT(*) as client_count FROM clients;
SELECT COUNT(*) as subcontractor_count FROM subcontractors;
SELECT COUNT(*) as project_count FROM projects;
SELECT COUNT(*) as credential_count FROM user_credentials;
