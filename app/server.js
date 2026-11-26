const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 5000;
const PYTHON = process.env.PYTHON || 'python';
const SCRIPTS_DIR = path.join(__dirname, '..', 'scripts');
const JOB_MAX_AGE_MS = 6 * 60 * 60 * 1000; // Forget finished jobs after 6 hours

app.use(cors());
app.use(express.json());

const upload = multer({ dest: os.tmpdir() });

// Each user's API key is passed to Python as an environment variable,
// so it never appears in logs or in the process list.
function runPython(script, args, apiKey) {
  return spawn(PYTHON, [path.join(SCRIPTS_DIR, script), ...args], {
    cwd: SCRIPTS_DIR,
    env: { ...process.env, GOOGLE_API_KEY: apiKey, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' },
  });
}

function lastLine(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  return lines[lines.length - 1] || '';
}

function safeCsvName(name, fallback) {
  const base = path.basename(String(name || '')).replace(/\.csv$/i, '');
  const cleaned = base.replace(/[^\w\- ]+/g, '_').trim();
  return `${cleaned || fallback}.csv`;
}

// ---- Background jobs ----
// Long runs (Generate / Update) can take a long time, so they run in the
// background. The browser polls /jobs/:id and downloads the file when done.
const jobs = new Map();

function startJob(script, args, apiKey, downloadName, cleanupPaths = []) {
  const id = crypto.randomUUID();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'storejob-'));
  const outputPath = path.join(dir, 'output.csv');

  const job = {
    status: 'running',
    progress: 'Starting...',
    error: null,
    outputPath,
    dir,
    downloadName,
    createdAt: Date.now(),
  };
  jobs.set(id, job);

  const child = runPython(script, [...args, '--output_path', outputPath], apiKey);
  let stderr = '';

  child.stdout.on('data', (data) => {
    const line = lastLine(data.toString());
    if (line) job.progress = line;
  });

  child.stderr.on('data', (data) => {
    stderr += data.toString();
  });

  child.on('error', (err) => {
    job.status = 'error';
    job.error = `Could not start Python: ${err.message}`;
  });

  child.on('close', (code) => {
    cleanupPaths.forEach((p) => fs.unlink(p, () => {}));

    if (code === 0 && fs.existsSync(outputPath)) {
      job.status = 'done';
    } else if (job.status !== 'error') {
      job.status = 'error';
      job.error = lastLine(stderr) || `Script exited with code ${code}`;
      console.error(`Job ${id} failed:\n${stderr}`);
    }
  });

  return id;
}

function removeJob(id) {
  const job = jobs.get(id);
  if (!job) return;
  fs.rm(job.dir, { recursive: true, force: true }, () => {});
  jobs.delete(id);
}

setInterval(() => {
  for (const [id, job] of jobs) {
    if (job.status !== 'running' && Date.now() - job.createdAt > JOB_MAX_AGE_MS) {
      removeJob(id);
    }
  }
}, 10 * 60 * 1000);

app.get('/jobs/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ success: false, message: 'Job not found.' });

  res.json({ success: true, status: job.status, progress: job.progress, error: job.error });
});

app.get('/jobs/:id/download', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job || job.status !== 'done') {
    return res.status(404).json({ success: false, message: 'File not ready.' });
  }

  res.download(job.outputPath, job.downloadName, (err) => {
    if (err) console.error('Download error:', err.message);
    else removeJob(req.params.id);
  });
});

// ---- Generate List ----
app.post('/generate-list', (req, res) => {
  const { apiKey, fileName, storeKeywords, searchStyle, selectedData, selectedRegions } = req.body;

  if (!apiKey || !storeKeywords || !Array.isArray(selectedRegions) || selectedRegions.length === 0) {
    return res.status(400).json({ success: false, message: 'API key, keywords and regions are required.' });
  }

  console.log(`Generate List: "${storeKeywords}" in ${selectedRegions.join(', ')}`);

  const jobId = startJob(
    'generate_list.py',
    [
      '--store_keywords', String(storeKeywords),
      '--search_style', searchStyle === 'only' ? 'only' : 'includes',
      '--selected_data', JSON.stringify(selectedData || {}),
      '--selected_regions', selectedRegions.join(','),
    ],
    apiKey,
    safeCsvName(fileName, 'stores')
  );

  res.json({ success: true, jobId });
});

// ---- Update List ----
app.post('/update-list', upload.single('file'), (req, res) => {
  const { apiKey } = req.body;
  const uploadedFile = req.file;

  if (!uploadedFile || !apiKey) {
    if (uploadedFile) fs.unlink(uploadedFile.path, () => {});
    return res.status(400).json({ success: false, message: 'CSV file and API key are required.' });
  }

  console.log(`Update List: ${uploadedFile.originalname}`);

  const jobId = startJob(
    'update_list.py',
    ['--file_path', uploadedFile.path],
    apiKey,
    `updated_${safeCsvName(uploadedFile.originalname, 'list')}`,
    [uploadedFile.path]
  );

  res.json({ success: true, jobId });
});

// ---- Sample Search (quick, so it answers directly) ----
app.post('/sample-search', (req, res) => {
  const { sampleSearchQuery, googleMapsApiKey } = req.body;

  if (!sampleSearchQuery || !googleMapsApiKey) {
    return res.status(400).json({ success: false, message: 'Search query and API key are required.' });
  }

  console.log(`Sample Search: "${sampleSearchQuery}"`);

  const child = runPython('sample_search.py', ['--query', String(sampleSearchQuery)], googleMapsApiKey);
  let stdout = '';
  let stderr = '';

  child.stdout.on('data', (data) => (stdout += data.toString()));
  child.stderr.on('data', (data) => (stderr += data.toString()));
  child.on('error', (err) => {
    if (!res.headersSent) res.status(500).json({ success: false, message: `Could not start Python: ${err.message}` });
  });

  child.on('close', (code) => {
    if (res.headersSent) return;

    if (code !== 0) {
      return res.status(500).json({ success: false, message: lastLine(stderr) || 'Sample search failed.' });
    }

    try {
      res.json({ success: true, data: JSON.parse(stdout) });
    } catch (err) {
      res.status(500).json({ success: false, message: 'Could not read search results.' });
    }
  });
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
