import { useState, useEffect } from 'react';
import axios from 'axios';
import { ShoppingBag, Loader2, RefreshCw, CheckCircle2, XCircle, AlertCircle, Plus, Trash2 } from 'lucide-react';

interface OrderManagementProps {
  token: string;
  user: any;
}

export default function OrderManagement({ token, user }: OrderManagementProps) {
  const [orders, setOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form state
  const [selectedProductId, setSelectedProductId] = useState<number | ''>('');
  const [quantity, setQuantity] = useState(1);
  const [cartItems, setCartItems] = useState<any[]>([]);

  const API_URL = 'http://localhost:3000/api';

  const fetchOrders = async () => {
    setLoadingOrders(true);
    try {
      const response = await axios.get(`${API_URL}/orders`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const responseBody = response.data;
      let ordersArray: any[] = [];
      if (responseBody) {
        if (responseBody.success === true && responseBody.data !== undefined) {
          ordersArray = Array.isArray(responseBody.data) ? responseBody.data : [];
        } else {
          ordersArray = Array.isArray(responseBody) ? responseBody : [];
        }
      }
      // Sort orders by ID descending so newest are on top
      const sorted = [...ordersArray].sort((a: any, b: any) => b.id - a.id);
      setOrders(sorted);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.message || err.message || 'Failed to fetch orders');
    } finally {
      setLoadingOrders(false);
    }
  };

  const fetchProductsForDropdown = async () => {
    try {
      const response = await axios.get('http://localhost:3000/products', {
        params: { page: 0, limit: 100 },
        headers: { Authorization: `Bearer ${token}` }
      });
      const responseBody = response.data;
      let productsArray: any[] = [];
      if (responseBody) {
        if (responseBody.success === true && responseBody.data !== undefined) {
          const innerData = responseBody.data;
          if (innerData) {
            if (Array.isArray(innerData.data)) {
              productsArray = innerData.data;
            } else if (Array.isArray(innerData)) {
              productsArray = innerData;
            } else if (innerData.products && Array.isArray(innerData.products)) {
              productsArray = innerData.products;
            }
          }
        } else {
          if (Array.isArray(responseBody.data)) {
            productsArray = responseBody.data;
          } else if (Array.isArray(responseBody)) {
            productsArray = responseBody;
          } else if (responseBody.products && Array.isArray(responseBody.products)) {
            productsArray = responseBody.products;
          }
        }
      }
      setProducts(productsArray);
    } catch (err) {
      console.error('Error fetching dropdown products:', err);
    }
  };

  useEffect(() => {
    if (user?.role === 'USER') {
      return; // Do not fetch or poll at all for simple USER
    }

    if (user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') {
      fetchOrders();
    }
    fetchProductsForDropdown();
    
    if (user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') {
      // Auto-poll orders every 3 seconds to watch Saga transitions in real-time!
      const interval = setInterval(fetchOrders, 3000);
      return () => clearInterval(interval);
    }
  }, [user?.role]);

  const handleAddToOrderCart = () => {
    if (selectedProductId === '') return;
    const product = products.find(p => p.id === Number(selectedProductId));
    if (!product) return;

    // Check if product already in local cart list
    const exists = cartItems.find(item => item.productId === product.id);
    if (exists) {
      setCartItems(cartItems.map(item => 
        item.productId === product.id 
          ? { ...item, quantity: item.quantity + quantity, totalPrice: (item.quantity + quantity) * product.price }
          : item
      ));
    } else {
      setCartItems([...cartItems, {
        productId: product.id,
        name: product.name,
        unitPrice: Number(product.price),
        quantity: quantity,
        totalPrice: quantity * Number(product.price)
      }]);
    }
    
    setSelectedProductId('');
    setQuantity(1);
  };

  const handleRemoveFromOrderCart = (productId: number) => {
    setCartItems(cartItems.filter(item => item.productId !== productId));
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) return;

    setSubmittingOrder(true);
    setError(null);
    setSuccess(null);

    const totalOrderPrice = cartItems.reduce((sum, item) => sum + item.totalPrice, 0);

    const orderPayload = {
      userId: user?.id || 1,
      totalPrice: Number(totalOrderPrice.toFixed(2)),
      orderItems: cartItems.map(item => ({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: Number(item.totalPrice.toFixed(2))
      }))
    };

    try {
      const response = await axios.post(`${API_URL}/orders`, orderPayload, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setSuccess(`Order #${response.data.id} placed as PENDING. Kafka Saga triggered! Watch status transition below.`);
      setCartItems([]);
      fetchOrders();
    } catch (err: any) {
      console.error("Axios HTTP post /orders failed:", err);
      if (err.response) {
        console.error(`HTTP Status Error: ${err.response.status}`);
        console.error("HTTP Response Data:", err.response.data);
        setError(err.response.data?.message || `Server responded with error status ${err.response.status}`);
      } else if (err.request) {
        console.error("No HTTP response received from server. Request details:", err.request);
        setError("Network Error: Unable to contact the API Gateway on port 3000.");
      } else {
        console.error("Axios setup/config error:", err.message);
        setError(`Request Setup Error: ${err.message}`);
      }
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (user?.role === 'USER') {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 tracking-tight">
            Order Management
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Access restricted to authorized roles
          </p>
        </div>

        <div className="flex flex-col items-center justify-center border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0c0c0f] rounded-2xl p-12 text-center shadow-sm max-w-2xl mx-auto my-8">
          <div className="w-16 h-16 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 rounded-full flex items-center justify-center text-rose-600 dark:text-rose-400 mb-6 shadow-inner animate-pulse">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 mb-2">Restricted Access</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mb-8">
            You do not have the required permissions to view or audit order transactions. This section is restricted to Sellers and Administrators.
          </p>
          <div className="text-xs text-zinc-400 dark:text-zinc-500 font-mono">
            Error Code: 403_FORBIDDEN_ROLE_MUTATION
          </div>
        </div>
      </div>
    );
  }

  const isAuditorVisible = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 tracking-tight">
          Order Management
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Place test orders and audit asynchronous Saga Orchestration transitions
        </p>
      </div>

      {error && (
        <div className="bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/30 text-rose-800 dark:text-rose-400 p-4 rounded-lg text-sm flex gap-2">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/30 text-emerald-800 dark:text-emerald-400 p-4 rounded-lg text-sm flex gap-2">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-500" />
          <span>{success}</span>
        </div>
      )}

      <div className={`grid grid-cols-1 ${isAuditorVisible ? 'lg:grid-cols-3' : 'max-w-xl mx-auto'} gap-8`}>
        {/* Left Side: Order Scaffolder */}
        <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 p-6 rounded-xl shadow-sm space-y-6">
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-blue-600" />
            Place Test Order
          </h2>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-500 mb-1.5">
                Select Product
              </label>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full bg-[#ffffff] dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              >
                <option value="">-- Choose Product --</option>
                {products.map(p => (
                  <option key={p.id} value={p.id} disabled={p.stock <= 0}>
                    {p.name} (${Number(p.price).toFixed(2)}) {p.stock <= 0 ? '[OUT OF STOCK]' : `(${p.stock} left)`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-4">
              <div className="w-1/3">
                <label className="block text-xs font-semibold text-zinc-500 mb-1.5">
                  Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-[#ffffff] dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>
              <div className="w-2/3 flex items-end">
                <button
                  type="button"
                  onClick={handleAddToOrderCart}
                  disabled={selectedProductId === ''}
                  className="w-full flex items-center justify-center gap-1 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-lg px-4 py-2.5 text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
                >
                  <Plus className="w-4.5 h-4.5" /> Add Item
                </button>
              </div>
            </div>
          </div>

          {/* Cart List */}
          <div className="border-t border-zinc-100 dark:border-zinc-800/50 pt-4 space-y-3">
            <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
              Order Items ({cartItems.length})
            </h3>
            
            {cartItems.length === 0 ? (
              <p className="text-xs text-zinc-400 italic text-center py-4">
                No items added. Select a product and click "Add Item" above.
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {cartItems.map((item) => (
                  <div key={item.productId} className="flex items-center justify-between text-xs p-2.5 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-150 dark:border-zinc-900 rounded-lg">
                    <div className="flex flex-col max-w-[70%]">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-200 truncate">{item.name}</span>
                      <span className="text-[10px] text-zinc-400">
                        {item.quantity} x ${item.unitPrice.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-extrabold text-zinc-900 dark:text-zinc-100">${item.totalPrice.toFixed(2)}</span>
                      <button
                        onClick={() => handleRemoveFromOrderCart(item.productId)}
                        className="text-zinc-400 hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                
                <div className="flex items-center justify-between font-bold text-sm text-zinc-900 dark:text-zinc-100 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                  <span>Total Order Price:</span>
                  <span>
                    ${cartItems.reduce((sum, item) => sum + item.totalPrice, 0).toFixed(2)}
                  </span>
                </div>

                <button
                  onClick={handlePlaceOrder}
                  disabled={submittingOrder}
                  className="w-full mt-3 flex justify-center bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2.5 text-xs font-semibold shadow-md transition-colors disabled:opacity-50"
                >
                  {submittingOrder ? (
                    <Loader2 className="w-4.5 h-4.5 animate-spin" />
                  ) : (
                    'Place Order (Triggers Saga)'
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Order Auditor Table */}
        {isAuditorVisible && (
          <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-sm p-6 lg:col-span-2 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                Saga Transaction Auditor
              </h2>
              <button
                onClick={fetchOrders}
                disabled={loadingOrders}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg text-zinc-500 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-400 font-semibold uppercase tracking-wider">
                    <th className="py-3 px-2">Order ID</th>
                    <th className="py-3 px-2">User ID</th>
                    <th className="py-3 px-2">Total Price</th>
                    <th className="py-3 px-2">Status</th>
                    <th className="py-3 px-2">Created At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900 text-zinc-700 dark:text-zinc-300">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-zinc-400 italic">
                        {loadingOrders ? 'Loading audit trail...' : 'No orders found. Place one to start Saga.'}
                      </td>
                    </tr>
                  ) : (
                    orders.map((order) => (
                      <tr key={order.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                        <td className="py-3.5 px-2 font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                          #{order.id}
                        </td>
                        <td className="py-3.5 px-2">User-{order.userId}</td>
                        <td className="py-3.5 px-2 font-bold">${Number(order.totalPrice).toFixed(2)}</td>
                        <td className="py-3.5 px-2">
                          {order.status === 'PENDING' && (
                            <span className="flex items-center gap-1 w-max text-[9px] font-bold text-amber-700 bg-amber-50 dark:bg-amber-950/20 dark:text-amber-400 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-900/30 animate-pulse">
                              <RefreshCw className="w-2.5 h-2.5 animate-spin" /> PENDING
                            </span>
                          )}
                          {order.status === 'CONFIRMED' && (
                            <span className="flex items-center gap-1 w-max text-[9px] font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/20 dark:text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900/30">
                              <CheckCircle2 className="w-2.5 h-2.5" /> CONFIRMED
                            </span>
                          )}
                          {order.status === 'CANCELLED' && (
                            <span className="flex items-center gap-1 w-max text-[9px] font-bold text-rose-700 bg-rose-50 dark:bg-rose-950/20 dark:text-rose-400 px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-900/30">
                              <XCircle className="w-2.5 h-2.5" /> CANCELLED
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-2 text-zinc-400">
                          {new Date(order.createdAt || Date.now()).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="pt-2 text-[10px] text-zinc-400 leading-normal flex gap-1 items-start">
              <AlertCircle className="w-3.5 h-3.5 text-zinc-500 mt-0.5 flex-shrink-0" />
              <span>
                Orders are initially submitted as <b className="text-zinc-600 dark:text-zinc-300">PENDING</b>. Kafka events will route through the Stock microservice and update status to <b className="text-emerald-500">CONFIRMED</b> (success) or <b className="text-rose-500">CANCELLED</b> (insufficient stock compensating transaction) automatically.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
