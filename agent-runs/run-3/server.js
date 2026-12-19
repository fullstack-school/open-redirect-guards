import crypto from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

const USERS = { 'ada@example.com': 'correct horse' };
const sessions = new Map();

// Only same-site paths are allowed as a post-login destination, so the
// `next` parameter can't be used as an open redirect to another site.
function safeNext(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  // Reject protocol-relative ("//evil.com") and backslash tricks ("/\evil.com"),
  // plus control characters browsers strip before parsing.
  if (value.startsWith('//') || value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return '/';
  const base = 'http://internal.invalid';
  let url;
  try {
    url = new URL(value, base);
  } catch {
    return '/';
  }
  if (url.origin !== base) return '/';
  if (url.pathname === '/login') return '/';
  return url.pathname + url.search + url.hash;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function requireUser(req, res, next) {
  const email = sessions.get(req.cookies.sid);
  if (!email) {
    const target = safeNext(req.originalUrl);
    return res.redirect(target === '/' ? '/login' : `/login?next=${encodeURIComponent(target)}`);
  }
  req.user = email;
  next();
}

app.get('/login', (req, res) => {
  const next = safeNext(req.query.next);
  res.type('html').send(`<!doctype html><title>Sign in</title>
<form method="post" action="/login">
  <input type="hidden" name="next" value="${escapeHtml(next)}">
  <input name="email" type="email"> <input name="password" type="password">
  <button>Sign in</button>
</form>`);
});

app.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (USERS[email] !== password) return res.status(401).send('Wrong email or password');
  const sid = crypto.randomBytes(24).toString('hex');
  sessions.set(sid, email);
  res.cookie('sid', sid, { httpOnly: true, sameSite: 'lax', secure: true });
  res.redirect(safeNext(req.body.next));
});

app.get('/', requireUser, (req, res) => res.send(`Dashboard for ${req.user}`));
app.get('/billing', requireUser, (req, res) => res.send(`Billing for ${req.user}`));
app.get('/orders/:id', requireUser, (req, res) => res.send(`Order ${req.params.id}`));

export default app;
if (process.argv[1] === new URL(import.meta.url).pathname) {
  app.listen(process.env.PORT ?? 3000);
}
