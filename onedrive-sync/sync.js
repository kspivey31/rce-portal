const cron = require('node-cron');
require('dotenv').config();

const { getGraphClient, listFilesInFolder, downloadFile, moveFileToProcessed, deleteFile } = require('./onedrive-client');
const { parseExcelFile, detectReportType, parseTasksReport, parseProjectsReport, parseTimeTrackingReport, parseCapacityReport, extractWeekFromFilename } = require('./excel-parser');
const { syncTasks, syncProject, syncTimeEntries, syncCapacity, checkAPIHealth } = require('./api-client');

// Track processed files to avoid re-processing
const processedFiles = new Set();

/**
 * Main sync function - processes all Excel files in OneDrive folder
 */
async function syncFromOneDrive() {
  console.log('\n=================================');
  console.log('🔄 Starting OneDrive sync...');
  console.log('=================================');

  try {
    // Check API health first
    const apiHealthy = await checkAPIHealth();
    if (!apiHealthy) {
      console.error('❌ API is not accessible. Skipping sync.');
      return;
    }

    // Get Graph client
    const client = await getGraphClient();
    console.log('✓ Connected to Microsoft Graph');

    // List files in OneDrive folder
    const folderPath = process.env.ONEDRIVE_FOLDER_PATH || '/Reports';
    const files = await listFilesInFolder(client, folderPath);
    console.log(`✓ Found ${files.length} Excel file(s) in ${folderPath}`);

    if (files.length === 0) {
      console.log('ℹ No files to process');
      return;
    }

    // Process each file
    for (const file of files) {
      // Skip if already processed in this session
      if (processedFiles.has(file.id)) {
        console.log(`⏭ Skipping already processed: ${file.name}`);
        continue;
      }

      console.log(`\n📄 Processing: ${file.name}`);

      try {
        // Download file
        const fileBuffer = await downloadFile(client, file.id);
        console.log('  ✓ Downloaded');

        // Parse Excel
        const data = parseExcelFile(fileBuffer);
        console.log('  ✓ Parsed Excel data');

        // Detect report type and process
        const reportType = detectReportType(file.name);
        console.log(`  ℹ Report type: ${reportType}`);

        await processReport(reportType, data, file.name);

        // Mark as processed
        processedFiles.add(file.id);

        // Move or delete file if configured
        if (process.env.MOVE_PROCESSED_FILES === 'true') {
          await moveFileToProcessed(client, file.id, file.name);
        } else if (process.env.DELETE_AFTER_PROCESSING === 'true') {
          await deleteFile(client, file.id, file.name);
        }

        console.log(`  ✅ Successfully processed: ${file.name}`);

      } catch (error) {
        console.error(`  ❌ Error processing ${file.name}:`, error.message);
        // Continue with next file
      }
    }

    console.log('\n=================================');
    console.log('✅ Sync completed');
    console.log('=================================\n');

  } catch (error) {
    console.error('❌ Sync failed:', error.message);
    console.error(error.stack);
  }
}

/**
 * Process parsed data based on report type
 */
async function processReport(reportType, data, fileName) {
  switch (reportType) {
    case 'tasks':
      const tasks = parseTasksReport(data);
      console.log(`  ℹ Found ${tasks.length} tasks`);
      
      // Group tasks by project
      const tasksByProject = tasks.reduce((acc, task) => {
        if (!acc[task.projectId]) acc[task.projectId] = [];
        acc[task.projectId].push(task);
        return acc;
      }, {});

      // Sync each project's tasks
      for (const [projectId, projectTasks] of Object.entries(tasksByProject)) {
        await syncTasks(projectId, projectTasks);
      }
      break;

    case 'projects':
      const projects = parseProjectsReport(data);
      console.log(`  ℹ Found ${projects.length} projects`);
      
      for (const project of projects) {
        await syncProject(project);
      }
      break;

    case 'time':
      const timeEntries = parseTimeTrackingReport(data);
      console.log(`  ℹ Found ${timeEntries.length} time entries`);
      await syncTimeEntries(timeEntries);
      break;

    case 'capacity':
      const weekOf = extractWeekFromFilename(fileName);
      const capacityData = parseCapacityReport(data);
      console.log(`  ℹ Found ${capacityData.length} employee capacity records`);
      await syncCapacity(capacityData, weekOf);
      break;

    case 'unknown':
    default:
      console.log(`  ⚠ Unknown report type. Skipping processing.`);
      console.log(`  ℹ Tip: Rename file to include 'task', 'project', or 'time' for auto-detection`);
      break;
  }
}

/**
 * Start the sync worker
 */
function startWorker() {
  console.log('🚀 OneDrive Sync Worker Started');
  console.log('================================');
  console.log(`API: ${process.env.API_BASE_URL}`);
  console.log(`OneDrive Folder: ${process.env.ONEDRIVE_FOLDER_PATH || '/Reports'}`);
  console.log(`Schedule: ${process.env.SYNC_SCHEDULE || '*/15 * * * *'}`);
  console.log('================================\n');

  // Run immediately on start
  console.log('Running initial sync...');
  syncFromOneDrive();

  // Schedule recurring syncs
  const schedule = process.env.SYNC_SCHEDULE || '*/15 * * * *'; // Default: every 15 minutes
  
  cron.schedule(schedule, () => {
    syncFromOneDrive();
  });

  console.log(`\n✓ Scheduled sync every: ${schedule}`);
  console.log('Worker is running. Press Ctrl+C to stop.\n');
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\n👋 Shutting down OneDrive Sync Worker...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n\n👋 Shutting down OneDrive Sync Worker...');
  process.exit(0);
});

// Start the worker
if (require.main === module) {
  startWorker();
}

module.exports = { syncFromOneDrive, processReport };
