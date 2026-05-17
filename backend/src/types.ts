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

export interface User {
  id: number;
  github_id: number;
  username: string;
  avatar_url?: string;
  email?: string;
  access_token?: string;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: string;
  user_id: number;
  expires_at: string;
  created_at: string;
}

export interface CreateFilterDto {
  name: string;
  description: string;
  author: string;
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

export interface GithubUser {
  id: number;
  login: string;
  avatar_url: string;
  email?: string;
}
