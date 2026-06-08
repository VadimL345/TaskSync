import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth';
import workspaceRoutes from './routes/workspaces';
import integrationRoutes from './routes/integrations';
import webhookRoutes from './routes/webhooks';

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
    }
  }
}

const app: Express = express();

app.set('trust proxy', 1);
app.use(helmet());
const allowedOrigins = [
  'http://localhost:5173',
  process.env.FRONTEND_URL,
].filter(Boolean) as string[];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(cookieParser());

app.use(express.json({
  verify: (req: Request, _res: Response, buf: Buffer) => { req.rawBody = buf; },
}));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again in 15 minutes.' },
});

const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Webhook rate limit exceeded.' },
});

app.get('/', (_req: Request, res: Response) => { res.send('Task Manager API is running'); });

app.use('/api/auth',         authLimiter,    authRoutes);
app.use('/api/workspaces',                   workspaceRoutes);
app.use('/api/integrations',                 integrationRoutes);
app.use('/api/webhooks',     webhookLimiter, webhookRoutes);

export default app;
