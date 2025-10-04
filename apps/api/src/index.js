import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import routes from './routes/index.js';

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

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  const status = err.status || 500;
  res.status(status).json({ data: null, error: err.message || 'Erro interno do servidor' });
});

app.use((req, res) => {
  res.status(404).json({ data: null, error: 'Rota não encontrada' });
});

app.listen(PORT, () => {
  console.log(`API Banco Amigão ouvindo na porta ${PORT}`);
});
