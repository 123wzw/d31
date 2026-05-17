export interface Filter {
  id: number;
  name: string;
  description: string;
  author: string;
  user_id?: number;
  code_path?: string;
  wasm_path?: string;
  js_path?: string;
  is_public: boolean;
  status: 'pending' | 'compiling' | 'ready' | 'failed';
  created_at: string;
  updated_at: string;
}

export interface CreateFilterDto {
  name: string;
  description: string;
  code: string;
  is_public?: boolean;
}

export interface UpdateFilterDto {
  name?: string;
  description?: string;
  author?: string;
  is_public?: boolean;
  code?: string;
}

export type FilterFunction = 'grayscale' | 'invert' | 'edge_detection' | 'sepia' | 'blur' | 'none';

export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
  author?: string;
  status?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface User {
  id: number;
  github_id: number;
  username: string;
  avatar_url?: string;
  email?: string;
}
