import { Request, Response, NextFunction } from 'express';
import { getSessionById, getUserById, cleanupExpiredSessions } from '../db';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        github_id: number;
        username: string;
        avatar_url?: string;
        email?: string;
      };
    }
  }
}

export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  const sessionId = req.headers.authorization?.replace('Bearer ', '');
  
  if (!sessionId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    await cleanupExpiredSessions();
    const session = await getSessionById(sessionId);
    
    if (!session) {
      return res.status(401).json({ error: 'Invalid session' });
    }

    if (new Date(session.expires_at) < new Date()) {
      return res.status(401).json({ error: 'Session expired' });
    }

    const user = await getUserById(session.user_id);
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    req.user = {
      id: user.id,
      github_id: user.github_id,
      username: user.username,
      avatar_url: user.avatar_url,
      email: user.email
    };

    next();
  } catch (error) {
    console.error('Auth error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};

export const optionalAuthenticate = async (req: Request, res: Response, next: NextFunction) => {
  const sessionId = req.headers.authorization?.replace('Bearer ', '');
  
  if (!sessionId) {
    return next();
  }

  try {
    const session = await getSessionById(sessionId);
    if (session && new Date(session.expires_at) > new Date()) {
      const user = await getUserById(session.user_id);
      if (user) {
        req.user = {
          id: user.id,
          github_id: user.github_id,
          username: user.username,
          avatar_url: user.avatar_url,
          email: user.email
        };
      }
    }
    next();
  } catch (error) {
    next();
  }
};
