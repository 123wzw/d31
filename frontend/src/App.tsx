import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import VideoProcessor from './components/VideoProcessor';
import FilterList from './components/FilterList';
import FilterManager from './components/FilterManager';
import AuthCallback from './pages/AuthCallback';
import { filterApi } from './services/api';
import { Filter, FilterFunction } from './types';
import './App.css';

const Header: React.FC = () => {
  return (
    <header>
      <h1>实时视频滤镜处理平台</h1>
      <p>基于 WebAssembly 的高性能视频处理</p>
    </header>
  );
};

const MainApp: React.FC = () => {
  const [filters, setFilters] = useState<Filter[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<FilterFunction>('none');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'video' | 'manage'>('video');

  useEffect(() => {
    loadFilters();
  }, []);

  const loadFilters = async () => {
    try {
      const data = await filterApi.getAllWithoutPagination();
      setFilters(data);
    } catch (error) {
      console.error('Failed to load filters:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app">
      <Header />

      <div className="tabs">
        <button
          className={activeTab === 'video' ? 'active' : ''}
          onClick={() => setActiveTab('video')}
        >
          视频处理
        </button>
        <button
          className={activeTab === 'manage' ? 'active' : ''}
          onClick={() => setActiveTab('manage')}
        >
          滤镜管理
        </button>
      </div>

      <main>
        {activeTab === 'video' ? (
          <div className="video-page">
            <div className="video-section">
              <VideoProcessor selectedFilter={selectedFilter} />
            </div>
            <div className="filter-section">
              <FilterList
                filters={filters}
                selectedFilter={selectedFilter}
                onSelectFilter={setSelectedFilter}
                loading={loading}
              />
            </div>
          </div>
        ) : (
          <FilterManager
            filters={filters}
            onFiltersChange={loadFilters}
            loading={loading}
          />
        )}
      </main>
    </div>
  );
};

const App: React.FC = () => {
  return (
    <Router>
      <AuthProvider>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/" element={<MainApp />} />
        </Routes>
      </AuthProvider>
    </Router>
  );
};

export default App;
