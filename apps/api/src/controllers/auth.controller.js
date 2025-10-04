import jwt from 'jsonwebtoken';

export function login(req, res) {
 console.log('--- NOVA TENTATIVA DE LOGIN ---'); // <--- ADICIONE ESTA LINHA
  console.log('EMAIL lido do .env:', process.env.CEO_EMAIL); // <--- E ESTA
  console.log('SENHA lida do .env:', process.env.CEO_PASSWORD); // <--- E ESTA
  const { email, password } = req.body || {};
  const { CEO_EMAIL, CEO_PASSWORD, JWT_SECRET } = process.env;

  const ok = (email && password) && (email === CEO_EMAIL && password === CEO_PASSWORD);
  if (!ok) return res.status(401).json({ data: null, error: 'Credenciais inválidas' });

  const token = jwt.sign(
    { sub: 'ceo', email: CEO_EMAIL, name: 'Sr. Money', role: 'CEO' },
    JWT_SECRET,
    { expiresIn: '8h' }
  );

  return res.json({
    data: { token, user: { id: 'ceo', name: 'Sr. Money', email: CEO_EMAIL, role: 'CEO' } },
    error: null
  });
}
