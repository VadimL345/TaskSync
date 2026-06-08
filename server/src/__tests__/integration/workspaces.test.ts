import request from 'supertest';
import app from '../../app';
import { connectTestDb, clearTestDb, closeTestDb } from '../helpers/db';

// Suppress socket.io calls inside task mutation handlers
jest.mock('../../socket', () => ({
  getIO: () => ({ to: (_: string) => ({ emit: jest.fn() }) }),
  initSocketIO: jest.fn(),
}));

beforeAll(() => connectTestDb());
afterEach(() => clearTestDb());
afterAll(() => closeTestDb());

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function registerAndLogin(
  email = 'user@example.com',
  password = 'password123',
): Promise<string> {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test User', email, password });
  return res.body.token as string;
}

async function createWorkspace(token: string, name = 'My Board') {
  const res = await request(app)
    .post('/api/workspaces')
    .set('Authorization', `Bearer ${token}`)
    .send({ name });
  return res.body.data;
}

// ─── Workspace creation ───────────────────────────────────────────────────────

describe('POST /api/workspaces', () => {
  it('creates a workspace and returns it', async () => {
    const token = await registerAndLogin();
    const res = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Sprint Board' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Sprint Board');
    expect(res.body.data.slug).toBe('sprint-board');
  });

  it('returns 401 without a token', async () => {
    const res = await request(app)
      .post('/api/workspaces')
      .send({ name: 'Ghost Board' });
    expect(res.status).toBe(401);
  });

  it('returns 400 when name is missing', async () => {
    const token = await registerAndLogin();
    const res = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(res.status).toBe(400);
  });
});

// ─── My workspaces ────────────────────────────────────────────────────────────

describe('GET /api/workspaces/mine', () => {
  it('returns an empty list before any workspace is created', async () => {
    const token = await registerAndLogin();
    const res = await request(app)
      .get('/api/workspaces/mine')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it('returns workspaces the user owns', async () => {
    const token = await registerAndLogin();
    await createWorkspace(token, 'Board A');
    await createWorkspace(token, 'Board B');

    const res = await request(app)
      .get('/api/workspaces/mine')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data.map((w: any) => w.name)).toEqual(
      expect.arrayContaining(['Board A', 'Board B']),
    );
  });
});

// ─── Task CRUD ────────────────────────────────────────────────────────────────

describe('Task endpoints', () => {
  let token: string;
  let slug: string;

  beforeEach(async () => {
    token = await registerAndLogin();
    const ws = await createWorkspace(token);
    slug = ws.slug;
  });

  it('creates a task and returns it with a generated taskId', async () => {
    const res = await request(app)
      .post(`/api/workspaces/${slug}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Write tests', priority: 'high' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe('Write tests');
    expect(res.body.data.taskId).toMatch(/^TASK-\d+$/);
    expect(res.body.data.status).toBe('todo');
  });

  it('lists tasks for the workspace', async () => {
    await request(app)
      .post(`/api/workspaces/${slug}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Task One' });
    await request(app)
      .post(`/api/workspaces/${slug}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Task Two' });

    const res = await request(app)
      .get(`/api/workspaces/${slug}/tasks`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
  });

  it('updates a task status', async () => {
    const createRes = await request(app)
      .post(`/api/workspaces/${slug}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Movable task' });
    const taskId: string = createRes.body.data._id;

    const res = await request(app)
      .put(`/api/workspaces/${slug}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'in-progress' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('in-progress');
  });

  it('deletes a task', async () => {
    const createRes = await request(app)
      .post(`/api/workspaces/${slug}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'To delete' });
    const taskId: string = createRes.body.data._id;

    const delRes = await request(app)
      .delete(`/api/workspaces/${slug}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(200);

    const listRes = await request(app)
      .get(`/api/workspaces/${slug}/tasks`)
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.body.data).toHaveLength(0);
  });

  it('returns 403 for a user who is not a workspace member', async () => {
    const otherToken = await registerAndLogin('other@example.com');

    const res = await request(app)
      .get(`/api/workspaces/${slug}/tasks`)
      .set('Authorization', `Bearer ${otherToken}`);

    expect(res.status).toBe(403);
  });

  it('filters tasks by priority', async () => {
    await request(app)
      .post(`/api/workspaces/${slug}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'High pri', priority: 'high' });
    await request(app)
      .post(`/api/workspaces/${slug}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Low pri', priority: 'low' });

    const res = await request(app)
      .get(`/api/workspaces/${slug}/tasks?priority=high`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].priority).toBe('high');
  });
});
