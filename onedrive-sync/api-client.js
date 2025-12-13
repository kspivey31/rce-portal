const axios = require('axios');

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3001';

/**
 * Create or update project tasks
 */
async function syncTasks(projectId, tasks) {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/api/projects/${projectId}/tasks/bulk`,
      { tasks },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    console.log(`✓ Synced ${tasks.length} tasks for project ${projectId}`);
    return response.data;
  } catch (error) {
    console.error(`Error syncing tasks for ${projectId}:`, error.message);
    throw error;
  }
}

/**
 * Create or update a project
 */
async function syncProject(projectData) {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/api/projects`,
      projectData,
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    console.log(`✓ Synced project ${projectData.id}`);
    return response.data;
  } catch (error) {
    console.error(`Error syncing project ${projectData.id}:`, error.message);
    throw error;
  }
}

/**
 * Update time tracking data
 */
async function syncTimeEntries(timeEntries) {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/api/time-tracking/bulk`,
      { entries: timeEntries },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    console.log(`✓ Synced ${timeEntries.length} time entries`);
    return response.data;
  } catch (error) {
    console.error('Error syncing time entries:', error.message);
    throw error;
  }
}

/**
 * Update capacity data
 */
async function syncCapacity(capacityData) {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/api/capacity/update`,
      capacityData,
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    console.log(`✓ Synced capacity data`);
    return response.data;
  } catch (error) {
    console.error('Error syncing capacity:', error.message);
    throw error;
  }
}

/**
 * Health check - verify API is accessible
 */
async function checkAPIHealth() {
  try {
    const response = await axios.get(`${API_BASE_URL}/health`, {
      timeout: 5000,
    });
    return response.status === 200;
  } catch (error) {
    console.error('API health check failed:', error.message);
    return false;
  }
}

module.exports = {
  syncTasks,
  syncProject,
  syncTimeEntries,
  syncCapacity,
  checkAPIHealth,
};
