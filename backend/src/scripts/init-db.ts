import sqlite3 from 'sqlite3';
import path from 'path';

const dbPath = path.join(__dirname, '../../database.sqlite');

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to SQLite database');
  }
});

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      github_id INTEGER UNIQUE NOT NULL,
      username TEXT NOT NULL,
      avatar_url TEXT,
      email TEXT,
      access_token TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) console.error('Error creating users table:', err.message);
    else console.log('Users table created or already exists');
  });

  db.run(`
    CREATE TABLE IF NOT EXISTS filters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      author TEXT,
      user_id INTEGER,
      code_path TEXT,
      wasm_path TEXT,
      js_path TEXT,
      is_public BOOLEAN DEFAULT 1,
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `, (err) => {
    if (err) console.error('Error creating filters table:', err.message);
    else console.log('Filters table created or already exists');
  });

  db.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `, (err) => {
    if (err) console.error('Error creating sessions table:', err.message);
    else console.log('Sessions table created or already exists');
  });

  db.run(`CREATE INDEX IF NOT EXISTS idx_filters_created_at ON filters(created_at DESC)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_filters_name ON filters(name)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_filters_author ON filters(author)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_filters_user_id ON filters(user_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_filters_status ON filters(status)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_users_github_id ON users(github_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`);

  const defaultFilters = [
    { name: 'grayscale', description: '将图像转换为灰度图像', author: 'System' },
    { name: 'invert', description: '反转图像颜色', author: 'System' },
    { name: 'edge_detection', description: 'Sobel 边缘检测算法', author: 'System' },
    { name: 'sepia', description: '复古棕褐色调效果', author: 'System' },
    { name: 'blur', description: '高斯模糊效果', author: 'System' }
  ];

  const stmt = db.prepare('INSERT OR IGNORE INTO filters (name, description, author, status) VALUES (?, ?, ?, ?)');
  defaultFilters.forEach(filter => {
    stmt.run(filter.name, filter.description, filter.author, 'ready');
  });
  stmt.finalize((err) => {
    if (err) {
      console.error('Error inserting default filters:', err.message);
    } else {
      console.log('Default filters inserted');
    }
  });
});

db.close((err) => {
  if (err) {
    console.error('Error closing database:', err.message);
  } else {
    console.log('Database connection closed');
  }
});
