require('dotenv').config();
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { initDB } = require('./db');
const authRoutes = require('./routes/auth');
const casesRoutes = require('./routes/cases');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 4200;

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
    }
  }
}));

const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'https://casescore.waluthmkt.com.br').split(',');
app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Aguarde 15 minutos e tente novamente.' }
});

const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Aguarde 15 minutos.' }
});

app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/cases', casesRoutes);
app.use('/api/admin/login', adminLoginLimiter);
app.use('/api/admin', adminRoutes);

app.get('/entrar', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/superadmin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'superadmin.html')));
app.get('/bem-vindo', (req, res) => res.sendFile(path.join(__dirname, 'public', 'bem-vindo.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, 'public', 'dashboard.html')));
app.get('/novo-caso', (req, res) => res.sendFile(path.join(__dirname, 'public', 'novo-caso.html')));
app.get('/caso/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'caso.html')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'landing.html')));

initDB();
app.listen(PORT, () => console.log(`CaseScore rodando na porta ${PORT}`));
