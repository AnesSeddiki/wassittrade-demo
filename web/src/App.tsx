import { useEffect, useState } from 'react';
import { MerchantBoard } from './pages/MerchantBoard';
import { OrderPage } from './pages/OrderPage';

type View = 'order' | 'board';
const viewFromHash = (): View => (location.hash === '#board' ? 'board' : 'order');

/** Two screens, switched by the URL hash (#board) — enough for a demo, no router needed. */
export function App() {
  const [view, setView] = useState<View>(viewFromHash);

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <div className="app">
      <header>
        <span className="brand">WassitTrade demo</span>
        <nav>
          <a href="#order" className={view === 'order' ? 'active' : ''}>
            Commander (client)
          </a>
          <a href="#board" className={view === 'board' ? 'active' : ''}>
            Commandes (marchand)
          </a>
        </nav>
      </header>
      <main>{view === 'order' ? <OrderPage /> : <MerchantBoard />}</main>
    </div>
  );
}
