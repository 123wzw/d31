// 这个文件位于 pages 目录
// pages 目录用于存放页面级组件
import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const AuthCallback: React.FC = () => {
  const navigate = useNavigate();
  const { checkAuth } = useAuth();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('session_id');
    const error = params.get('error');

    if (error) {
      console.error('Auth error:', error);
      navigate('/?error=auth_failed');
      return;
    }

    if (sessionId) {
      localStorage.setItem('session_id', sessionId);
      checkAuth().then(() => {
        navigate('/');
      });
    } else {
      navigate('/');
    }
  }, [navigate, checkAuth]);

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      height: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      color: 'white'
    }}>
      <div style={{ textAlign: 'center' }}>
        <h2>正在登录...</h2>
        <p>请稍候</p>
      </div>
    </div>
  );
};

export default AuthCallback;
