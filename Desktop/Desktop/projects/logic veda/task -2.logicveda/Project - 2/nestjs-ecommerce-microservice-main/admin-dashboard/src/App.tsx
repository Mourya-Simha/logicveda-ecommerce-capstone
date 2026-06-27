import { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Login from './components/Login';
import ProductCatalog from './components/ProductCatalog';
import OrderManagement from './components/OrderManagement';
import ChatPanel from './components/ChatPanel';
import { ErrorBoundary } from './components/ErrorBoundary';

const PageSkeleton = () => (
  <div className="space-y-8 animate-pulse">
    <div className="space-y-2">
      <div className="h-8 bg-zinc-200 dark:bg-zinc-800 w-1/4 rounded-lg"></div>
      <div className="h-4 bg-zinc-200 dark:bg-zinc-800 w-1/3 rounded-lg"></div>
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="h-64 bg-zinc-200 dark:bg-zinc-805/70 rounded-xl shadow-sm border border-zinc-100 dark:border-zinc-850"></div>
      <div className="h-64 bg-zinc-200 dark:bg-zinc-805/70 rounded-xl shadow-sm border border-zinc-100 dark:border-zinc-850 lg:col-span-2"></div>
    </div>
  </div>
);

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<string>('products');
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  const [displayTab, setDisplayTab] = useState<string>(activeTab);

  // Sync theme to document class list
  useEffect(() => {
    const root = window.document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Sync activeTab transition
  useEffect(() => {
    setIsTransitioning(true);
    const timer = setTimeout(() => {
      setDisplayTab(activeTab);
      setIsTransitioning(false);
    }, 150);
    return () => clearTimeout(timer);
  }, [activeTab]);

  // Try to load user profile if token is present
  useEffect(() => {
    if (token) {
      // Decode JWT token locally for display
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        setUser({
          id: payload.sub,
          email: payload.email,
          role: 'ADMIN',
          name: payload.email.split('@')[0],
        });
      } catch (err) {
        console.error('Error decoding JWT token:', err);
        handleLogout();
      }
    } else {
      setUser(null);
    }
  }, [token]);

  const handleLogin = (jwtToken: string) => {
    localStorage.setItem('token', jwtToken);
    setToken(jwtToken);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    setIsChatOpen(false);
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 flex flex-col transition-colors duration-200">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        token={token}
        user={user}
        onLogout={handleLogout}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        setIsChatOpen={setIsChatOpen}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-6 md:p-8">
        {!token ? (
          <Login onLogin={handleLogin} />
        ) : (
          <div className="space-y-6">
            {isTransitioning ? (
              <PageSkeleton />
            ) : (
              <ErrorBoundary>
                {displayTab === 'products' && <ProductCatalog token={token} />}
                {displayTab === 'orders' && <OrderManagement token={token} user={user} />}
              </ErrorBoundary>
            )}
          </div>
        )}
      </main>

      <ChatPanel
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        user={user}
      />
    </div>
  );
}
