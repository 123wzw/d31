import React, { useState, useEffect } from 'react';
import { Filter, CreateFilterDto } from '../types';
import { filterApi } from '../services/api';
import { useAuth } from '../contexts/AuthContext';

const DEFAULT_FILTER_CODE = `// 滤镜代码示例 - 灰度滤镜
// data: Uint8Array, 格式为 [R, G, B, A, R, G, B, A, ...]
// width: 图像宽度
// height: 图像高度

for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    
    // 灰度公式
    const gray = Math.floor(0.299 * r + 0.587 * g + 0.114 * b);
    
    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
    // alpha 保持不变
}
`;

interface FilterManagerProps {
  filters: Filter[];
  onFiltersChange: () => void;
  loading: boolean;
}

const FilterManager: React.FC<FilterManagerProps> = ({
  onFiltersChange,
  loading: initialLoading
}) => {
  const { user, login, logout } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(initialLoading);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [paginatedData, setPaginatedData] = useState<any>(null);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    code: DEFAULT_FILTER_CODE,
    is_public: true
  });
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'compiling' | 'success' | 'error'>('idle');

  useEffect(() => {
    loadFilters();
  }, [currentPage, searchTerm, user]);

  const loadFilters = async () => {
    setLoading(true);
    try {
      const result = await filterApi.getAll({
        page: currentPage,
        limit: 10,
        search: searchTerm || undefined
      });
      setPaginatedData(result);
    } catch (err) {
      setError('加载滤镜列表失败');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setUploadStatus('uploading');

    try {
      setUploadStatus('compiling');
      const result = await filterApi.create(formData as CreateFilterDto);
      
      setUploadStatus('success');
      
      setTimeout(() => {
        setShowForm(false);
        setUploadStatus('idle');
        setFormData({
          name: '',
          description: '',
          code: DEFAULT_FILTER_CODE,
          is_public: true
        });
        onFiltersChange();
        loadFilters();
      }, 2000);
    } catch (err: any) {
      setUploadStatus('error');
      setError(err.response?.data?.error || '创建滤镜失败');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('确定要删除这个滤镜吗？')) return;
    
    try {
      await filterApi.delete(id);
      onFiltersChange();
      loadFilters();
    } catch (err) {
      setError('删除失败，请重试');
    }
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      pending: '#ffc107',
      compiling: '#17a2b8',
      ready: '#28a745',
      failed: '#dc3545'
    };
    
    const labels: Record<string, string> = {
      pending: '等待编译',
      compiling: '编译中',
      ready: '可用',
      failed: '失败'
    };
    
    return (
      <span style={{
        display: 'inline-block',
        padding: '4px 8px',
        borderRadius: '4px',
        fontSize: '12px',
        color: 'white',
        backgroundColor: colors[status] || '#6c757d'
      }}>
        {labels[status] || status}
      </span>
    );
  };

  return (
    <div className="filter-manager">
      <h2>滤镜管理</h2>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        {user ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <img 
              src={user.avatar_url} 
              alt={user.username}
              style={{ width: 32, height: 32, borderRadius: '50%' }}
            />
            <span>欢迎, {user.username}</span>
            <button 
              onClick={logout}
              style={{ background: '#dc3545' }}
            >
              退出登录
            </button>
          </div>
        ) : (
          <button onClick={login} style={{ background: '#333' }}>
            <svg style={{ width: 20, height: 20, marginRight: 8, verticalAlign: 'middle' }} viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
            </svg>
            使用 GitHub 登录
          </button>
        )}
      </div>
      
      {error && <div className="error">{error}</div>}
      
      <div className="manager-header">
        <div className="search-box" style={{ flex: 1 }}>
          <input
            type="text"
            placeholder="搜索滤镜名称或描述..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            style={{
              padding: '8px 12px',
              border: '1px solid #ddd',
              borderRadius: '4px',
              width: '300px'
            }}
          />
        </div>
        {user && (
          <button onClick={() => setShowForm(true)} className="primary">
            + 上传新滤镜
          </button>
        )}
      </div>

      {showForm && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: 800 }}>
            <h3>上传新滤镜</h3>
            
            {uploadStatus === 'success' ? (
              <div style={{ textAlign: 'center', padding: '40px' }}>
                <div style={{ fontSize: '48px', color: '#28a745', marginBottom: '20px' }}>✓</div>
                <h4>滤镜编译成功！</h4>
                <p>您的滤镜已准备就绪</p>
              </div>
            ) : (
              <form onSubmit={handleCreateFilter}>
                <div className="form-group">
                  <label>滤镜名称 *</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="例如: my_custom_filter"
                    required
                    disabled={uploadStatus !== 'idle'}
                  />
                </div>
                
                <div className="form-group">
                  <label>描述 *</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="描述这个滤镜的功能"
                    required
                    disabled={uploadStatus !== 'idle'}
                  />
                </div>
                
                <div className="form-group">
                  <label>
                    Rust 代码 *
                    <span style={{ fontSize: '12px', color: '#666', marginLeft: '8px' }}>
                      (修改 data 数组中的 RGB 值，格式为 RGBA)
                    </span>
                  </label>
                  <textarea
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    required
                    style={{
                      fontFamily: 'monospace',
                      minHeight: '300px',
                      fontSize: '14px',
                      lineHeight: '1.6',
                      background: '#1e1e1e',
                      color: '#d4d4d4'
                    }}
                    disabled={uploadStatus !== 'idle'}
                  />
                </div>
                
                <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    id="is_public"
                    checked={formData.is_public}
                    onChange={(e) => setFormData({ ...formData, is_public: e.target.checked })}
                    disabled={uploadStatus !== 'idle'}
                  />
                  <label htmlFor="is_public" style={{ marginBottom: 0 }}>公开此滤镜</label>
                </div>
                
                {uploadStatus === 'uploading' && (
                  <div style={{ padding: '10px', background: '#e7f3ff', borderRadius: '4px', marginBottom: '20px' }}>
                    正在上传...
                  </div>
                )}
                
                {uploadStatus === 'compiling' && (
                  <div style={{ padding: '10px', background: '#fff3cd', borderRadius: '4px', marginBottom: '20px' }}>
                    正在编译为 WebAssembly... (这可能需要几分钟)
                  </div>
                )}
                
                <div className="form-actions">
                  <button 
                    type="button" 
                    onClick={() => {
                      setShowForm(false);
                      setUploadStatus('idle');
                      setError('');
                    }}
                    disabled={uploadStatus === 'compiling'}
                  >
                    取消
                  </button>
                  <button 
                    type="submit" 
                    className="primary"
                    disabled={uploadStatus !== 'idle'}
                  >
                    上传并编译
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <div className="filters-table">
        {paginatedData && (
          <>
            <div className="table-info" style={{ marginBottom: '10px', color: '#666' }}>
              共 {paginatedData.total} 条记录，第 {paginatedData.page} / {paginatedData.totalPages} 页
            </div>
            
            <table>
              <thead>
                <tr>
                  <th>名称</th>
                  <th>描述</th>
                  <th>作者</th>
                  <th>状态</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {paginatedData.data.map((filter: Filter) => (
                  <tr key={filter.id}>
                    <td>{filter.name}</td>
                    <td>{filter.description}</td>
                    <td>{filter.author}</td>
                    <td>{getStatusBadge(filter.status)}</td>
                    <td>{new Date(filter.created_at).toLocaleDateString()}</td>
                    <td>
                      {user && filter.user_id === user.id && (
                        <button
                          className="btn-small danger"
                          onClick={() => handleDelete(filter.id)}
                        >
                          删除
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            
            {paginatedData.totalPages > 1 && (
              <div style={{ marginTop: '20px', display: 'flex', gap: '10px', justifyContent: 'center', alignItems: 'center' }}>
                <button
                  className="btn-small"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                >
                  上一页
                </button>
                <span>第 {currentPage} 页</span>
                <button
                  className="btn-small"
                  onClick={() => setCurrentPage(p => Math.min(paginatedData.totalPages, p + 1))}
                  disabled={currentPage >= paginatedData.totalPages}
                >
                  下一页
                </button>
              </div>
            )}
          </>
        )}
        
        {loading && (
          <div className="loading">加载中...</div>
        )}
      </div>

      <style>{`
        .manager-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 20px;
          gap: 15px;
        }
        .search-box {
          flex: 1;
        }
      `}</style>
    </div>
  );
};

export default FilterManager;
