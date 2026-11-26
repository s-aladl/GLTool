import React, { useState } from 'react';
import './Form.css';
import { API_URL } from './api';

const SampleSearchForm = () => {
  const [sampleSearchQuery, setSampleSearchQuery] = useState('');
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState('');
  const [errors, setErrors] = useState({});
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  const validateForm = () => {
    const newErrors = {};

    if (!sampleSearchQuery.trim()) {
      newErrors.sampleSearch = 'Search query is required.';
    }

    if (!googleMapsApiKey.trim()) {
      newErrors.googleMapsApiKey = 'Google API key is required.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validateForm()) return;

    setLoading(true);
    setResults(null);

    try {
      const response = await fetch(`${API_URL}/sample-search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sampleSearchQuery, googleMapsApiKey }),
      });

      const data = await response.json();

      if (data.success) {
        setResults(data.data);
      } else {
        setErrors({ submit: data.message || 'Search failed. Please try again.' });
      }
    } catch (error) {
      setErrors({ submit: 'Could not reach the server. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  const places = results?.results || [];

  return (
    <div className="form-container">
      <div className="form-header">
        <h2>Sample Search</h2>
        <p className="form-subtitle">Preview results around New York, LA, Chicago, SF and Seattle.</p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-section">
          <label htmlFor="sampleSearch">Store</label>
          <input
            type="text"
            id="sampleSearch"
            value={sampleSearchQuery}
            onChange={(e) => setSampleSearchQuery(e.target.value)}
            placeholder="Walmart"
          />
          {errors.sampleSearch && <p className="error-message">{errors.sampleSearch}</p>}
        </div>

        <div className="form-section">
          <label htmlFor="googleMapsApiKey">Google API key</label>
          <input
            type="password"
            id="googleMapsApiKey"
            value={googleMapsApiKey}
            onChange={(e) => setGoogleMapsApiKey(e.target.value)}
            placeholder="AIza..."
            autoComplete="off"
          />
          {errors.googleMapsApiKey && <p className="error-message">{errors.googleMapsApiKey}</p>}
        </div>

        <button type="submit" className="secondary" disabled={loading}>
          {loading ? 'Searching…' : 'Search'}
        </button>

        {errors.submit && <p className="alert alert-error">{errors.submit}</p>}
      </form>

      {results && (
        <div className="results-container">
          <div className="results-header">
            <h3>Results for “{results.query}”</h3>
            <span className="badge">{results.total_results}</span>
          </div>

          {places.length === 0 ? (
            <p className="empty">No results found.</p>
          ) : (
            <ul className="results-list">
              {places.map((place) => (
                <li key={place.place_id || `${place.latitude},${place.longitude}`}>
                  <span className="result-name">{place.name}</span>
                  <span className="result-address">{place.address || 'No address'}</span>
                  <span className="result-coords">
                    {Number(place.latitude).toFixed(4)}, {Number(place.longitude).toFixed(4)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default SampleSearchForm;
