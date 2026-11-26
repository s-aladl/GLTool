import React, { useEffect, useState } from 'react';
import './App.css';
import GenerateListForm from './GenerateListForm';
import UpdateListForm from './UpdateListForm';
import SampleSearchForm from './SampleSearchForm';

const TABS = [
  { id: 'home', label: 'Home' },
  { id: 'generate', label: 'Generate List' },
  { id: 'update', label: 'Update List' },
];

const Icon = ({ children }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const PinIcon = () => (
  <Icon>
    <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </Icon>
);

const RefreshIcon = () => (
  <Icon>
    <path d="M21 12a9 9 0 1 1-2.6-6.4" />
    <path d="M21 3v6h-6" />
  </Icon>
);

const SearchIcon = () => (
  <Icon>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Icon>
);

const FEATURES = [
  {
    tab: 'generate',
    icon: <PinIcon />,
    title: 'Generate a list',
    text: 'Search Canada, the USA and Mexico for any store chain and download every location as a CSV.',
  },
  {
    tab: 'update',
    icon: <RefreshIcon />,
    title: 'Update a list',
    text: 'Upload a list you already have and get it back with closed locations removed.',
  },
  {
    tab: 'generate',
    icon: <SearchIcon />,
    title: 'Try a sample search',
    text: 'Preview results around a few major cities before running a full search.',
  },
];

function App() {
  // The open tab is kept in the URL (#generate, #update) so links and the back button work
  const readTab = () => {
    const hash = window.location.hash.slice(1);
    return TABS.some((tab) => tab.id === hash) ? hash : 'home';
  };
  const [activeTab, setTab] = useState(readTab);

  useEffect(() => {
    const onHashChange = () => setTab(readTab());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const setActiveTab = (tab) => {
    window.location.hash = tab === 'home' ? '' : tab;
    setTab(tab);
    window.scrollTo(0, 0);
  };

  return (
    <div className="App">
      <header className="App-header">
        <button className="brand" onClick={() => setActiveTab('home')}>
          <span className="brand-mark"><PinIcon /></span>
          <h1>Store Locator App</h1>
        </button>

        <nav className="header-options">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              className={`header-button ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="content-container">
        {activeTab === 'home' && (
          <>
            <section className="feature-grid">
              {FEATURES.map((feature) => (
                <button
                  key={feature.title}
                  className="feature-card"
                  onClick={() => setActiveTab(feature.tab)}
                >
                  <span className="feature-icon" aria-hidden="true">{feature.icon}</span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </button>
              ))}
            </section>
          </>
        )}

        {activeTab === 'generate' && (
          <div className="forms-container">
            <div className="form-box form-box-main">
              <GenerateListForm />
            </div>
            <div className="form-box">
              <SampleSearchForm />
            </div>
          </div>
        )}

        {activeTab === 'update' && (
          <div className="single-form">
            <UpdateListForm />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
