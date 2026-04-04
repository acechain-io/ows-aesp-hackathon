import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/index.css';

// Switch to DemoReel for 30-second video recording:
//   import { DemoReel } from './DemoReel';
//   <DemoReel />

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
