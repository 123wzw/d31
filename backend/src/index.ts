import express from 'express';
import cors from 'cors';
import path from 'path';
import axios from 'axios';
import {
  getAllFilters,
  getFilterById,
  createFilter,
  updateFilter,
  updateFilterPaths,
  deleteFilter,
  upsertUser,
  createSession,
  deleteSession,
  getUserById
} from './db';
import { CreateFilterDto, UpdateFilterDto, GithubUser } from './types';
import { authenticate, optionalAuthenticate } from './middleware/auth';
import { compileFilter, deleteFilterFiles, getFilterCode } from './services/compiler';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));

app.use('/wasm', express.static(path.join(__dirname, '../../frontend/public/wasm')));
app.use('/storage', express.static(path.join(__dirname, '../storage')));

const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID || 'Ov23liqC8MqQJjF8UqYf';
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || 'your-secret-here';
const GITHUB_CALLBACK_URL = process.env.GITHUB_CALLBACK_URL || 'http://localhost:5000/api/auth/github/callback';

app.get('/api/auth/github', (req, res) => {
  const authUrl = `https://github.com/login/oauth/authorize?client_id=${GITHUB_CLIENT_ID}&redirect_uri=${GITHUB_CALLBACK_URL}&scope=user:email`;
  res.json({ authUrl });
});

app.get('/api/auth/github/callback', async (req, res) => {
  try {
    const { code } = req.query;

    if (!code) {
      return res.status(400).json({ error: 'Missing code parameter' });
    }

    const tokenResponse = await axios.post(
      'https://github.com/login/oauth/access_token',
      {
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        code: code as string,
        redirect_uri: GITHUB_CALLBACK_URL
      },
      { headers: { Accept: 'application/json' } }
    );

    const accessToken = tokenResponse.data.access_token;

    const userResponse = await axios.get<GithubUser>('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    let email: string | undefined;
    try {
      const emailResponse = await axios.get<{ email: string; primary: boolean }[]>(
        'https://api.github.com/user/emails',
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      const primaryEmail = emailResponse.data.find(e => e.primary);
      email = primaryEmail?.email;
    } catch (e) {
    }

    const user = await upsertUser({
      ...userResponse.data,
      email
    }, accessToken);

    const session = await createSession(user.id);

    res.redirect(`http://localhost:3000/auth/callback?session_id=${session.id}&username=${encodeURIComponent(user.username)}&avatar=${encodeURIComponent(user.avatar_url || '')}`);
  } catch (error: any) {
    console.error('GitHub auth error:', error.response?.data || error.message);
    res.redirect(`http://localhost:3000/auth/callback?error=${encodeURIComponent(error.message)}`);
  }
});

app.post('/api/auth/logout', authenticate, async (req, res) => {
  try {
    const sessionId = req.headers.authorization?.replace('Bearer ', '');
    if (sessionId) {
      await deleteSession(sessionId);
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Logout failed' });
  }
});

app.get('/api/auth/me', authenticate, async (req, res) => {
  try {
    res.json(req.user);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get user info' });
  }
});

app.get('/api/filters', optionalAuthenticate, async (req, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const search = req.query.search as string;
    const author = req.query.author as string;
    const userId = req.query.user_id ? parseInt(req.query.user_id as string) : undefined;
    const status = req.query.status as string;

    const result = await getAllFilters({
      page,
      limit,
      search: search || undefined,
      author: author || undefined,
      userId: userId !== undefined ? userId : (req.user?.id),
      status: status || undefined
    });

    res.json(result);
  } catch (error) {
    console.error('Get filters error:', error);
    res.status(500).json({ error: 'Failed to fetch filters' });
  }
});

app.get('/api/filters/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const filter = await getFilterById(id);
    if (filter) {
      res.json(filter);
    } else {
      res.status(404).json({ error: 'Filter not found' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch filter' });
  }
});

app.get('/api/filters/:id/code', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const filter = await getFilterById(id);
    
    if (!filter) {
      return res.status(404).json({ error: 'Filter not found' });
    }

    if (!filter.code_path) {
      return res.status(404).json({ error: 'Code not found' });
    }

    const code = await getFilterCode(path.basename(filter.code_path));
    if (!code) {
      return res.status(404).json({ error: 'Code file not found' });
    }

    res.json({ code });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch filter code' });
  }
});

app.post('/api/filters', authenticate, async (req, res) => {
  try {
    const { name, description, code, is_public } = req.body as CreateFilterDto & { code: string; is_public?: boolean };

    if (!name || !description || !code) {
      return res.status(400).json({ error: 'Name, description, and code are required' });
    }

    const id = await createFilter({
      name,
      description,
      author: req.user!.username,
      user_id: req.user!.id,
      is_public
    });

    res.status(202).json({ id, message: 'Filter queued for compilation', status: 'compiling' });

    setImmediate(async () => {
      try {
        const result = await compileFilter(`filter_${id}`, code);
        if (result.success && result.wasmPath && result.jsPath && result.codePath) {
          await updateFilterPaths(id, result.codePath, result.wasmPath, result.jsPath, 'ready');
        } else {
          await updateFilterPaths(id, '', '', '', 'failed');
          console.error('Compilation failed for filter', id, result.error);
        }
      } catch (e) {
        console.error('Compilation error:', e);
        await updateFilterPaths(id, '', '', '', 'failed');
      }
    });
  } catch (error: any) {
    console.error('Create filter error:', error);
    if (error.message?.includes('UNIQUE constraint')) {
      res.status(409).json({ error: 'Filter name already exists' });
    } else {
      res.status(500).json({ error: 'Failed to create filter' });
    }
  }
});

app.put('/api/filters/:id', authenticate, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const filter = await getFilterById(id);

    if (!filter) {
      return res.status(404).json({ error: 'Filter not found' });
    }

    if (filter.user_id !== req.user!.id) {
      return res.status(403).json({ error: 'Permission denied' });
    }

    const updateData = req.body as UpdateFilterDto;
    const success = await updateFilter(id, {
      name: updateData.name,
      description: updateData.description,
      author: req.user!.username,
      is_public: updateData.is_public
    });

    if (success) {
      const updated = await getFilterById(id);
      res.json(updated);
    } else {
      res.status(500).json({ error: 'Failed to update filter' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to update filter' });
  }
});

app.delete('/api/filters/:id', authenticate, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const filter = await getFilterById(id);

    if (!filter) {
      return res.status(404).json({ error: 'Filter not found' });
    }

    if (filter.user_id !== req.user!.id) {
      return res.status(403).json({ error: 'Permission denied' });
    }

    await deleteFilterFiles(`filter_${id}`);
    const success = await deleteFilter(id);

    if (success) {
      res.json({ message: 'Filter deleted successfully' });
    } else {
      res.status(500).json({ error: 'Failed to delete filter' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete filter' });
  }
});

app.get('/api/wasm/download', (req, res) => {
  res.json({
    message: 'Wasm module files available for download',
    systemFilters: [
      { name: 'grayscale', path: '/wasm/wasm_filters_bg.wasm' },
      { name: 'invert', path: '/wasm/wasm_filters_bg.wasm' },
      { name: 'edge_detection', path: '/wasm/wasm_filters_bg.wasm' },
      { name: 'sepia', path: '/wasm/wasm_filters_bg.wasm' },
      { name: 'blur', path: '/wasm/wasm_filters_bg.wasm' }
    ]
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
