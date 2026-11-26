import React, { useState } from 'react';
import './Form.css';
import { runJob } from './api';

function UpdateListForm() {
  const [file, setFile] = useState(null);
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState('');

  const [dragging, setDragging] = useState(false);

  const selectFile = (selectedFile) => {
    if (!selectedFile) {
      setFile(null);
      return;
    }

    if (selectedFile.name.toLowerCase().endsWith('.csv')) {
      setFile(selectedFile);
      setError('');
    } else {
      setError('Please upload a valid CSV file.');
      setFile(null);
    }
  };

  const handleFileChange = (e) => selectFile(e.target.files[0]);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    selectFile(e.dataTransfer.files[0]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!file) {
      setError('Please upload a CSV file.');
      return;
    }

    if (!apiKey.trim()) {
      setError('Please enter a valid Google API key.');
      return;
    }

    setLoading(true);
    setError('');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('apiKey', apiKey);

    setProgress('Uploading...');

    try {
      await runJob('/update-list', { method: 'POST', body: formData }, setProgress);
      setProgress('Done! Your updated CSV has been downloaded.');
    } catch (error) {
      setProgress('');
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="form-container">
      <div className="form-header">
        <h2>Update List</h2>
        <p className="form-subtitle">
          Upload a store list and get it back with permanently closed locations removed.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-section">
          <label
            htmlFor="updateFile"
            className={`dropzone ${dragging ? 'dragging' : ''} ${file ? 'has-file' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <input type="file" id="updateFile" accept=".csv" onChange={handleFileChange} />
            <span className="dropzone-icon" aria-hidden="true">{file ? '✓' : '⇪'}</span>
            <span className="dropzone-title">{file ? file.name : 'Drop a CSV here or click to browse'}</span>
            <span className="dropzone-text">
              {file ? `${(file.size / 1024).toFixed(1)} KB` : 'Needs Name, Latitude and Longitude columns (Place ID helps)'}
            </span>
          </label>
        </div>

        <div className="form-section">
          <label htmlFor="updateApiKey">Google API key</label>
          <input
            type="password"
            id="updateApiKey"
            placeholder="AIza..."
            autoComplete="off"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </div>

        <button type="submit" disabled={loading}>
          {loading ? 'Updating…' : 'Update list'}
        </button>

        {error && <p className="alert alert-error">{error}</p>}
        {progress && (
          <div className={`alert ${loading ? 'alert-info' : 'alert-success'}`}>
            {loading && <span className="spinner" aria-hidden="true" />}
            <p className="alert-title">{progress}</p>
          </div>
        )}
      </form>
    </div>
  );
}

export default UpdateListForm;
