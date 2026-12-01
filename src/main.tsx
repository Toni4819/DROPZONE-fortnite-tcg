import ReactDOM from 'react-dom/client';
import App from './App';
import AuthGate from './components/AuthGate';
import { applyDocumentSettings } from './data/settings';
import './styles.css';
import './theme-light.css';

// Thème et langue appliqués avant le premier rendu (le script de index.html évite le flash).
applyDocumentSettings();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <AuthGate><App /></AuthGate>,
);
