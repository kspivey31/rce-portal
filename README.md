# RCE OpsGrid

A comprehensive project management portal for RCE with role-based access for employees, clients, and subcontractors.

## Features

- **Employee View**: Manage proposals, projects, tasks, billing, and communications
- **Client View**: View project status, billing, and communicate with team
- **Subcontractor View**: Manage deliverables and progress updates
- **Real-time Notifications**: Browser and sound notifications for new messages
- **Document Management**: Upload and manage proposal documents
- **Task Management**: Kanban-style task boards with drag-and-drop
- **Billing Tracking**: Monitor retainers and project budgets

## Tech Stack

- **Backend**: Node.js with Express
- **Database**: PostgreSQL
- **Frontend**: Vanilla JavaScript
- **Styling**: Custom CSS with responsive design

## Deployment

Deployed on Render: [Your URL will appear here]

## Environment Variables

Required environment variables:
- `DATABASE_URL`: PostgreSQL connection string
- `SESSION_SECRET`: Secret key for session encryption
- `PORT`: Server port (default: 3000)

## Local Development

```bash
npm install
npm start
```

Visit `http://localhost:3000`

## Test Accounts

- Employee: `employee@rce.com` / `employee123`
- Client: `oakridge.client@example.com` / `client123`
- Subcontractor: `survco@example.com` / `sub123`
