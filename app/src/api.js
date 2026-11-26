// Backend address. Set REACT_APP_API_URL when the server runs somewhere else.
export const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

// Starts a background job, reports progress until it finishes, then
// downloads the resulting CSV in the browser.
export async function runJob(path, fetchOptions, onProgress) {
  const startResponse = await fetch(`${API_URL}${path}`, fetchOptions);
  const start = await readJson(startResponse);

  if (!startResponse.ok || !start.jobId) {
    throw new Error(start.message || 'Could not start the job.');
  }

  while (true) {
    await sleep(3000);

    const statusResponse = await fetch(`${API_URL}/jobs/${start.jobId}`);
    const job = await readJson(statusResponse);

    if (!statusResponse.ok) throw new Error(job.message || 'Lost track of the job.');
    if (job.status === 'error') throw new Error(job.error || 'The job failed.');

    onProgress(job.progress);

    if (job.status === 'done') break;
  }

  // Let the browser download the file directly (keeps the server's file name)
  const link = document.createElement('a');
  link.href = `${API_URL}/jobs/${start.jobId}/download`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
