import { Sun, Moon, LogOut, Package, ShoppingCart, MessageCircle } from 'lucide-react';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  token: string | null;
  user: any;
  onLogout: () => void;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  setIsChatOpen: (val: boolean) => void;
}

export default function Navbar({
  activeTab,
  setActiveTab,
  token,
  user,
  onLogout,
  darkMode,
  setDarkMode,
  setIsChatOpen
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md transition-colors">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-2">
            <span className="text-xl">🛡️</span>
            <span className="font-extrabold text-zinc-950 dark:text-zinc-50 tracking-tight">
              LogicVeda E-Commerce
            </span>
          </div>
          
          {token && (
            <nav className="flex items-center gap-1">
              <button
                onClick={() => setActiveTab('products')}
                className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  activeTab === 'products'
                    ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
                }`}
              >
                <Package className="w-4 h-4" />
                Products
              </button>
              
              {token && (
                <button
                  onClick={() => setActiveTab('orders')}
                  className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                    activeTab === 'orders'
                      ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
                  }`}
                >
                  <ShoppingCart className="w-4 h-4" />
                  Orders
                </button>
              )}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-2 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg text-zinc-500 dark:text-zinc-400 transition-colors shadow-sm"
            aria-label="Toggle dark mode"
          >
            {darkMode ? <Sun className="w-4.5 h-4.5 text-amber-500" /> : <Moon className="w-4.5 h-4.5" />}
          </button>

          {token && (
            <>
              <button
                onClick={() => setIsChatOpen(true)}
                className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg shadow-sm transition-all animate-pulse"
              >
                <MessageCircle className="w-4 h-4" />
                Gemini Chat
              </button>
              
              <div className="flex items-center gap-2.5 pl-2 border-l border-zinc-200 dark:border-zinc-800">
                <div className="flex flex-col text-right">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {user?.name || 'User'}
                  </span>
                  <span className="text-[10px] text-zinc-400 capitalize">
                    {user?.role || 'Guest'}
                  </span>
                </div>
                <button
                  onClick={onLogout}
                  className="p-2 text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors"
                  title="Logout"
                >
                  <LogOut className="w-4.5 h-4.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
