import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import routes from './routes/index.js';

const app = express();

const { PORT = 4000, WEB_ORIGIN = '*' } = process.env;

app.use(cors({ origin: WEB_ORIGIN === '*' ? true : WEB_ORIGIN.split(','), credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(morgan('dev'));

app.get('/health', (req, res) => {
  res.json({ data: { status: 'ok' }, error: null });
});

app.use(routes);

app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ data: null, error: err.message || 'Erro interno do servidor' });
});

app.use((req, res) => {
  res.status(404).json({ data: null, error: 'Rota não encontrada' });
});

app.listen(PORT, () => {
  console.log(`API Banco Amigão ouvindo na porta ${PORT}`);
});
