# OneDrive Sync Worker

Automated background service that syncs Excel reports from OneDrive to your RCE Portal application.

## Overview

This worker:
- 🔄 Monitors your OneDrive folder for Excel reports
- 📊 Parses Excel data automatically
- 🚀 Syncs data to your RCE Portal via API
- ⏰ Runs on a configurable schedule

## Setup Instructions

### 1. Azure AD App Registration

You need to register an application in Azure AD to access OneDrive:

1. Go to [Azure Portal](https://portal.azure.com)
2. Navigate to **Azure Active Directory** > **App registrations**
3. Click **New registration**
   - Name: `RCE OneDrive Sync`
   - Supported account types: Single tenant
   - Click **Register**

4. After registration:
   - Copy the **Application (client) ID**
   - Copy the **Directory (tenant) ID**

5. Create a **Client Secret**:
   - Go to **Certificates & secrets**
   - Click **New client secret**
   - Description: `OneDrive Sync Secret`
   - Expires: 24 months (or your preference)
   - Click **Add**
   - **Copy the secret value immediately** (you won't see it again)

6. Set **API Permissions**:
   - Go to **API permissions**
   - Click **Add a permission**
   - Select **Microsoft Graph**
   - Select **Application permissions**
   - Add these permissions:
     - `Files.Read.All`
     - `Files.ReadWrite.All` (if you want to move/delete files)
   - Click **Add permissions**
   - Click **Grant admin consent** (requires admin)

### 2. Install Dependencies

```bash
cd onedrive-sync
npm install
```

### 3. Configure Environment

Create a `.env` file (copy from `.env.example`):

```bash
cp .env.example .env
```

Edit `.env` with your values:

```env
# From Azure AD App Registration
AZURE_CLIENT_ID=your-application-id
AZURE_CLIENT_SECRET=your-client-secret
AZURE_TENANT_ID=your-tenant-id

# OneDrive folder containing reports
ONEDRIVE_FOLDER_PATH=/Reports

# Your RCE Portal API URL
API_BASE_URL=https://rce-opsgrid-production.up.railway.app

# Schedule (cron format)
SYNC_SCHEDULE=*/15 * * * *

# Optional: Move processed files
MOVE_PROCESSED_FILES=true
PROCESSED_FOLDER_PATH=/Reports/Processed
```

### 4. Prepare OneDrive Folder

1. Create a folder in your OneDrive: `/Reports`
2. (Optional) Create subfolder: `/Reports/Processed`
3. Upload your Excel reports to `/Reports`

## Excel Report Formats

### Tasks Report
Filename should contain "task" (e.g., `tasks-report.xlsx`, `weekly-tasks.xlsx`)

Required columns:
- `Project ID` or `ProjectID`
- `Task Title` or `Title`
- `Assigned To` or `Assignee`
- `Phase`
- `Status` (Complete/In Progress/Not Started)

Optional columns:
- `Description`
- `Due Date`
- `Hours` or `Estimated Hours`
- `Priority`

### Projects Report
Filename should contain "project" (e.g., `projects.xlsx`)

Required columns:
- `Project ID` or `ID`
- `Project Name` or `Name`

Optional columns:
- `Client` or `Client Name`
- `Project Manager` or `PM`
- `Status`
- `Start Date`
- `Department`

### Time Tracking Report
Filename should contain "time" or "hour" (e.g., `timesheet.xlsx`, `hours-report.xlsx`)

Required columns:
- `Project ID`
- `Employee` or `Name`
- `Date`
- `Hours`

Optional columns:
- `Phase`
- `Description` or `Notes`

## Running the Worker

### Local Development
```bash
npm run dev
```

### Production
```bash
npm start
```

### Schedule Options

Edit `SYNC_SCHEDULE` in `.env` (cron format):
- Every 15 minutes: `*/15 * * * *`
- Every hour: `0 * * * *`
- Every 6 hours: `0 */6 * * *`
- Daily at 6am: `0 6 * * *`
- Weekdays at 9am: `0 9 * * 1-5`

## Deployment Options

### Option 1: Railway (with main app)
Add to your main app's Railway service or create a separate service

### Option 2: Run on Your Computer
Keep it running on your local machine or server

### Option 3: Azure Functions
Convert to serverless Azure Function (timer trigger)

### Option 4: Separate Railway Service
Deploy as its own Railway service:

1. Create new Railway project
2. Add environment variables from `.env`
3. Deploy this folder
4. Set start command: `node sync.js`

## Customization

### Custom Report Parsers

Edit `excel-parser.js` to customize how reports are parsed:

```javascript
function parseTasksReport(data) {
  // Customize based on your Excel format
  const sheetName = Object.keys(data)[0];
  const rows = data[sheetName];
  
  return rows.map(row => ({
    projectId: row['Your Column Name'],
    // ... map your columns
  }));
}
```

### Custom Report Types

Add new report types in `excel-parser.js`:

```javascript
function detectReportType(fileName) {
  if (fileName.includes('custom')) return 'custom';
  // ... existing types
}
```

Then handle in `sync.js`:

```javascript
case 'custom':
  await processCustomReport(data);
  break;
```

## Monitoring

The worker logs all activity:
- ✅ Successful operations
- ⚠️ Warnings
- ❌ Errors
- ℹ️ Information

Watch the console for sync status.

## Troubleshooting

### Authentication Errors
- Verify Azure AD credentials in `.env`
- Check API permissions are granted
- Ensure admin consent is given

### Files Not Processing
- Check OneDrive folder path is correct
- Verify Excel files are in correct format
- Check file naming for auto-detection

### API Connection Errors
- Verify `API_BASE_URL` is correct
- Check API is running and accessible
- Test API health endpoint

## Security Notes

- ⚠️ Never commit `.env` file
- 🔒 Keep Azure credentials secure
- 🔑 Rotate secrets periodically
- 🛡️ Use least-privilege permissions

## Next Steps

1. Set up Azure AD app registration
2. Configure `.env` file
3. Upload test Excel report to OneDrive
4. Run worker locally to test
5. Deploy to production

## Support

For issues or questions:
- Check Excel column names match parser expectations
- Review console logs for detailed errors
- Verify OneDrive folder permissions
