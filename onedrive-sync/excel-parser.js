const XLSX = require('xlsx');

/**
 * Parse Excel file buffer into JSON data
 */
function parseExcelFile(fileBuffer) {
  try {
    const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
    const result = {};

    workbook.SheetNames.forEach(sheetName => {
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
        header: 1, // Return as array of arrays to preserve structure
        raw: false,
        defval: ''
      });

      result[sheetName] = jsonData;
    });

    return result;
  } catch (error) {
    console.error('Error parsing Excel file:', error.message);
    throw error;
  }
}

/**
 * Parse Billable Time report for capacity tracking
 * Reads from "Employee Project Utilization" sheet
 * Looks for rows with "Totals" in Column A
 * Reads Billable (Column C) and Non-Bill (Column D)
 */
function parseCapacityReport(data) {
  try {
    // Find the Employee Project Utilization sheet
    const sheetName = Object.keys(data).find(name => 
      name.toLowerCase().includes('employee') && name.toLowerCase().includes('utilization')
    ) || Object.keys(data)[0];

    const rows = data[sheetName];
    const capacityData = [];

    console.log(`  ℹ Processing sheet: ${sheetName}`);

    // Iterate through rows to find ones with "Totals" in Column A
    rows.forEach((row, index) => {
      const nameCell = row[0]; // Column A
      const billableHours = parseFloat(row[2]) || 0; // Column C
      const nonBillHours = parseFloat(row[3]) || 0; // Column D

      // Check if this row has "Totals" in the name
      if (nameCell && typeof nameCell === 'string' && nameCell.toLowerCase().includes('totals')) {
        // Extract employee name (remove "Totals" suffix)
        let employeeName = nameCell.replace(/totals/gi, '').trim();
        
        // Remove common suffixes like ":" or "-"
        employeeName = employeeName.replace(/[:\-]+$/, '').trim();

        const totalHours = billableHours + nonBillHours;

        capacityData.push({
          employeeName: employeeName,
          totalHours: totalHours,
          billableHours: billableHours,
          nonBillableHours: nonBillHours,
          weekOf: extractWeekFromFilename() // Will be set when processing
        });

        console.log(`  ✓ Found: ${employeeName} - Total: ${totalHours}hrs (Billable: ${billableHours}, Non-Bill: ${nonBillHours})`);
      }
    });

    return capacityData;
  } catch (error) {
    console.error('Error parsing capacity report:', error.message);
    return [];
  }
}

/**
 * Legacy parsers for other report types
 */
function parseTasksReport(data) {
  const sheetName = Object.keys(data)[0];
  const worksheet = XLSX.utils.sheet_to_json(data[sheetName]);

  const tasks = worksheet.map(row => ({
    projectId: row['Project ID'] || row['ProjectID'],
    title: row['Task Title'] || row['Title'],
    description: row['Description'] || '',
    assignee: row['Assigned To'] || row['Assignee'],
    assigneeId: extractEmployeeId(row['Assigned To'] || row['Assignee']),
    phase: row['Phase'] || 'General',
    status: normalizeStatus(row['Status']),
    due: row['Due Date'] || row['DueDate'],
    hours: parseFloat(row['Hours'] || row['Estimated Hours'] || 8),
    priority: row['Priority'] || 'medium',
  }));

  return tasks.filter(task => task.projectId && task.title);
}

function parseProjectsReport(data) {
  const sheetName = Object.keys(data)[0];
  const worksheet = XLSX.utils.sheet_to_json(data[sheetName]);

  const projects = worksheet.map(row => ({
    id: row['Project ID'] || row['ID'],
    name: row['Project Name'] || row['Name'],
    clientName: row['Client'] || row['Client Name'],
    pmName: row['Project Manager'] || row['PM'],
    status: normalizeProjectStatus(row['Status']),
    startDate: row['Start Date'] || row['StartDate'],
    department: row['Department'] || 'Civil',
  }));

  return projects.filter(project => project.id && project.name);
}

function parseTimeTrackingReport(data) {
  const sheetName = Object.keys(data)[0];
  const worksheet = XLSX.utils.sheet_to_json(data[sheetName]);

  const timeEntries = worksheet.map(row => ({
    projectId: row['Project ID'] || row['ProjectID'],
    employeeId: extractEmployeeId(row['Employee'] || row['Name']),
    employeeName: row['Employee'] || row['Name'],
    date: row['Date'],
    hours: parseFloat(row['Hours'] || 0),
    phase: row['Phase'] || 'General',
    description: row['Description'] || row['Notes'] || '',
  }));

  return timeEntries.filter(entry => entry.projectId && entry.hours > 0);
}

/**
 * Helper: Extract employee ID from name
 */
function extractEmployeeId(employeeName) {
  if (!employeeName) return null;
  
  const name = employeeName.toLowerCase().trim();
  
  if (name.includes('brian')) return 'brian';
  if (name.includes('kelsey')) return 'kelsey';
  if (name.includes('jv')) return 'jv';
  
  return name.split(' ')[0];
}

/**
 * Helper: Normalize task status
 */
function normalizeStatus(status) {
  if (!status) return 'pending';
  
  const s = status.toLowerCase();
  if (s.includes('complete') || s.includes('done')) return 'complete';
  if (s.includes('progress') || s.includes('started') || s.includes('working')) return 'started';
  return 'pending';
}

/**
 * Helper: Normalize project status
 */
function normalizeProjectStatus(status) {
  if (!status) return 'active';
  
  const s = status.toLowerCase();
  if (s.includes('active') || s.includes('ongoing')) return 'active';
  if (s.includes('complete') || s.includes('done')) return 'completed';
  if (s.includes('hold') || s.includes('pause')) return 'on-hold';
  if (s.includes('cancel')) return 'cancelled';
  return 'active';
}

/**
 * Detect report type from filename
 */
function detectReportType(fileName) {
  const name = fileName.toLowerCase();
  
  if (name.includes('billable time') || name.includes('billable_time')) return 'capacity';
  if (name.includes('task')) return 'tasks';
  if (name.includes('project')) return 'projects';
  if (name.includes('time') || name.includes('hour')) return 'time';
  if (name.includes('capacity') || name.includes('utilization')) return 'capacity';
  
  return 'unknown';
}

/**
 * Extract week reference from filename
 */
function extractWeekFromFilename(fileName = '') {
  // Try to find date patterns in filename
  const dateMatch = fileName.match(/\d{1,2}[-_]\d{1,2}[-_]\d{2,4}/);
  if (dateMatch) return dateMatch[0].replace(/[-_]/g, '/');
  
  // Default to current week
  const today = new Date();
  const dayOfWeek = today.getDay();
  const daysToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(today);
  monday.setDate(today.getDate() + daysToMonday);
  
  const options = { month: 'short', day: 'numeric', year: 'numeric' };
  return monday.toLocaleDateString('en-US', options);
}

module.exports = {
  parseExcelFile,
  parseCapacityReport,
  parseTasksReport,
  parseProjectsReport,
  parseTimeTrackingReport,
  detectReportType,
  extractWeekFromFilename,
};
