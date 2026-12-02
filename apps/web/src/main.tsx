import { Component, Suspense, lazy, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { usePath } from './ui';
const Campus = lazy(() => import('./pages/Campus'));
const Home = lazy(() => import('./pages/Home'));
const Company = lazy(() => import('./pages/Company'));
const Careers = lazy(() => import('./pages/Careers'));
const Register = lazy(() => import('./pages/Register'));
const Me = lazy(() => import('./pages/Me'));
const Console = lazy(() => import('./pages/Console'));
const Preview = lazy(() => import('./three/preview'));
const Text = lazy(() => import('./pages/Text'));
/** After a new version is published, an open tab may ask for a file that no longer exists: load the new page once. */
addEventListener('vite:preloadError', e => { const k = 'inf.reloaded', at = Number(sessionStorage.getItem(k)) || 0; if (Date.now() - at > 20000) { e.preventDefault(); sessionStorage.setItem(k, String(Date.now())); location.reload(); } });
class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false }; static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e: Error) { console.error(e); }
  render() { return this.state.bad ? <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}><div style={{ textAlign: 'center' }}><h1 style={{ marginBottom: 8 }}>Something went wrong</h1><p style={{ marginBottom: 16 }}>The page stopped. Nothing was lost.</p><button className="btn pri" onClick={() => location.reload()}>Load again</button></div></div> : this.props.children; }
}
function App() {
  const path = usePath(); const u = new URL(path, location.origin); const p = u.pathname.replace(/\/+$/, '') || '/'; const q = u.searchParams;
  const el = p === '/' ? <Home /> : p.startsWith('/campus') || p === '/replay' ? <Campus query={q} /> : p.startsWith('/company') ? <Company tab={p.split('/')[2]} /> : p === '/careers/register' ? <Register role={q.get('role')} /> : p.startsWith('/careers') ? <Careers /> : p === '/face' ? <Preview model={q.get('m') ?? 'Male_Adult_08'} face /> : p === '/me' ? <Me /> : p === '/console' ? <Console /> : <Text id={p.slice(1)} />;
  return <Guard><Suspense fallback={<div style={{ height: '100vh' }} />}>{el}</Suspense></Guard>;
}
createRoot(document.getElementById('root')!).render(<App />);
