import { useState, useEffect } from 'react';
import axios from 'axios';
import { Search, Loader2, RefreshCw, AlertTriangle, CheckCircle, Package, Plus } from 'lucide-react';
import AddProductForm from './AddProductForm';

interface ProductCatalogProps {
  token: string;
}

export default function ProductCatalog({ token }: ProductCatalogProps) {
  const [products, setProducts] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [showAddForm, setShowAddForm] = useState(false);
  const limit = 8;

  const API_URL = 'http://localhost:3000/api';

  const fetchProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      let response;
      if (searchQuery.trim()) {
        // Query Elasticsearch
        response = await axios.get(`${API_URL}/products/search`, {
          params: {
            q: searchQuery.trim(),
            page,
            limit,
          },
          headers: { Authorization: `Bearer ${token}` }
        });
      } else {
        // Standard catalog listing
        response = await axios.get(`${API_URL}/products`, {
          params: {
            page,
            limit,
            sort: 'id',
            order: 'asc',
          },
          headers: { Authorization: `Bearer ${token}` }
        });
      }

      const responseBody = response.data;
      let productsArray: any[] = [];
      let totalCount = 0;

      if (responseBody) {
        if (responseBody.success === true && responseBody.data !== undefined) {
          // Wrapped by API Gateway ResponseInterceptor
          const innerData = responseBody.data;
          if (innerData) {
            if (Array.isArray(innerData.data)) {
              productsArray = innerData.data;
              totalCount = typeof innerData.total === 'number' ? innerData.total : innerData.data.length;
            } else if (Array.isArray(innerData)) {
              productsArray = innerData;
              totalCount = innerData.length;
            } else if (innerData.products && Array.isArray(innerData.products)) {
              productsArray = innerData.products;
              totalCount = typeof innerData.total === 'number' ? innerData.total : innerData.products.length;
            }
          }
        } else {
          // Direct response structure
          if (Array.isArray(responseBody.data)) {
            productsArray = responseBody.data;
            totalCount = typeof responseBody.total === 'number' ? responseBody.total : responseBody.data.length;
          } else if (Array.isArray(responseBody)) {
            productsArray = responseBody;
            totalCount = responseBody.length;
          } else if (responseBody.products && Array.isArray(responseBody.products)) {
            productsArray = responseBody.products;
            totalCount = typeof responseBody.total === 'number' ? responseBody.total : responseBody.products.length;
          }
        }
      }

      setProducts(productsArray);
      setTotal(totalCount);
    } catch (err: any) {
      console.error(err);
      const details = err.response?.data?.message || err.message || 'Connection error';
      setError(`Unable to load products. Please check if the products-microservice is running. (Detail: ${details})`);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveProduct = async (productId: number) => {
    if (!window.confirm('Are you sure you want to remove this product?')) return;
    try {
      await axios.delete(`http://localhost:3000/api/products/${productId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchProducts();
    } catch (err: any) {
      console.error("Failed to delete product:", err);
      setError("Failed to delete product. Ensure you have ADMIN rights.");
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 0) {
      setPage(0); // This will trigger the fetch due to page reset
    } else {
      fetchProducts();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-4">
            <h1 className="text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 tracking-tight">
              Inventory Catalog
            </h1>
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex items-center gap-1 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              {showAddForm ? 'Close Form' : 'Add Product'}
            </button>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Real-time stock monitoring and search via Elasticsearch
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex gap-2 max-w-md w-full">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products (fuzzy query)..."
              className="w-full pl-9 pr-4 py-2 bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-950 dark:text-zinc-100 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setPage(0);
              fetchProducts();
            }}
            className="p-2 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg text-zinc-500 transition-colors"
            title="Reset"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </form>
      </div>

      {showAddForm && (
        <AddProductForm token={token} onProductAdded={() => { fetchProducts(); setShowAddForm(false); }} />
      )}

      {error && products.length > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/30 text-rose-800 dark:text-rose-400 p-4 rounded-lg text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 bg-white dark:bg-[#0c0c0f] animate-pulse space-y-4">
              <div className="h-6 bg-zinc-200 dark:bg-zinc-800 w-2/3 rounded"></div>
              <div className="h-4 bg-zinc-200 dark:bg-zinc-800 w-full rounded"></div>
              <div className="h-4 bg-zinc-200 dark:bg-zinc-800 w-1/2 rounded"></div>
              <div className="pt-4 flex justify-between">
                <div className="h-6 bg-zinc-200 dark:bg-zinc-800 w-1/4 rounded"></div>
                <div className="h-6 bg-zinc-200 dark:bg-zinc-800 w-1/4 rounded"></div>
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="text-center py-16 bg-white dark:bg-[#0c0c0f] border border-rose-200 dark:border-rose-900/30 dark:bg-rose-950/5 rounded-2xl">
          <AlertTriangle className="mx-auto w-12 h-12 text-rose-500" />
          <h3 className="mt-4 text-base font-bold text-zinc-900 dark:text-zinc-100">Unable to load products</h3>
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            Unable to load products. Please check if the products-microservice is running.
          </p>
          <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 max-w-md mx-auto font-mono">
            {error}
          </p>
          <button
            onClick={() => fetchProducts()}
            className="mt-6 inline-flex items-center gap-1.5 bg-zinc-950 hover:bg-zinc-900 dark:bg-zinc-50 dark:hover:bg-zinc-100 text-white dark:text-zinc-950 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-colors"
          >
            <RefreshCw className="w-4 h-4" /> Retry Connection
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl">
          <Package className="mx-auto w-12 h-12 text-zinc-400" />
          <h3 className="mt-4 text-base font-bold text-zinc-900 dark:text-zinc-100">No products found</h3>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Try adjusting your search keywords or clear filters.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {products.map((product) => {
              const isLowStock = product.stock > 0 && product.stock <= 10;
              const isOutOfStock = product.stock <= 0;

              return (
                <div
                  key={product.id}
                  className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow relative flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-zinc-950 dark:text-zinc-50 tracking-tight line-clamp-1">
                        {product.name}
                      </h3>
                      <span className="font-mono text-xs text-zinc-400 bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 px-1.5 py-0.5 rounded">
                        #{product.id}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 min-h-[2rem]">
                      {product.description}
                    </p>
                  </div>

                  <div className="mt-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-extrabold text-zinc-900 dark:text-zinc-50">
                        ${Number(product.price).toFixed(2)}
                      </span>
                      
                      <div className="flex items-center gap-1.5">
                        {isOutOfStock ? (
                          <span className="flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 dark:bg-rose-950/20 dark:text-rose-400 px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-900/30">
                            <AlertTriangle className="w-3 h-3" /> Out of stock
                          </span>
                        ) : isLowStock ? (
                          <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950/20 dark:text-amber-400 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-900/30">
                            <AlertTriangle className="w-3 h-3" /> Low Stock ({product.stock})
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/20 dark:text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900/30">
                            <CheckCircle className="w-3 h-3" /> In Stock ({product.stock})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-900">
                      <button
                        onClick={() => handleRemoveProduct(product.id)}
                        className="text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 px-2.5 py-1.5 rounded-lg border border-transparent hover:border-rose-200 dark:hover:border-rose-900/35 transition-all font-semibold"
                      >
                        Remove Product
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Controls */}
          {total > limit && (
            <div className="flex items-center justify-between pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Showing {page * limit + 1} to {Math.min((page + 1) * limit, total)} of {total} products
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page === 0 || loading}
                  onClick={() => setPage(page - 1)}
                  className="px-3 py-1 text-xs border border-zinc-200 dark:border-zinc-800 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  disabled={(page + 1) * limit >= total || loading}
                  onClick={() => setPage(page + 1)}
                  className="px-3 py-1 text-xs border border-zinc-200 dark:border-zinc-800 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
