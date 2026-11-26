import React, { useState } from 'react';
import './Form.css'; // Import shared form styles
import { runJob } from './api';

const REGIONS = ['Canada', 'USA', 'Mexico'];

const SEARCH_STYLES = [
  { value: 'includes', title: 'Contains', text: 'Name includes the store, e.g. "Walmart Supercenter"' },
  { value: 'only', title: 'Exact', text: 'Name is exactly the store' },
];

const FIELD_LABELS = {
  name: 'Name',
  latitude: 'Latitude',
  longitude: 'Longitude',
  address: 'Address',
  place_id: 'Place ID',
  rating: 'Rating',
};

const GenerateListForm = () => {
  const [apiKey, setApiKey] = useState('');
  const [fileName, setFileName] = useState('');
  const [storeKeywords, setStoreKeywords] = useState('');
  const [selectedData, setSelectedData] = useState({
    name: true,
    latitude: true,
    longitude: true,
    address: true,
    place_id: true,
    rating: false,
  });
  const [selectedRegions, setSelectedRegions] = useState([]);
  const [searchStyle, setSearchStyle] = useState('includes');
  const [errors, setErrors] = useState({}); // State for validation errors
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState('');

  const handleRegionChange = (event) => {
    const region = event.target.value;
    if (event.target.checked) {
      setSelectedRegions([...selectedRegions, region]);
    } else {
      setSelectedRegions(selectedRegions.filter((r) => r !== region));
    }
  };

  const handleStoreKeywordsChange = (event) => {
    setStoreKeywords(event.target.value);
  };

  const handleFileNameChange = (event) => {
    setFileName(event.target.value);
  };

  const validateForm = () => {
    const newErrors = {};

    // Validate API Key
    if (!apiKey.trim()) {
      newErrors.apiKey = 'API Key is required.';
    }

    // Validate File Name
    if (!fileName.trim()) {
      newErrors.fileName = 'File Name is required.';
    }

    // Validate Store Keywords
    if (!storeKeywords.trim()) {
      newErrors.storeKeywords = 'Store Keywords are required.';
    }

    // Validate Selected Data (at least two items)
    const selectedDataCount = Object.values(selectedData).filter(Boolean).length;
    if (selectedDataCount < 2) {
      newErrors.selectedData = 'Please select at least two items to include.';
    }

    // Validate Selected Regions (at least one region)
    if (selectedRegions.length < 1) {
      newErrors.selectedRegions = 'Please select at least one region.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0; // Return true if no errors
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validateForm()) {
      return; // Stop if validation fails
    }

    const payload = {
      apiKey,
      fileName,
      storeKeywords,
      searchStyle,
      selectedData,
      selectedRegions,
    };

    setLoading(true);
    setProgress('Starting...');

    try {
      await runJob(
        '/generate-list',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        setProgress
      );
      setProgress('Done! Your CSV has been downloaded.');
    } catch (error) {
      setProgress('');
      setErrors({ submit: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="form-container">
      <div className="form-header">
        <h2>Generate List</h2>
        <p className="form-subtitle">Find every location of one or more stores and download them as a CSV.</p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="field-row">
          <div className="form-section">
            <label htmlFor="apiKey">Google API key</label>
            <input
              type="password"
              id="apiKey"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIza..."
              autoComplete="off"
            />
            {errors.apiKey && <p className="error-message">{errors.apiKey}</p>}
          </div>

          <div className="form-section">
            <label htmlFor="fileName">File name</label>
            <input
              type="text"
              id="fileName"
              value={fileName}
              onChange={handleFileNameChange}
              placeholder="my-store-list"
            />
            {errors.fileName && <p className="error-message">{errors.fileName}</p>}
          </div>
        </div>

        <div className="form-section">
          <label htmlFor="storeKeywords">Stores</label>
          <input
            type="text"
            id="storeKeywords"
            value={storeKeywords}
            onChange={handleStoreKeywordsChange}
            placeholder="Starbucks, Walmart, Target"
          />
          <p className="hint">Separate multiple stores with commas.</p>
          {errors.storeKeywords && <p className="error-message">{errors.storeKeywords}</p>}
        </div>

        <fieldset className="form-section">
          <legend>Regions</legend>
          <div className="chip-group">
            {REGIONS.map((region) => (
              <label key={region} className="chip">
                <input
                  type="checkbox"
                  value={region}
                  checked={selectedRegions.includes(region)}
                  onChange={handleRegionChange}
                />
                {region}
              </label>
            ))}
          </div>
          {errors.selectedRegions && <p className="error-message">{errors.selectedRegions}</p>}
        </fieldset>

        <fieldset className="form-section">
          <legend>Match</legend>
          <div className="segmented">
            {SEARCH_STYLES.map((style) => (
              <label key={style.value} className="segment">
                <input
                  type="radio"
                  name="searchStyle"
                  value={style.value}
                  checked={searchStyle === style.value}
                  onChange={(e) => setSearchStyle(e.target.value)}
                />
                <span className="segment-title">{style.title}</span>
                <span className="segment-text">{style.text}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>Columns</legend>
          <div className="chip-group">
            {Object.keys(selectedData).map((key) => (
              <label key={key} className="chip">
                <input
                  type="checkbox"
                  checked={selectedData[key]}
                  onChange={() =>
                    setSelectedData({
                      ...selectedData,
                      [key]: !selectedData[key],
                    })
                  }
                />
                {FIELD_LABELS[key] || key}
              </label>
            ))}
          </div>
          {errors.selectedData && <p className="error-message">{errors.selectedData}</p>}
        </fieldset>

        <button type="submit" disabled={loading}>
          {loading ? 'Generating…' : 'Generate list'}
        </button>

        {errors.submit && <p className="alert alert-error">{errors.submit}</p>}
        {progress && (
          <div className={`alert ${loading ? 'alert-info' : 'alert-success'}`}>
            {loading && <span className="spinner" aria-hidden="true" />}
            <div>
              <p className="alert-title">{progress}</p>
              {loading && <p className="alert-text">Large regions can take a while. Keep this tab open.</p>}
            </div>
          </div>
        )}
      </form>
    </div>
  );
};

export default GenerateListForm;
