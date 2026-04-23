import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { register as registerApi } from '../api/auth';
import api from '../api/axiosInstance';
import toast from 'react-hot-toast';
import {
  User, Mail, Lock, Eye, EyeOff, Sun, Moon,
  ArrowRight, ArrowLeft, BadgeCheck, Phone,
  CreditCard, Building2, Briefcase, DollarSign,
  CalendarDays, Activity, CheckCircle2, KeyRound,
} from 'lucide-react';

/* ─── helpers ────────────────────────────────────────────────────────────── */
const ICON_STYLE = {
  position: 'absolute', left: 13, top: '50%',
  transform: 'translateY(-50%)',
  color: 'var(--text-muted)', pointerEvents: 'none',
};

function PasswordStrength({ password }) {
  if (!password) return null;
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong', 'Very strong'];
  const colors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#10b981', '#6366f1'];
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', gap: 4 }}>
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} style={{
            flex: 1, height: 3, borderRadius: 4,
            background: i <= score ? colors[score] : 'var(--border)',
            transition: 'background .3s',
          }} />
        ))}
      </div>
      <span style={{ fontSize: 11, color: colors[score], fontWeight: 600, marginTop: 4, display: 'block' }}>
        {labels[score]}
      </span>
    </div>
  );
}

function StepIndicator({ step }) {
  const steps = ['Personal', 'Employment', 'Password'];
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0, marginBottom: 28 }}>
      {steps.map((label, i) => {
        const idx = i + 1;
        const active = idx === step;
        const done = idx < step;
        return (
          <div key={idx} style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{
              width: 30, height: 30, borderRadius: '50%', display: 'flex',
              alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700,
              background: done || active ? 'var(--accent)' : 'var(--border)',
              color: done || active ? '#fff' : 'var(--text-muted)',
              boxShadow: active ? '0 0 0 3px rgba(99,102,241,.25)' : 'none',
              transition: 'all .3s',
            }}>
              {done ? <CheckCircle2 size={14} /> : idx}
            </div>
            <span style={{
              fontSize: 11, fontWeight: 600, marginLeft: 6,
              color: active ? 'var(--accent)' : done ? 'var(--text-secondary)' : 'var(--text-muted)',
              transition: 'color .3s',
            }}>
              {label}
            </span>
            {i < steps.length - 1 && (
              <div style={{
                width: 36, height: 2, borderRadius: 2, margin: '0 10px',
                background: done ? 'var(--accent)' : 'var(--border)',
                transition: 'background .3s',
              }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ─── defaults ───────────────────────────────────────────────────────────── */
const EMPTY = {
  // Step 1 — Personal
  emp_code: '', first_name: '', last_name: '', email: '',
  phone: '', national_id: '',
  // Step 2 — Employment
  department_id: '', position: '', salary: '', join_date: '', status: 'Active',
  // Step 3 — Password
  password: '', confirm: '',
};

/* ─── component ──────────────────────────────────────────────────────────── */
export default function Register() {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(EMPTY);
  const [showPwd, setShowPwd] = useState(false);
  const [showCfm, setShowCfm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [depts, setDepts] = useState([]);

  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/departments/public')
      .then(r => setDepts(r.data || []))
      .catch(() => { });
  }, []);

  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));

  /* ── validations ── */
  const validateStep1 = () => {
    if (!form.first_name.trim()) { toast.error('First name is required.'); return false; }
    if (!form.last_name.trim()) { toast.error('Last name is required.'); return false; }
    if (!form.email.trim()) { toast.error('Email is required.'); return false; }
    if (!form.emp_code.trim()) { toast.error('Employee code is required.'); return false; }
    return true;
  };

  // Step 2 (employment) has no required fields — always advance
  const validateStep3 = () => {
    if (!form.password || form.password.length < 6) {
      toast.error('Password must be at least 6 characters.'); return false;
    }
    if (form.password !== form.confirm) {
      toast.error('Passwords do not match.'); return false;
    }
    return true;
  };

  const next = () => {
    if (step === 1 && !validateStep1()) return;
    setStep(s => s + 1);
  };
  const back = () => setStep(s => s - 1);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateStep3()) return;
    setLoading(true);
    try {
      const payload = {
        password: form.password,
        emp_code: form.emp_code.trim(),
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        national_id: form.national_id.trim() || undefined,
        department_id: form.department_id ? Number(form.department_id) : undefined,
        position: form.position.trim() || undefined,
        salary: form.salary ? Number(form.salary) : undefined,
        join_date: form.join_date || undefined,
        status: form.status || 'Active',
      };
      const res = await registerApi(payload);
      login(res.data.user, res.data.token);
      toast.success(`Welcome, ${res.data.user.name}! Your account is ready.`);
      navigate('/employees');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const pwdBtn = {
    position: 'absolute', right: 11, top: '50%',
    transform: 'translateY(-50%)',
    background: 'none', border: 'none',
    cursor: 'pointer', color: 'var(--text-muted)',
    display: 'flex', padding: 4, transition: 'color .15s',
  };

  /* ── render ── */
  return (
    <div className="login-page">
      <div className="login-grid" aria-hidden="true" />

      {/* Theme toggle */}
      <div className="login-theme-toggle">
        <button className="btn-theme" onClick={toggleTheme}
          title={isDark ? 'Light Mode' : 'Dark Mode'} aria-label="Toggle theme">
          {isDark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>

      <div className="login-card" style={{ maxWidth: 500, padding: '40px 44px' }}>
        {/* Brand */}
        <div className="login-logo" style={{ marginBottom: 8 }}>
          <img src="/Cabptoid.svg" alt="Logo" style={{ width: 100, height: 100, marginBottom: 12 }} />
          <h1>Cabptoid Solutions</h1>
          <p>Enterprise Human Resource Management</p>
        </div>

        <StepIndicator step={step} />

        <form
          className="login-form"
          onSubmit={step === 3 ? handleSubmit : (e) => { e.preventDefault(); next(); }}
          noValidate
        >

          {/* ══════════════════ STEP 1 — Personal ══════════════════ */}
          {step === 1 && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-fname">First Name *</label>
                  <div style={{ position: 'relative' }}>
                    <User size={15} style={ICON_STYLE} />
                    <input id="reg-fname" type="text" className="form-control"
                      placeholder="John" value={form.first_name}
                      onChange={set('first_name')} required
                      style={{ paddingLeft: 40 }} />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-lname">Last Name *</label>
                  <div style={{ position: 'relative' }}>
                    <User size={15} style={ICON_STYLE} />
                    <input id="reg-lname" type="text" className="form-control"
                      placeholder="Smith" value={form.last_name}
                      onChange={set('last_name')} required
                      style={{ paddingLeft: 40 }} />
                  </div>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-email">Work Email *</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={15} style={ICON_STYLE} />
                  <input id="reg-email" type="email" className="form-control"
                    placeholder="you@company.com" value={form.email}
                    onChange={set('email')} required autoComplete="email"
                    style={{ paddingLeft: 40 }} />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-empcode">Employee Code *</label>
                <div style={{ position: 'relative' }}>
                  <BadgeCheck size={15} style={ICON_STYLE} />
                  <input id="reg-empcode" type="text" className="form-control"
                    placeholder="e.g. EMP-001" value={form.emp_code}
                    onChange={set('emp_code')} required autoComplete="off"
                    style={{ paddingLeft: 40 }} />
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, display: 'block' }}>
                  A unique ID you&apos;ll be assigned in the system. Choose carefully — it cannot be changed.
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-phone">Phone</label>
                  <div style={{ position: 'relative' }}>
                    <Phone size={15} style={ICON_STYLE} />
                    <input id="reg-phone" type="tel" className="form-control"
                      placeholder="+91 98765 43210" value={form.phone}
                      onChange={set('phone')}
                      style={{ paddingLeft: 40 }} />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-nid">National ID</label>
                  <div style={{ position: 'relative' }}>
                    <CreditCard size={15} style={ICON_STYLE} />
                    <input id="reg-nid" type="text" className="form-control"
                      placeholder="Aadhar / PAN / etc." value={form.national_id}
                      onChange={set('national_id')}
                      style={{ paddingLeft: 40 }} />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ══════════════════ STEP 2 — Employment ══════════════════ */}
          {step === 2 && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-dept">Department</label>
                  <div style={{ position: 'relative' }}>
                    <Building2 size={15} style={ICON_STYLE} />
                    <select id="reg-dept" className="form-control"
                      value={form.department_id} onChange={set('department_id')}
                      style={{ paddingLeft: 40 }}>
                      <option value="">— Select —</option>
                      {depts.map(d => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-position">Position</label>
                  <div style={{ position: 'relative' }}>
                    <Briefcase size={15} style={ICON_STYLE} />
                    <input id="reg-position" type="text" className="form-control"
                      placeholder="e.g. Software Engineer" value={form.position}
                      onChange={set('position')}
                      style={{ paddingLeft: 40 }} />
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-salary">Salary (₹)</label>
                  <div style={{ position: 'relative' }}>
                    <DollarSign size={15} style={ICON_STYLE} />
                    <input id="reg-salary" type="number" className="form-control"
                      placeholder="e.g. 50000" value={form.salary}
                      onChange={set('salary')} min={0}
                      style={{ paddingLeft: 40 }} />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-joindate">Join Date</label>
                  <div style={{ position: 'relative' }}>
                    <CalendarDays size={15} style={ICON_STYLE} />
                    <input id="reg-joindate" type="date" className="form-control"
                      value={form.join_date}
                      onChange={set('join_date')}
                      style={{ paddingLeft: 40 }} />
                  </div>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-status">Employment Status</label>
                <div style={{ position: 'relative' }}>
                  <Activity size={15} style={ICON_STYLE} />
                  <select id="reg-status" className="form-control"
                    value={form.status} onChange={set('status')}
                    style={{ paddingLeft: 40 }}>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="On Leave">On Leave</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* ══════════════════ STEP 3 — Password ══════════════════ */}
          {step === 3 && (
            <>
              {/* Summary card */}
              <div style={{
                background: 'var(--surface-2, rgba(99,102,241,.08))',
                border: '1px solid var(--border)',
                borderRadius: 10, padding: '12px 16px',
                fontSize: 12.5, color: 'var(--text-secondary)',
                lineHeight: 1.7, marginBottom: 20,
              }}>
                <strong style={{ color: 'var(--text)', display: 'block', marginBottom: 4 }}>
                  Registration Summary
                </strong>
                <span>👤 {form.first_name} {form.last_name}</span><br />
                <span>📧 {form.email}</span><br />
                <span>🪪 Code: {form.emp_code}</span>
                {form.position && (
                  <><br /><span>💼 {form.position}</span></>
                )}
                {form.department_id && depts.find(d => String(d.id) === String(form.department_id)) && (
                  <><br /><span>🏢 {depts.find(d => String(d.id) === String(form.department_id)).name}</span></>
                )}
                {form.join_date && (
                  <><br /><span>📅 Joining: {new Date(form.join_date).toLocaleDateString('en-IN')}</span></>
                )}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-password">Password *</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={15} style={ICON_STYLE} />
                  <input
                    id="reg-password"
                    type={showPwd ? 'text' : 'password'}
                    className="form-control"
                    placeholder="Min 6 characters"
                    value={form.password}
                    onChange={set('password')}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    style={{ paddingLeft: 40, paddingRight: 40 }}
                  />
                  <button type="button" style={pwdBtn}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                    onMouseEnter={e => e.currentTarget.style.color = 'var(--accent)'}
                    onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                    onClick={() => setShowPwd(v => !v)}>
                    {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <PasswordStrength password={form.password} />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-confirm">Confirm Password *</label>
                <div style={{ position: 'relative' }}>
                  <KeyRound size={15} style={ICON_STYLE} />
                  <input
                    id="reg-confirm"
                    type={showCfm ? 'text' : 'password'}
                    className="form-control"
                    placeholder="Re-enter your password"
                    value={form.confirm}
                    onChange={set('confirm')}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    style={{
                      paddingLeft: 40, paddingRight: 40,
                      borderColor: form.confirm && form.password !== form.confirm
                        ? 'var(--danger)' : undefined,
                    }}
                  />
                  <button type="button" style={pwdBtn}
                    aria-label={showCfm ? 'Hide confirm password' : 'Show confirm password'}
                    onMouseEnter={e => e.currentTarget.style.color = 'var(--accent)'}
                    onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                    onClick={() => setShowCfm(v => !v)}>
                    {showCfm ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {form.confirm && form.password !== form.confirm && (
                  <span style={{ fontSize: 11, color: 'var(--danger)', marginTop: 4, display: 'block' }}>
                    Passwords do not match
                  </span>
                )}
              </div>

              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: -4, marginBottom: 8 }}>
                You&apos;ll use your work email and this password to sign in.
              </p>
            </>
          )}

          {/* ── Navigation buttons ── */}
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            {step > 1 && (
              <button type="button" className="btn btn-ghost" onClick={back}
                style={{ flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                <ArrowLeft size={15} /> Back
              </button>
            )}

            {step < 3 ? (
              <button type="submit" className="btn btn-primary login-btn" style={{ flex: 1 }}>
                Next <ArrowRight size={15} />
              </button>
            ) : (
              <button id="register-submit-btn" type="submit"
                className="btn btn-primary login-btn"
                disabled={loading}
                style={{ flex: 1 }}>
                {loading ? (
                  <>
                    <span style={{
                      width: 15, height: 15,
                      border: '2px solid rgba(255,255,255,.3)',
                      borderTopColor: '#fff', borderRadius: '50%',
                      display: 'inline-block',
                      animation: 'spin .7s linear infinite',
                    }} />
                    Creating account...
                  </>
                ) : (
                  <>Create Account <ArrowRight size={15} /></>
                )}
              </button>
            )}
          </div>

          {/* Sign-in link */}
          <p style={{
            textAlign: 'center', marginTop: 20, fontSize: 13.5,
            color: 'var(--text-secondary)',
          }}>
            Already have an account?{' '}
            <Link to="/login" style={{
              color: 'var(--accent)', fontWeight: 600, textDecoration: 'none',
            }}>
              Sign In
            </Link>
          </p>
        </form>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
