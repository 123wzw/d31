import axios from 'axios';
import { Filter, CreateFilterDto, UpdateFilterDto, PaginationParams, PaginatedResult, User } from '../types';

const api = axios.create({
  baseURL: '/api'
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('session_id');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const filterApi = {
  getAll: async (params?: PaginationParams): Promise<PaginatedResult<Filter>> => {
    const response = await api.get<PaginatedResult<Filter>>('/filters', { params });
    return response.data;
  },

  getAllWithoutPagination: async (): Promise<Filter[]> => {
    const result = await filterApi.getAll({ limit: 100 });
    return result.data;
  },

  getById: async (id: number): Promise<Filter> => {
    const response = await api.get<Filter>(`/filters/${id}`);
    return response.data;
  },

  getCode: async (id: number): Promise<{ code: string }> => {
    const response = await api.get(`/filters/${id}/code`);
    return response.data;
  },

  create: async (filter: CreateFilterDto): Promise<{ id: number; message: string; status: string }> => {
    const response = await api.post('/filters', filter);
    return response.data;
  },

  update: async (id: number, filter: UpdateFilterDto): Promise<Filter> => {
    const response = await api.put<Filter>(`/filters/${id}`, filter);
    return response.data;
  },

  delete: async (id: number): Promise<void> => {
    await api.delete(`/filters/${id}`);
  }
};

export const authApi = {
  getGithubAuthUrl: async (): Promise<{ authUrl: string }> => {
    const response = await api.get('/auth/github');
    return response.data;
  },

  getCurrentUser: async (): Promise<User> => {
    const response = await api.get<User>('/auth/me');
    return response.data;
  },

  logout: async (): Promise<void> => {
    await api.post('/auth/logout');
    localStorage.removeItem('session_id');
    localStorage.removeItem('user');
  }
};
