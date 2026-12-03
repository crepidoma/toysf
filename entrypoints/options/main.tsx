import React from 'react';
import ReactDOM from 'react-dom/client';

import App from './App.tsx';

import '@/assets/base.css';

// Chrome の UI の言語ではなく、実際に表示している文言の言語にする。対応していない言語の環境では英語の文言を表示するため。
document.documentElement.lang = i18n.t('common.lang');
document.title = i18n.t('options.title');

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
