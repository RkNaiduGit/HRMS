import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { login as loginApi } from '../api/auth';
import toast from 'react-hot-toast';
import { Lock, Mail, Eye, EyeOff, Sun, Moon, ArrowRight, Sparkles } from 'lucide-react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await loginApi({ email, password });
      login(res.data.user, res.data.token);
      toast.success(`Welcome back, ${res.data.user.name}!`);
      const role = res.data.user.role;
      navigate(role === 'employee' ? '/employees' : '/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed. Check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* Grid overlay */}
      <div className="login-grid" aria-hidden="true" />

      {/* Theme toggle */}
      <div className="login-theme-toggle">
        <button className="btn-theme" onClick={toggleTheme} title={isDark ? 'Light Mode' : 'Dark Mode'} aria-label="Toggle theme">
          {isDark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>

      <div className="login-card">
        {/* Logo / Brand */}
        <div className="login-logo">
          <img src="/Cabptoid.svg" alt="Logo" style={{ width: 100, height: 100, marginBottom: 12 }} />
          <h1>Cabptoid Solutions</h1>
          <p>Enterprise Human Resource Management</p>
        </div>

        {/* Form */}
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          {/* Email */}
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">Email Address</label>
            <div style={{ position: 'relative' }}>
              <Mail
                size={15}
                style={{
                  position: 'absolute', left: 13, top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)', pointerEvents: 'none',
                }}
              />
              <input
                id="login-email"
                type="email"
                className="form-control"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                style={{ paddingLeft: 40 }}
              />
            </div>
          </div>

          {/* Password */}
          <div className="form-group">
            <label className="form-label" htmlFor="login-password">Password</label>
            <div style={{ position: 'relative' }}>
              <Lock
                size={15}
                style={{
                  position: 'absolute', left: 13, top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)', pointerEvents: 'none',
                }}
              />
              <input
                id="login-password"
                type={showPwd ? 'text' : 'password'}
                className="form-control"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                style={{ paddingLeft: 40, paddingRight: 40 }}
              />
              <button
                type="button"
                aria-label={showPwd ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute', right: 11, top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none', border: 'none',
                  cursor: 'pointer', color: 'var(--text-muted)',
                  display: 'flex', padding: 4,
                  transition: 'color .15s',
                }}
                onMouseEnter={e => e.currentTarget.style.color = 'var(--accent)'}
                onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                onClick={() => setShowPwd(!showPwd)}
              >
                {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {/* Submit */}
          <button
            id="login-btn"
            type="submit"
            className="btn btn-primary login-btn"
            disabled={loading}
            style={{ marginTop: 4 }}
          >
            {loading ? (
              <>
                <span style={{
                  width: 15, height: 15, border: '2px solid rgba(255,255,255,.3)',
                  borderTopColor: '#fff', borderRadius: '50%',
                  display: 'inline-block',
                  animation: 'spin 0.7s linear infinite',
                }} />
                Signing in...
              </>
            ) : (
              <>Sign In <ArrowRight size={15} /></>
            )}
          </button>

          {/* Sign Up link */}
          <p style={{
            textAlign: 'center', marginTop: 20, fontSize: 13.5,
            color: 'var(--text-secondary)',
          }}>
            Don&apos;t have an account?{' '}
            <Link to="/register" style={{
              color: 'var(--accent)', fontWeight: 600,
              textDecoration: 'none',
            }}>
              Create account
            </Link>
          </p>
        </form>


        {/* <div className="login-hint">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 8, fontWeight: 650, fontSize: 11.5, letterSpacing: '.3px', textTransform: 'uppercase', opacity: .7 }}>
            <Sparkles size={11} /> Demo Credentials
          </div>
          Admin: <code>admin@hrms.com</code> / <code>Admin@123</code><br />
          HR: <code>hr@hrms.com</code> / <code>Hr@12345</code>
        </div> */}
      </div>

      {/* Spinner keyframe inline */}
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
