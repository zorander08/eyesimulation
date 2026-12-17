import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initEyeWasm } from './eye/wasmBridge';
import App from './App';
import './index.css';

const rootEl = document.getElementById('root')!;
const root = createRoot(rootEl);

initEyeWasm()
  .then(() => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  })
  .catch((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    rootEl.innerHTML = `<div style="display:flex;height:100%;align-items:center;justify-content:center;background:#06070a;color:#e7e5e0;font-family:monospace;padding:24px;text-align:center"><div><div style="color:#d95342;margin-bottom:8px">WASM INIT ERROR</div><div style="color:#9ca3af;font-size:12px">${msg}</div></div></div>`;
  });
