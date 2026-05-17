import sqlite3 from 'sqlite3';
import path from 'path';
import crypto from 'crypto';
import { Filter, User, Session, CreateFilterDto, UpdateFilterDto, GithubUser } from './types';

const dbPath = path.join(__dirname, '../database.sqlite');

export const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to SQLite database');
    db.run('PRAGMA journal_mode = WAL');
    db.run('PRAGMA synchronous = NORMAL');
    db.run('PRAGMA cache_size = -10000');
    db.run('PRAGMA foreign_keys = ON');
  }
});

class Cache<T> {
  private cache: Map<string, { data: T; timestamp: number }> = new Map();
  private ttl: number;

  constructor(ttlMs: number = 5000) {
    this.ttl = ttlMs;
  }

  get(key: string): T | null {
    const item = this.cache.get(key);
    if (!item) return null;
    if (Date.now() - item.timestamp > this.ttl) {
      this.cache.delete(key);
      return null;
    }
    return item.data;
  }

  set(key: string, data: T): void {
    this.cache.set(key, { data, timestamp: Date.now() });
  }

  invalidate(pattern?: string): void {
    if (pattern) {
      for (const key of this.cache.keys()) {
        if (key.includes(pattern)) {
          this.cache.delete(key);
        }
      }
    } else {
      this.cache.clear();
    }
  }
}

const filterCache = new Cache<Filter[]>(5000);
const countCache = new Cache<number>(10000);

export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
  author?: string;
  userId?: number;
  status?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const getAllFilters = async (params: PaginationParams = {}): Promise<PaginatedResult<Filter>> => {
  const { page = 1, limit = 50, search, author, userId, status } = params;
  const offset = (page - 1) * limit;
  
  const cacheKey = `all_${page}_${limit}_${search || ''}_${author || ''}_${userId || ''}_${status || ''}`;
  const cachedData = filterCache.get(cacheKey);
  const cachedCount = countCache.get('total');

  if (cachedData && cachedCount !== null && !search && !userId) {
    return {
      data: cachedData,
      total: cachedCount,
      page,
      limit,
      totalPages: Math.ceil(cachedCount / limit)
    };
  }

  let query = 'SELECT * FROM filters WHERE 1=1';
  const queryParams: any[] = [];

  if (search) {
    query += ' AND (name LIKE ? OR description LIKE ?)';
    queryParams.push(`%${search}%`, `%${search}%`);
  }

  if (author) {
    query += ' AND author = ?';
    queryParams.push(author);
  }

  if (userId !== undefined) {
    query += ' AND user_id = ?';
    queryParams.push(userId);
  }

  if (status) {
    query += ' AND status = ?';
    queryParams.push(status);
  } else {
    query += ' AND status = ?';
    queryParams.push('ready');
  }

  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  queryParams.push(limit, offset);

  const data = await new Promise<Filter[]>((resolve, reject) => {
    db.all<Filter>(query, queryParams, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });

  let countQuery = 'SELECT COUNT(*) as count FROM filters WHERE 1=1';
  const countParams: any[] = [];
  
  if (search) {
    countQuery += ' AND (name LIKE ? OR description LIKE ?)';
    countParams.push(`%${search}%`, `%${search}%`);
  }
  
  if (author) {
    countQuery += ' AND author = ?';
    countParams.push(author);
  }

  if (userId !== undefined) {
    countQuery += ' AND user_id = ?';
    countParams.push(userId);
  }

  if (status) {
    countQuery += ' AND status = ?';
    countParams.push(status);
  } else {
    countQuery += ' AND status = ?';
    countParams.push('ready');
  }

  const total = await new Promise<number>((resolve, reject) => {
    db.get<{ count: number }>(countQuery, countParams, (err, row) => {
      if (err) reject(err);
      else resolve(row?.count || 0);
    });
  });

  if (!search && !userId) {
    filterCache.set(cacheKey, data);
    countCache.set('total', total);
  }

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit)
  };
};

export const getFilterById = (id: number): Promise<Filter | undefined> => {
  return new Promise((resolve, reject) => {
    db.get<Filter>('SELECT * FROM filters WHERE id = ?', [id], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

export const createFilter = async (filter: CreateFilterDto & { user_id?: number }): Promise<number> => {
  return new Promise((resolve, reject) => {
    const stmt = db.prepare(
      'INSERT INTO filters (name, description, author, user_id, is_public, status) VALUES (?, ?, ?, ?, ?, ?)'
    );
    stmt.run(
      filter.name, 
      filter.description, 
      filter.author, 
      filter.user_id || null,
      filter.is_public !== false ? 1 : 0,
      'pending',
      function (err) {
        if (err) reject(err);
        else resolve(this.lastID as number);
      }
    );
    stmt.finalize();
  }).then((id) => {
    filterCache.invalidate();
    countCache.invalidate();
    return id;
  });
};

export const updateFilter = async (id: number, filter: UpdateFilterDto): Promise<boolean> => {
  const fields: string[] = [];
  const values: any[] = [];

  if (filter.name !== undefined) {
    fields.push('name = ?');
    values.push(filter.name);
  }
  if (filter.description !== undefined) {
    fields.push('description = ?');
    values.push(filter.description);
  }
  if (filter.author !== undefined) {
    fields.push('author = ?');
    values.push(filter.author);
  }
  if (filter.is_public !== undefined) {
    fields.push('is_public = ?');
    values.push(filter.is_public ? 1 : 0);
  }

  if (fields.length === 0) {
    return Promise.resolve(false);
  }

  fields.push('updated_at = CURRENT_TIMESTAMP');
  values.push(id);

  const success = await new Promise<boolean>((resolve, reject) => {
    const stmt = db.prepare(`UPDATE filters SET ${fields.join(', ')} WHERE id = ?`);
    stmt.run(...values, function (err) {
      if (err) reject(err);
      else resolve((this.changes as number) > 0);
    });
    stmt.finalize();
  });

  if (success) {
    filterCache.invalidate();
  }

  return success;
};

export const updateFilterPaths = async (id: number, codePath: string, wasmPath: string, jsPath: string, status: string): Promise<boolean> => {
  const success = await new Promise<boolean>((resolve, reject) => {
    const stmt = db.prepare(
      'UPDATE filters SET code_path = ?, wasm_path = ?, js_path = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
    );
    stmt.run(codePath, wasmPath, jsPath, status, id, function (err) {
      if (err) reject(err);
      else resolve((this.changes as number) > 0);
    });
    stmt.finalize();
  });

  if (success) {
    filterCache.invalidate();
  }

  return success;
};

export const deleteFilter = async (id: number): Promise<boolean> => {
  const success = await new Promise<boolean>((resolve, reject) => {
    db.run('DELETE FROM filters WHERE id = ?', [id], function (err) {
      if (err) reject(err);
      else resolve((this.changes as number) > 0);
    });
  });

  if (success) {
    filterCache.invalidate();
    countCache.invalidate();
  }

  return success;
};

export const upsertUser = async (githubUser: GithubUser, accessToken: string): Promise<User> => {
  return new Promise((resolve, reject) => {
    db.get<User>('SELECT * FROM users WHERE github_id = ?', [githubUser.id], (err, existingUser) => {
      if (err) {
        reject(err);
        return;
      }

      if (existingUser) {
        const stmt = db.prepare(
          'UPDATE users SET username = ?, avatar_url = ?, email = ?, access_token = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
        );
        stmt.run(
          githubUser.login,
          githubUser.avatar_url,
          githubUser.email || null,
          accessToken,
          existingUser.id,
          function (err) {
            if (err) reject(err);
            else {
              db.get<User>('SELECT * FROM users WHERE id = ?', [existingUser.id], (err, user) => {
                if (err) reject(err);
                else resolve(user!);
              });
            }
          }
        );
        stmt.finalize();
      } else {
        const stmt = db.prepare(
          'INSERT INTO users (github_id, username, avatar_url, email, access_token) VALUES (?, ?, ?, ?, ?)'
        );
        stmt.run(
          githubUser.id,
          githubUser.login,
          githubUser.avatar_url,
          githubUser.email || null,
          accessToken,
          function (err) {
            if (err) reject(err);
            else {
              db.get<User>('SELECT * FROM users WHERE id = ?', [this.lastID], (err, user) => {
                if (err) reject(err);
                else resolve(user!);
              });
            }
          }
        );
        stmt.finalize();
      }
    });
  });
};

export const getUserById = (id: number): Promise<User | undefined> => {
  return new Promise((resolve, reject) => {
    db.get<User>('SELECT id, github_id, username, avatar_url, email, created_at, updated_at FROM users WHERE id = ?', [id], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

export const createSession = async (userId: number): Promise<Session> => {
  const sessionId = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  return new Promise((resolve, reject) => {
    const stmt = db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)');
    stmt.run(sessionId, userId, expiresAt, function (err) {
      if (err) reject(err);
      else {
        resolve({ id: sessionId, user_id: userId, expires_at: expiresAt, created_at: new Date().toISOString() });
      }
    });
    stmt.finalize();
  });
};

export const getSessionById = (sessionId: string): Promise<Session | undefined> => {
  return new Promise((resolve, reject) => {
    db.get<Session>('SELECT * FROM sessions WHERE id = ?', [sessionId], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

export const deleteSession = async (sessionId: string): Promise<boolean> => {
  return new Promise((resolve, reject) => {
    db.run('DELETE FROM sessions WHERE id = ?', [sessionId], function (err) {
      if (err) reject(err);
      else resolve((this.changes as number) > 0);
    });
  });
};

export const cleanupExpiredSessions = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    db.run('DELETE FROM sessions WHERE expires_at < ?', [new Date().toISOString()], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
};
