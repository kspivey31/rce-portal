const { Client } = require('@microsoft/microsoft-graph-client');
const { ConfidentialClientApplication } = require('@azure/msal-node');
require('dotenv').config();

/**
 * Initialize Microsoft Graph Client with authentication
 */
async function getGraphClient() {
  const msalConfig = {
    auth: {
      clientId: process.env.AZURE_CLIENT_ID,
      authority: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}`,
      clientSecret: process.env.AZURE_CLIENT_SECRET,
    },
  };

  const cca = new ConfidentialClientApplication(msalConfig);

  // Get access token
  const tokenRequest = {
    scopes: ['https://graph.microsoft.com/.default'],
  };

  const response = await cca.acquireTokenByClientCredential(tokenRequest);

  // Initialize Graph client
  const client = Client.init({
    authProvider: (done) => {
      done(null, response.accessToken);
    },
  });

  return client;
}

/**
 * List files in OneDrive folder
 */
async function listFilesInFolder(client, folderPath = '/Reports') {
  try {
    const userEmail = process.env.ONEDRIVE_USER_EMAIL;
    if (!userEmail) {
      throw new Error('ONEDRIVE_USER_EMAIL not configured in .env');
    }

    // Use /users/{email} instead of /me for app-only authentication
    const folder = await client
      .api(`/users/${userEmail}/drive/root:${folderPath}:/children`)
      .get();

    // Filter for Excel files only
    const excelFiles = folder.value.filter(file => 
      file.name.endsWith('.xlsx') || file.name.endsWith('.xls')
    );

    return excelFiles;
  } catch (error) {
    console.error('Error listing files:', error.message);
    throw error;
  }
}

/**
 * Download file content from OneDrive
 */
async function downloadFile(client, fileId) {
  try {
    const userEmail = process.env.ONEDRIVE_USER_EMAIL;
    if (!userEmail) {
      throw new Error('ONEDRIVE_USER_EMAIL not configured in .env');
    }

    const fileStream = await client
      .api(`/users/${userEmail}/drive/items/${fileId}/content`)
      .get();

    return fileStream;
  } catch (error) {
    console.error('Error downloading file:', error.message);
    throw error;
  }
}

/**
 * Move file to processed folder
 */
async function moveFileToProcessed(client, fileId, fileName) {
  try {
    const processedFolderPath = process.env.PROCESSED_FOLDER_PATH || '/Reports/Processed';
    
    // First, ensure processed folder exists
    await ensureFolderExists(client, processedFolderPath);

    // Move file
    await client
      .api(`/me/drive/items/${fileId}`)
      .patch({
        parentReference: {
          path: `/me/drive/root:${processedFolderPath}`
        },
        name: fileName
      });

    console.log(`✓ Moved ${fileName} to ${processedFolderPath}`);
  } catch (error) {
    console.error('Error moving file:', error.message);
  }
}

/**
 * Ensure folder exists, create if not
 */
async function ensureFolderExists(client, folderPath) {
  try {
    await client
      .api(`/me/drive/root:${folderPath}`)
      .get();
  } catch (error) {
    if (error.statusCode === 404) {
      // Create folder
      const pathParts = folderPath.split('/').filter(p => p);
      const folderName = pathParts.pop();
      const parentPath = pathParts.length ? '/' + pathParts.join('/') : '/';

      await client
        .api(`/me/drive/root:${parentPath}:/children`)
        .post({
          name: folderName,
          folder: {},
          '@microsoft.graph.conflictBehavior': 'rename'
        });

      console.log(`✓ Created folder: ${folderPath}`);
    }
  }
}

/**
 * Delete file from OneDrive
 */
async function deleteFile(client, fileId, fileName) {
  try {
    await client
      .api(`/me/drive/items/${fileId}`)
      .delete();

    console.log(`✓ Deleted ${fileName}`);
  } catch (error) {
    console.error('Error deleting file:', error.message);
  }
}

module.exports = {
  getGraphClient,
  listFilesInFolder,
  downloadFile,
  moveFileToProcessed,
  deleteFile,
};
