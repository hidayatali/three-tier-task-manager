import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, ClipboardList, LogOut, Plus, Pencil, Trash2, X, LayoutDashboard } from 'lucide-react';

const api = async (path, options = {}) => {
  const response = await fetch(path, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
};

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const data = await api(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify(form) });
      onAuthenticated(data.user);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <main className="auth-shell">
    <section className="auth-card">
      <div className="brand-mark"><ClipboardList size={23} /></div>
      <p className="eyebrow">PERSONAL WORKSPACE</p>
      <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
      <p className="muted">Keep your work organised, one task at a time.</p>
      <form onSubmit={submit}>
        {mode === 'register' && <label>Your name<input required minLength="2" maxLength="100" value={form.name} onChange={e => setForm({...form, name:e.target.value})} /></label>}
        <label>Email address<input required type="email" autoComplete="email" value={form.email} onChange={e => setForm({...form, email:e.target.value})} /></label>
        <label>Password<input required type="password" minLength="12" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={e => setForm({...form, password:e.target.value})} /><small>Use at least 12 characters.</small></label>
        {error && <div className="error">{error}</div>}
        <button className="primary full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
      </form>
      <p className="switch">{mode === 'login' ? 'New here?' : 'Already have an account?'} <button className="link" onClick={() => {setMode(mode === 'login' ? 'register' : 'login'); setError('');}}> {mode === 'login' ? 'Create an account' : 'Log in'}</button></p>
    </section>
  </main>;
}

function TaskModal({ task, onClose, onSave }) {
  const [form, setForm] = useState(task || { title:'', description:'', status:'todo', due_date:'' });
  const [error, setError] = useState('');
  const submit = async (e) => { e.preventDefault(); try { await onSave(form); onClose(); } catch(err) { setError(err.message); } };
  return <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <form className="modal" onSubmit={submit}>
      <div className="modal-head"><div><p className="eyebrow">{task ? 'UPDATE TASK' : 'NEW TASK'}</p><h2>{task ? 'Edit task' : 'Add a task'}</h2></div><button type="button" className="icon-btn" onClick={onClose}><X /></button></div>
      <label>Title<input autoFocus required maxLength="180" value={form.title} onChange={e => setForm({...form,title:e.target.value})} /></label>
      <label>Description<textarea rows="4" value={form.description || ''} onChange={e => setForm({...form,description:e.target.value})} /></label>
      <div className="form-row"><label>Status<select value={form.status} onChange={e => setForm({...form,status:e.target.value})}><option value="todo">To do</option><option value="in_progress">In progress</option><option value="done">Done</option></select></label><label>Due date<input type="date" value={form.due_date ? String(form.due_date).slice(0,10) : ''} onChange={e => setForm({...form,due_date:e.target.value || null})} /></label></div>
      {error && <div className="error">{error}</div>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary">Save task</button></div>
    </form>
  </div>;
}

function Dashboard({ user, onLogout }) {
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState('all');
  const [modal, setModal] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = async () => { setError(''); try { const d = await api('/api/tasks'); setTasks(d.tasks); } catch(e) { setError(e.message); } finally { setLoading(false); } };
  useEffect(() => { load(); }, []);
  const counts = useMemo(() => ({ all:tasks.length, todo:tasks.filter(t=>t.status==='todo').length, in_progress:tasks.filter(t=>t.status==='in_progress').length, done:tasks.filter(t=>t.status==='done').length }), [tasks]);
  const visible = filter === 'all' ? tasks : tasks.filter(t => t.status === filter);
  const save = async (form) => {
    const payload = { ...form, due_date: form.due_date || null };
    if (form.id) await api(`/api/tasks/${form.id}`, { method:'PUT', body:JSON.stringify(payload) });
    else await api('/api/tasks', { method:'POST', body:JSON.stringify(payload) });
    await load();
  };
  const remove = async (id) => { if (!window.confirm('Delete this task?')) return; try { await api(`/api/tasks/${id}`, {method:'DELETE'}); await load(); } catch(e) {setError(e.message);} };
  const logout = async () => { try { await api('/api/auth/logout', {method:'POST'}); } finally { onLogout(); } };
  return <div className="app-shell">
    <aside className="sidebar"><div className="side-brand"><span className="brand-mark"><ClipboardList size={20}/></span><b>Taskspace</b></div><div className="side-label">WORKSPACE</div><div className="side-active"><LayoutDashboard size={17}/> Overview</div><div className="side-bottom"><div className="avatar">{user.name.slice(0,1).toUpperCase()}</div><div className="user-mini"><b>{user.name}</b><span>{user.email}</span></div><button className="icon-btn" title="Log out" onClick={logout}><LogOut size={18}/></button></div></aside>
    <main className="main-area"><header className="topbar"><div><p className="eyebrow">YOUR WORKSPACE</p><h1>Good to see you, {user.name.split(' ')[0]}.</h1></div><button className="primary" onClick={()=>setModal({})}><Plus size={17}/> New task</button></header>
      <section className="welcome-strip"><div><span className="welcome-icon"><CheckCircle2/></span><div><b>Make progress visible.</b><p>Capture the work, track the status, and keep moving.</p></div></div><span className="today">{new Date().toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}</span></section>
      <section className="stats">{[['All tasks',counts.all],['To do',counts.todo],['In progress',counts.in_progress],['Completed',counts.done]].map(([label,value])=><div className="stat" key={label}><span>{label}</span><strong>{value}</strong></div>)}</section>
      <section className="list-panel"><div className="list-heading"><div><p className="eyebrow">TASK OVERVIEW</p><h2>Your tasks</h2></div><select className="filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All tasks</option><option value="todo">To do</option><option value="in_progress">In progress</option><option value="done">Completed</option></select></div>
        {error && <div className="error">{error}</div>}
        {loading ? <p className="empty">Loading your tasks…</p> : visible.length === 0 ? <div className="empty"><Circle size={25}/><b>No tasks here yet</b><span>Add a task to get started.</span></div> : <div className="task-list">{visible.map(task=><article className="task-row" key={task.id}><div className={`task-dot ${task.status}`}>{task.status==='done' ? <CheckCircle2 size={18}/> : <Circle size={18}/>}</div><div className="task-content"><b>{task.title}</b>{task.description && <p>{task.description}</p>}<div className="task-meta"><span className={`pill ${task.status}`}>{task.status.replace('_',' ')}</span>{task.due_date && <span>Due {new Date(task.due_date).toLocaleDateString()}</span>}</div></div><div className="task-actions"><button className="icon-btn" title="Edit task" onClick={()=>setModal(task)}><Pencil size={17}/></button><button className="icon-btn danger-icon" title="Delete task" onClick={()=>remove(task.id)}><Trash2 size={17}/></button></div></article>)}</div>}
      </section>
    </main>
    {modal && <TaskModal task={modal.id ? modal : null} onClose={()=>setModal(null)} onSave={save}/>}
  </div>;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  useEffect(() => { api('/api/auth/me').then(d=>setUser(d.user)).catch(()=>setUser(null)).finally(()=>setChecking(false)); }, []);
  if (checking) return <div className="loading-screen">Loading workspace…</div>;
  return user ? <Dashboard user={user} onLogout={()=>setUser(null)}/> : <AuthScreen onAuthenticated={setUser}/>;
}
