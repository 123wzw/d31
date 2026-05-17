import React from 'react';
import { Filter, FilterFunction } from '../types';

interface FilterListProps {
  filters: Filter[];
  selectedFilter: FilterFunction;
  onSelectFilter: (filter: FilterFunction) => void;
  loading: boolean;
}

const FilterList: React.FC<FilterListProps> = ({
  filters,
  selectedFilter,
  onSelectFilter,
  loading
}) => {
  const filterOptions = [
    { key: 'none', name: '无滤镜', description: '原始视频流' },
    ...filters.map(f => ({
      key: f.name as FilterFunction,
      name: f.name,
      description: f.description
    }))
  ];

  if (loading) {
    return <div className="filter-list loading">加载中...</div>;
  }

  return (
    <div className="filter-list">
      <h2>选择滤镜</h2>
      <div className="filter-grid">
        {filterOptions.map(filter => (
          <button
            key={filter.key}
            className={`filter-item ${selectedFilter === filter.key ? 'active' : ''}`}
            onClick={() => onSelectFilter(filter.key)}
          >
            <strong>{filter.name}</strong>
            <p>{filter.description}</p>
          </button>
        ))}
      </div>
    </div>
  );
};

export default FilterList;
