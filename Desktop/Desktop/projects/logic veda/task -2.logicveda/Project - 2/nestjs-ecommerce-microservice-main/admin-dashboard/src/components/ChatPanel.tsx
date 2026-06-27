import { useState, useRef, useEffect, Component } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import axios from 'axios';
import { Send, Bot, Loader2, BrainCircuit, ChevronDown, ChevronRight, X } from 'lucide-react';

// Error Boundary for ReactMarkdown to handle unexpected formatting issues
class ErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean; error: any }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return <div className="text-rose-500 text-xs p-2">Markdown Render Error: {this.state.error.message}</div>;
    }
    return this.props.children;
  }
}

interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  user: any;
}

export default function ChatPanel({ isOpen, onClose, user }: ChatPanelProps) {
  const [messages, setMessages] = useState<any[]>([
    {
      role: 'model',
      content: 'Hello! I am your **Gemini Data Assistant**. Ask me anything about the live product catalog or order statuses!',
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<number, boolean>>({});
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const API_URL = 'http://localhost:3000';

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const scrollHeight = textareaRef.current.scrollHeight;
      textareaRef.current.style.height = Math.min(scrollHeight, 112) + 'px';
      textareaRef.current.style.overflowY = scrollHeight > 112 ? 'auto' : 'hidden';
    }
  }, [input]);

  const toggleThought = (idx: number) => {
    setExpandedThoughts((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend(e);
    }
  };

  // Simulated SSE Generator that pulls from live APIs to construct the response!
  const generateMockStream = async (query: string, messageIndex: number) => {
    const q = query.toLowerCase();
    let thoughts: string[] = [];
    let finalResponse = '';
    let suggestions: string[] = [];

    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const updateUI = (currentThoughts: string, currentContent: string, currentSuggestions: string[] = []) => {
      setMessages((prev) => {
        const updated = [...prev];
        updated[messageIndex] = {
          role: 'model',
          content: currentContent,
          thoughts: currentThoughts,
          suggestions: currentSuggestions,
        };
        return updated;
      });
    };

    try {
      // ─── THOUGHT 1 ───────────────────
      thoughts.push('Analyzing query intent and mapping parameters...');
      updateUI(thoughts.join('\n'), '');
      await delay(700);

      // Check if it's a product catalog query
      if (q.includes('product') || q.includes('inventory') || q.includes('stock') || q.includes('item') || q.includes('catalog')) {
        thoughts.push('Query matches "Catalog Inventory". Querying Products Microservice via API Gateway...');
        updateUI(thoughts.join('\n'), '');
        await delay(800);

        const token = localStorage.getItem('token');
        const res = await axios.get(`${API_URL}/products`, {
          params: { page: 0, limit: 100 },
          headers: { Authorization: `Bearer ${token}` },
        });
        
        const productsList = res.data.data || [];
        thoughts.push(`Successfully retrieved ${productsList.length} products from the database.`);
        updateUI(thoughts.join('\n'), '');
        await delay(600);

        thoughts.push('Compiling active inventory ledger and formatting table...');
        updateUI(thoughts.join('\n'), '');
        await delay(500);

        // Generate response
        const lowStock = productsList.filter((p: any) => p.stock > 0 && p.stock <= 15);
        const outOfStock = productsList.filter((p: any) => p.stock <= 0);

        finalResponse = `### 📋 Live Inventory Audit\n\nHere is a summary of the current product catalog compiled from the database:\n\n`;
        finalResponse += `* **Total Products**: ${productsList.length}\n`;
        finalResponse += `* **Critical Stock Warnings**: ${lowStock.length} items low on stock\n`;
        finalResponse += `* **Out of Stock**: ${outOfStock.length} items depleted\n\n`;
        
        finalResponse += `| ID | Name | Price | Stock | Status |\n`;
        finalResponse += `| :---: | :--- | :---: | :---: | :---: |\n`;
        
        productsList.slice(0, 8).forEach((p: any) => {
          const status = p.stock <= 0 ? '❌ Out' : p.stock <= 15 ? '⚠️ Low' : '✅ Ok';
          finalResponse += `| \`#${p.id}\` | ${p.name} | $${Number(p.price).toFixed(2)} | **${p.stock}** | ${status} |\n`;
        });

        if (productsList.length > 8) {
          finalResponse += `\n*...and ${productsList.length - 8} more products. You can view them all in the **Products** catalog tab.*`;
        }

        suggestions = [
          'What is the stock warning status?',
          'Audit all sales and orders',
        ];

      } else if (q.includes('order') || q.includes('sale') || q.includes('transaction') || q.includes('saga')) {
        // Query orders
        thoughts.push('Query matches "Sales & Orders". Querying Orders Microservice via API Gateway...');
        updateUI(thoughts.join('\n'), '');
        await delay(900);

        const token = localStorage.getItem('token');
        const res = await axios.get(`${API_URL}/orders`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const ordersList = res.data || [];
        thoughts.push(`Successfully fetched ${ordersList.length} orders from typeorm ledger.`);
        updateUI(thoughts.join('\n'), '');
        await delay(600);

        thoughts.push('Aggregating Saga orchestration metrics...');
        updateUI(thoughts.join('\n'), '');
        await delay(500);

        const confirmed = ordersList.filter((o: any) => o.status === 'CONFIRMED').length;
        const cancelled = ordersList.filter((o: any) => o.status === 'CANCELLED').length;
        const pending = ordersList.filter((o: any) => o.status === 'PENDING').length;
        const totalSales = ordersList
          .filter((o: any) => o.status === 'CONFIRMED')
          .reduce((sum: number, o: any) => sum + Number(o.totalPrice), 0);

        finalResponse = `### 📊 Saga & Sales Ledger Audit\n\nI have aggregated the order history to verify the health of your Kafka choreography:\n\n`;
        finalResponse += `* **Total Orders Logged**: ${ordersList.length}\n`;
        finalResponse += `* **Total Confirmed Sales**: $${totalSales.toFixed(2)}\n\n`;
        
        finalResponse += `#### 🛡️ Saga Lifecycle Distribution:\n`;
        finalResponse += `* **CONFIRMED** (Successful reservations): **${confirmed}**\n`;
        finalResponse += `* **CANCELLED** (Compensating transactions): **${cancelled}**\n`;
        finalResponse += `* **PENDING** (In-flight processes): **${pending}**\n\n`;

        if (ordersList.length > 0) {
          finalResponse += `#### Recent Transactions Ledger:\n`;
          finalResponse += `| ID | User | Total | Status | Time |\n`;
          finalResponse += `| :---: | :---: | :---: | :---: | :---: |\n`;
          
          ordersList.slice(0, 5).forEach((o: any) => {
            const statusEmoji = o.status === 'CONFIRMED' ? '🟢' : o.status === 'CANCELLED' ? '🔴' : '🟡';
            finalResponse += `| \`#${o.id}\` | User-${o.userId} | $${Number(o.totalPrice).toFixed(2)} | ${statusEmoji} ${o.status} | ${new Date(o.createdAt).toLocaleTimeString()} |\n`;
          });
        }

        suggestions = [
          'List all products',
          'Explain Saga choreography',
        ];

      } else if (q.includes('choreography') || q.includes('explain') || q.includes('system')) {
        thoughts.push('Query matches "System Architecture Details". Retrieving Saga documentation parameters...');
        updateUI(thoughts.join('\n'), '');
        await delay(800);

        finalResponse = `### 🏗️ E-Commerce Saga Architecture\n\nYour backend uses **Event-Driven Choreography** via **Apache Kafka** to handle distributed transactions without deadlocks or double-spending:\n\n`;
        finalResponse += `1. **Order Placed**: \`orders-microservice\` writes \`PENDING\` order and emits \`Order.Created\` event.\n`;
        finalResponse += `2. **Stock Reservation**: \`stock-microservice\` consumes event, locks rows exclusively using \`SELECT ... FOR UPDATE\` (sorted ascending to prevent deadlocks), checks stock levels, decrements inventory, and commits.\n`;
        finalResponse += `3. **Resolution**: \n`;
        finalResponse += `   - If reservation succeeds, stock emits \`Stock.Reserved\`. Orders service updates status to \`CONFIRMED\`.\n`;
        finalResponse += `   - If stock is insufficient, stock emits \`Stock.ReservationFailed\`. Orders service rolls back and sets status to \`CANCELLED\` (Compensating transaction).\n`;

        suggestions = [
          'Check total sales ledger',
          'Show low stock items',
        ];
      } else {
        thoughts.push('Query is a general query. Synthesizing response...');
        updateUI(thoughts.join('\n'), '');
        await delay(500);

        finalResponse = `Hello **${user?.name || 'Admin'}**! I am your AI assistant running locally in your Capstone container. \n\nI can query your live databases to give you real-time analytics. Try asking me:\n\n* *"Show me the product catalog table"* \n* *"Audit all sales and orders"* \n* *"Explain how the Saga choreography works"*`;
        
        suggestions = [
          'List all products',
          'Audit all sales and orders',
        ];
      }

      // Stream the response text character-by-character to simulate SSE streaming!
      let currentText = '';
      const chunkSize = 4;
      for (let i = 0; i < finalResponse.length; i += chunkSize) {
        currentText += finalResponse.substring(i, i + chunkSize);
        updateUI(thoughts.join('\n'), currentText);
        await delay(30); // Fast typing effect
      }

      // Finally append suggestions
      updateUI(thoughts.join('\n'), finalResponse, suggestions);

    } catch (err: any) {
      console.error(err);
      thoughts.push(`Error executing query: ${err.message}`);
      updateUI(
        thoughts.join('\n'),
        `⚠️ **Error connecting to Gateway**: ${err.message}. Please verify the E-commerce backend microservices are fully running.`
      );
    }
  };

  const handleSend = async (e: any, overrideText: string | null = null) => {
    e?.preventDefault();
    const textToSend = overrideText || input;
    if (!textToSend.trim() || isLoading) return;

    if (!overrideText) setInput('');
    setIsLoading(true);

    const userMessage = { role: 'user', content: textToSend.trim() };
    const currentMessages = [...messages, userMessage];

    const nextIdx = currentMessages.length;
    
    // Add empty placeholder model message
    setMessages([...currentMessages, { role: 'model', content: '', thoughts: 'Initializing connection...', suggestions: [] }]);
    setExpandedThoughts(prev => ({ ...prev, [nextIdx]: true }));

    // Start streaming simulation
    await generateMockStream(textToSend.trim(), nextIdx);
    setIsLoading(false);
  };

  return (
    <div
      className={`fixed top-0 right-0 h-full w-[450px] max-w-full bg-white dark:bg-[#0c0c0f] border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col transition-transform duration-300 z-50 ${
        isOpen ? 'translate-x-0' : 'translate-x-full'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-blue-600 animate-bounce" />
          <div>
            <h2 className="font-extrabold text-sm text-zinc-950 dark:text-zinc-50">Gemini Data Assistant</h2>
            <span className="text-[9px] text-zinc-400">Connected to E-Commerce Gateway</span>
          </div>
        </div>
        <button onClick={onClose} className="p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg text-zinc-500 transition-colors">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5 bg-zinc-50/50 dark:bg-zinc-950/20">
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
            <div className={`flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center border ${
              m.role === 'user' 
                ? 'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/30 text-blue-600 dark:text-blue-400' 
                : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-250 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
            }`}>
              {m.role === 'user' ? '👤' : <Bot className="w-4 h-4" />}
            </div>
            
            <div className="max-w-[85%] flex flex-col gap-2">
              {/* 1. Thoughts Box (Collapsible) */}
              {m.role === 'model' && m.thoughts && m.thoughts.trim().length > 0 && (
                <div className="bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden shadow-sm">
                  <button
                    onClick={() => toggleThought(i)}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <BrainCircuit className="w-3.5 h-3.5 text-blue-500 flex-shrink-0 animate-pulse" />
                      <span className="truncate text-left text-[11px]">
                        {m.content ? 'Reasoning Process Completed' : m.thoughts.split('\n').pop() || 'Analyzing...'}
                      </span>
                    </div>
                    {expandedThoughts[i] ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>
                  
                  {expandedThoughts[i] && (
                    <div className="px-3 pb-3 pt-2 border-t border-zinc-200 dark:border-zinc-800/60 max-h-[160px] overflow-y-auto bg-zinc-100/50 dark:bg-black/10 text-[10px] font-mono leading-relaxed text-zinc-500 dark:text-zinc-400 flex flex-col gap-1.5">
                      {m.thoughts.split('\n').filter((l: string) => l.trim().length > 0).map((line: string, idx: number) => (
                        <div key={idx} className="flex gap-1.5 items-start">
                          <span className="text-blue-500 mt-[1px]">›</span>
                          <span className="break-words whitespace-pre-wrap">{line}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 2. Loading State */}
              {m.role === 'model' && !m.content && !expandedThoughts[i] && (
                <div className="flex items-center gap-2 text-xs text-zinc-400 italic py-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                  Reasoning...
                </div>
              )}

              {/* 3. Message Content */}
              {m.content && (
                <div
                  className={`p-3.5 rounded-2xl text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-blue-600 text-white rounded-tr-none shadow-sm'
                      : 'bg-white dark:bg-[#0c0c0f] text-zinc-800 dark:text-zinc-200 rounded-tl-none border border-zinc-200 dark:border-zinc-800 shadow-sm'
                  }`}
                >
                  {m.role === 'model' ? (
                    <ErrorBoundary>
                      {/* Typographic classes for styling markdown inside zinc card */}
                      <div className="space-y-2 [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_th]:border-b [&_th]:border-zinc-200 dark:[&_th]:border-zinc-800 [&_th]:pb-1 [&_th]:font-bold [&_th]:text-zinc-500 [&_td]:py-1 [&_td]:border-b [&_td]:border-zinc-100 dark:[&_td]:border-zinc-900 [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_code]:bg-zinc-150 dark:[&_code]:bg-zinc-800 [&_code]:px-1 [&_code]:rounded [&_code]:font-mono">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {m.content}
                        </ReactMarkdown>
                      </div>
                    </ErrorBoundary>
                  ) : (
                    <div className="whitespace-pre-wrap font-medium">{m.content}</div>
                  )}
                </div>
              )}

              {/* 4. Suggestions */}
              {m.role === 'model' && m.suggestions && m.suggestions.length > 0 && (
                <div className="flex flex-col gap-1.5 mt-1.5">
                  {m.suggestions.map((s: string, idx: number) => (
                    <button
                      key={idx}
                      onClick={() => handleSend(null, s)}
                      disabled={isLoading}
                      className="text-left text-[11px] bg-blue-50/50 dark:bg-blue-950/10 hover:bg-blue-100/60 dark:hover:bg-blue-900/20 text-blue-700 dark:text-blue-300 px-3 py-2 border border-blue-200/40 dark:border-blue-900/30 rounded-lg transition-colors font-medium"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input Form */}
      <form onSubmit={handleSend} className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex items-end bg-zinc-50 dark:bg-zinc-900/30 relative">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isLoading}
          placeholder="Ask about products, stock levels, sales..."
          rows={1}
          className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-850 rounded-xl pl-4 pr-12 py-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 resize-none max-h-28"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          className="absolute right-7 bottom-7 p-1.5 bg-blue-600 hover:bg-blue-700 rounded-full text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
