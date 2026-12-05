import { render } from 'preact';
import { installViewportFix } from './ui/viewportFix';
import './styles/main.css';
import './styles/world.css';
import './styles/funds.css';
import './styles/dividends.css';
import './styles/life.css';
import { App } from './ui/App';
import './styles/theme.css';
import './styles/casual.css';
import { boot, ready } from './ui/store';
import { startAudio } from './audio/bind';

function Root() {
  if (!ready.value) return <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', color: '#76604F' }}>世界を準備しています…</div>;
  return <App />;
}

// 既定は明るい配色。設定で「暗い配色」を選んだときだけ外す
let theme: string | null = null;
try { theme = localStorage.getItem('jinsei.theme'); } catch { /* noop */ }
if (theme !== 'dark') document.documentElement.classList.add('light');
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#080c14' : '#FBF6EF');
render(<Root />, document.getElementById('app')!);
startAudio();
void boot();

installViewportFix();
