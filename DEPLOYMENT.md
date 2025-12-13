# Railway Deployment Guide

## Prerequisites
- Railway account (sign up at https://railway.app)
- Railway CLI installed (optional, but recommended)

## Quick Deploy Steps

### Option 1: Deploy via Railway Dashboard (Easiest)

1. **Go to Railway Dashboard**
   - Visit https://railway.app and sign in
   - Click "New Project" → "Deploy from GitHub repo"

2. **Connect Repository**
   - Select your `rce-opsgrid` repository
   - Railway will auto-detect your Node.js app

3. **Configure Environment Variables**
   Add these variables in Railway Dashboard → Variables:
   ```
   DB_HOST=kelsey-portal-db.cz4im8ikc9n0.us-east-2.rds.amazonaws.com
   DB_PORT=5432
   DB_NAME=portalapp
   DB_USER=kelseyadmin
   DB_PASSWORD=GoBills1204!
   DB_SSL=true
   NODE_ENV=production
   SESSION_SECRET=your-secure-session-secret-here
   ```

4. **Deploy**
   - Railway will automatically build and deploy
   - Your app will be available at a Railway-provided URL

### Option 2: Deploy via Railway CLI

1. **Install Railway CLI**
   ```bash
   npm install -g @railway/cli
   # or
   brew install railway
   ```

2. **Login to Railway**
   ```bash
   railway login
   ```

3. **Initialize Project**
   ```bash
   railway init
   ```

4. **Link to Project** (if already created in dashboard)
   ```bash
   railway link
   ```

5. **Set Environment Variables**
   ```bash
   railway variables set DB_HOST=kelsey-portal-db.cz4im8ikc9n0.us-east-2.rds.amazonaws.com
   railway variables set DB_PORT=5432
   railway variables set DB_NAME=portalapp
   railway variables set DB_USER=kelseyadmin
   railway variables set DB_PASSWORD=GoBills1204!
   railway variables set DB_SSL=true
   railway variables set NODE_ENV=production
   railway variables set SESSION_SECRET=$(openssl rand -base64 32)
   ```

6. **Deploy**
   ```bash
   railway up
   ```

## Important Notes

### Database Configuration
- ✅ Your AWS RDS PostgreSQL database is already configured
- ✅ SSL is enabled for secure connections
- ⚠️ Ensure your AWS RDS security group allows inbound connections from Railway
  - Add Railway's IP ranges to your RDS security group
  - Or allow connections from `0.0.0.0/0` (less secure but simpler)

### Security
- Never commit `.env` file to git (already in `.gitignore`)
- Generate a strong `SESSION_SECRET` for production
- Use Railway's environment variables feature

### Post-Deployment
1. Check logs: `railway logs` or in the Railway dashboard
2. Your app will be available at: `https://your-app-name.up.railway.app`
3. Test database connectivity and login functionality

## Troubleshooting

### Database Connection Issues
If you see database connection errors:
1. Check AWS RDS security group settings
2. Verify environment variables are set correctly
3. Check Railway logs: `railway logs`

### Getting Railway IPs for AWS Security Group
Railway uses dynamic IPs, so you may need to:
- Allow all IPs temporarily: `0.0.0.0/0` in your RDS security group
- Or use a VPC peering solution for better security

## Useful Commands
```bash
railway logs           # View application logs
railway status         # Check deployment status
railway open           # Open deployed app in browser
railway variables      # List environment variables
railway run node init-db.js  # Run database initialization
```
