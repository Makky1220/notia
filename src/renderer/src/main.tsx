import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div style={{ padding: 24, fontFamily: 'system-ui' }}>
      Electron renderer placeholder
    </div>
  </StrictMode>,
);