-- Project Team join table (many-to-many: projects <-> users)
CREATE TABLE IF NOT EXISTS project_team (
  id SERIAL PRIMARY KEY,
  project_id VARCHAR(50) REFERENCES projects(id) ON DELETE CASCADE,
  user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
  role_on_project VARCHAR(50)
);
-- RCE Portal Database Schema
-- Run this file to initialize the database

-- Employees table
CREATE TABLE IF NOT EXISTS employees (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Clients table
CREATE TABLE IF NOT EXISTS clients (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Subcontractors table
CREATE TABLE IF NOT EXISTS subcontractors (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Projects table
CREATE TABLE IF NOT EXISTS projects (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  client_id VARCHAR(50) REFERENCES clients(id),
  status VARCHAR(50) DEFAULT 'active',
  pm_user_id VARCHAR(50) REFERENCES users(user_id),
  start_date DATE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tasks (Phases) table
CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  project_id VARCHAR(50) REFERENCES projects(id),
  title VARCHAR(255) NOT NULL,
  phase VARCHAR(255),
  status VARCHAR(50) DEFAULT 'not-started',
  assignee_id VARCHAR(50) REFERENCES employees(id),
  due_date DATE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Subcontractor Deliverables table
CREATE TABLE IF NOT EXISTS subcontractor_deliverables (
  id VARCHAR(100) PRIMARY KEY,
  subcontractor_id VARCHAR(50) REFERENCES subcontractors(id),
  project_id VARCHAR(50),
  project_name VARCHAR(255),
  title VARCHAR(255) NOT NULL,
  requested_date DATE,
  due_date DATE,
  status VARCHAR(50) DEFAULT 'not-started',
  progress_percent INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Documents table
CREATE TABLE IF NOT EXISTS documents (
  id VARCHAR(100) PRIMARY KEY,
  project_id VARCHAR(50) REFERENCES projects(id),
  title VARCHAR(255) NOT NULL,
  type VARCHAR(50),
  file_data BYTEA,
  file_name VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Document Sections table
CREATE TABLE IF NOT EXISTS document_sections (
  id VARCHAR(100) PRIMARY KEY,
  document_id VARCHAR(100) REFERENCES documents(id),
  section_name VARCHAR(255),
  content TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comments table
CREATE TABLE IF NOT EXISTS comments (
  id VARCHAR(100) PRIMARY KEY,
  task_id INT REFERENCES tasks(id),
  author_id VARCHAR(50) REFERENCES employees(id),
  content TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User Credentials table
CREATE TABLE IF NOT EXISTS user_credentials (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  user_type VARCHAR(50), -- 'employee', 'client', 'subcontractor'
  user_id VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_projects_client_id ON projects(client_id);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee_id ON tasks(assignee_id);
CREATE INDEX IF NOT EXISTS idx_deliverables_subcontractor ON subcontractor_deliverables(subcontractor_id);
CREATE INDEX IF NOT EXISTS idx_documents_project_id ON documents(project_id);
CREATE INDEX IF NOT EXISTS idx_user_credentials_email ON user_credentials(email);
