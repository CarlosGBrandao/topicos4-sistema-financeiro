import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import routes from './routes/index.js';
import prisma from './lib/prisma.js';
import bcrypt from 'bcryptjs';

const app = express();

const { PORT = 4000, WEB_ORIGIN } = process.env;
const corsOrigin =
  WEB_ORIGIN && WEB_ORIGIN.length > 0
    ? WEB_ORIGIN === '*'
      ? true
      : WEB_ORIGIN.split(',').map((s) => s.trim())
    : ['http://localhost:5173'];

app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(morgan('dev'));

app.get('/health', (req, res) => {
  res.json({ data: { status: 'ok' }, error: null });
});

app.use(routes);

app.use((err, req, res, _next) => {
  const status = err.status || 500;
  res.status(status).json({ data: null, error: err.message || 'Erro interno do servidor' });
});

app.use((req, res) => {
  res.status(404).json({ data: null, error: 'Rota não encontrada' });
});

async function ensureCeoUser() {
  const { CEO_EMAIL, CEO_PASSWORD } = process.env;
  if (!CEO_EMAIL || !CEO_PASSWORD) return;
  const exists = await prisma.user.findUnique({ where: { email: CEO_EMAIL } });
  if (!exists) {
    const hash = await bcrypt.hash(CEO_PASSWORD, 10);
    await prisma.user.create({ data: { email: CEO_EMAIL, passwordHash: hash, name: 'CEO', role: 'ADMIN' } });
    console.log('CEO criado:', CEO_EMAIL);
  }
}

ensureCeoUser().finally(() => {
  app.listen(PORT, () => {
    console.log(`API Banco Amigão ouvindo na porta ${PORT}`);
  });
});
