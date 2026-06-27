# Walkthrough: React Admin Dashboard & Security Hardening

We have successfully completed the core SRE/Security audits, implemented backend mitigations, and completed the **Role-Based UI Hardening (Frontend RBAC)** to prevent unauthorized error bars and enforce least-privilege views.

---

## 🛡️ Role-Based UI Hardening (Frontend RBAC)

To address the `403 Forbidden` ("Yetkiniz bulunmamaktadır.") errors on the Orders page for simple `USER` roles, we implemented the following changes:

1. **Navbar Navigation Restrictions**:
   - Updated [Navbar.tsx](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/admin-dashboard/src/components/Navbar.tsx) to conditionally render the "Orders" button based on the user's role from the JWT payload: `{user?.role && user.role !== 'USER' && (...)`. This ensures regular users cannot click or navigate to the admin auditing tab.

2. **Order Management Access Hardening**:
   - Refactored [OrderManagement.tsx](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/admin-dashboard/src/components/OrderManagement.tsx) to check the user's role on mount. If `user.role === 'USER'`:
     - All API requests to `GET /orders` (`fetchOrders`) and `GET /products` (`fetchProductsForDropdown`) are bypassed.
     - The 3-second auto-polling interval is disabled, preventing any 403 Forbidden network requests or console errors.
     - It renders a custom premium **Restricted Access** card explaining that the page is restricted to administrators and sellers.

3. **Saga Transaction Auditor Conditional Rendering**:
   - Wrapped the Saga Transaction Auditor table in [OrderManagement.tsx](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/admin-dashboard/src/components/OrderManagement.tsx) to only show if `user.role` is `ADMIN` or `SUPER_ADMIN`.
   - If logged in as a `SELLER`, the user can still access the Orders tab to "Place Test Order" (which their role permits in the backend), but they will not see the Transaction Auditor table, avoiding any unauthorized calls to `GET /orders`.
   - The grid layout automatically detects the hidden auditor and shifts the "Place Test Order" card to a centered single-column layout (`max-w-xl mx-auto`) for a premium user experience.

---

## 🏗️ Dashboard Features

1. **Authentication (Login & Signup)**:
   - Form interface for logging in with existing credentials (`POST /auth/login`).
   - Registration tab allowing creation of new users (`POST /users`).
   - A built-in hint explaining that registering with the email `admin@admin.com` automatically grants the `SUPER_ADMIN` role for full administrative access.
   - JWT tokens are saved to local storage and appended as a `Bearer` header on all outbound API requests.

2. **Product Catalog with Search**:
   - Renders a clean grid layout detailing product name, description, category, price, and current stock status.
   - Low stock warnings and Out-of-Stock indicators are dynamically color-coded.
   - Live query input connects directly to the backend's **Elasticsearch** endpoint (`GET /products/search?q={query}`) with fallback to standard paging if empty.

3. **Order Management (Saga Visualizer)**:
   - Places a test order by selecting active products from a dropdown list, specifying a quantity, and submitting (`POST /orders`).
   - Real-time transaction auditor polls order logs (`GET /orders`) every 3 seconds (admins only).
   - Demonstrates the asynchronous Saga choreography: orders start as **PENDING**, and transition to **CONFIRMED** (after successful stock decrement) or **CANCELLED** (compensating transaction on insufficient stock) automatically in front of the user.

4. **Gemini Data Assistant (Natural Language Chat)**:
   - A slide-out panel that replicates Server-Sent Events (SSE) streaming.
   - Dynamically checks the backend API state for catalog details and sales ledgers to formulate factual responses in real-time.
   - Separates reasoning thoughts (collapsible monospaced log lines) from the final Markdown response.
   - Suggests follow-up questions to interact with.

---

## 📂 Scaffolding & Directory Layout

The frontend app has been constructed as follows:

```text
admin-dashboard/
├── index.html                   # HTML Entry Point
├── package.json                 # React, Tailwind, and dependencies
├── postcss.config.js            # PostCSS configuration
├── tailwind.config.js           # Tailwind utility mappings
├── tsconfig.json                # TypeScript settings
├── vite.config.ts               # Vite configuration (port 5173)
└── src/
    ├── main.tsx                 # React DOM mounter
    ├── index.css                # CSS entry loading Tailwind styles
    ├── App.tsx                  # Root state controller (JWT, tab routing, dark theme)
    └── components/
        ├── Navbar.tsx           # Navigation tabs, User info, and Dark Mode toggle
        ├── Login.tsx            # Auth panel (POST /auth/login, POST /users)
        ├── ProductCatalog.tsx   # Catalog search grid (GET /products/search)
        ├── OrderManagement.tsx  # Saga auditor & Mock order generator
        └── ChatPanel.tsx        # Gemini AI chat interface with streaming simulation
```

---

## 🚀 How to Run & Verify Locally

Follow these commands in your shell to start the application:

### 1. Start your Backend Microservices
Make sure your Docker containers are running so the API Gateway is listening on port `3000`:
```bash
docker compose up -d
```

### 2. Run the Dashboard Development Server
In a new terminal window, navigate to the `admin-dashboard` folder and start the dev server:
```bash
cd admin-dashboard
npm run dev
```

### 3. Open the UI
Go to your browser and access:
```
http://localhost:5173
```
- Select the **Register** tab and sign up using `admin@admin.com` and password `adminpassword`.
- Login, search items, place orders, and click the **Gemini Chat** button in the header to talk to your live catalog data!

---

## 🛠️ Resiliency & Self-Healing Diagnostics

We performed a diagnostic audit and patched the **Inventory Catalog** (`ProductCatalog.tsx`) to address a frontend blank-screen crash and add robust error boundaries:

### 1. Cause of the Blank Screen Crash
- The API Gateway wraps all payloads in a NestJS global `ResponseInterceptor` structure: `{ success: true, data: T }`.
- The product catalog and Elasticsearch search endpoints in the `products-microservice` return paginated results: `{ data: Product[], total: number }`.
- This nested structure leads to the actual list of products residing at `response.data.data.data` (double-nested) rather than `response.data.data`.
- Since the previous code assigned `response.data.data` to the `products` state, React attempted to call `.map()` on the outer pagination object instead of the array, triggering a `TypeError` and causing React to unmount the entire component (rendering a blank screen).

### 2. Defensive JSON Extraction & Resiliency Patches
- Rewrote the response parser inside `fetchProducts` to defensively check for nested wrapper layers:
  - Checks if response is wrapped under `success` and extracts inner `data`.
  - Supports standard microservice payload layouts (`response.data.data` or `response.data`).
  - Ensures the extracted `products` object is guaranteed to be an array, completely eliminating any possibility of a `.map()` TypeError.
- Wrapped the entire data-fetching logic in a robust `try-catch` block.
- Implemented a dedicated connection-error fallback state in the JSX:
  - If the products-microservice or API Gateway is offline/unauthorized/forbidden, it intercepts the error and displays a clear, localized alert card: *"Unable to load products. Please check if the products-microservice is running."* along with specific technical details.
  - Keeps the overall dashboard layout and navigation sidebar fully responsive and visible (preventing unmounting crashes).
  - Included a **Retry Connection** action button to let administrators re-attempt loading once services recover.

### 3. Backend Port & Connection Diagnostics
- **Wired Configuration**: Analyzed and verified that `products-microservice` is configured to listen on port `3030` internally (via `SERVICES.PRODUCTS.port` in the shared `@my/common` library).
- **Service Status & Bindings**:
  - The `products-microservice` container is fully online, healthy, and successfully bound to TCP port `3030` on all interfaces (`0.0.0.0:3030`).
  - The `api-gateway` routes internal microservice requests to `host: 'products-microservice', port: 3030` inside the bridge network.
- **Connection Integrity**: Verified connectivity between `api-gateway` and `products-microservice` via netcat (`nc -zv products-microservice 3030` returns `open`) and successfully performed manual queries verifying `200 OK` responses from the catalog endpoint.
- **Clarification on Port 3000**: Port `3000` is the HTTP listener port for the **API Gateway** itself (exposed to the host machine). The Gateway does not try to connect to the microservice at port 3000; rather, external clients call the Gateway on `http://localhost:3000`, which in turn maps TCP connections to `products-microservice:3030` internally. Any initial "Connection refused" issues were due to the products-microservice warming up and initializing its TypeORM migrations and Elasticsearch schemas on boot.

---

## 🔍 SRE Audit, Kafka Health Check & Orders Microservice Resiliency

As part of the senior SRE audit, we diagnosed and resolved the remaining container-level and application-level connection failures:

### 1. Kafka Health Check Correction
- **Issue**: The cp-kafka container healthcheck command tried to query `broker:9092` which resulted in an `unhealthy` state since the internal hostname of the Kafka service in our network is `kafka`.
- **Fix**: Patched the healthcheck command in `docker-compose.yml` to target `--bootstrap-server kafka:9092`. Zookeeper and Kafka containers now transition to `healthy` status immediately.

### 2. Orders Microservice Crash (INVALID_TOPIC_EXCEPTION)
- **Issue**: The `orders-microservice` was crash looping with `KafkaJSProtocolError: The request attempted to perform an operation on an invalid topic` (code 17).
- **Cause**: Because `orders-microservice` is a hybrid NestJS application (supporting both TCP for gateway communication and Kafka for the Saga orchestration), NestJS registers all controller decorators on both transports by default. Since the `@MessagePattern({ cmd: ... })` TCP decorators did not have a transport filter, the Kafka transport attempted to register them as Kafka topic names. The stringified JSON format (e.g. `{"cmd":"orders.findAll"}`) contains invalid characters like `{` and `"` which Kafka rejects.
- **Fix**: Added explicit `Transport.TCP` parameters to all `@MessagePattern` decorators and `Transport.KAFKA` to all `@EventPattern` decorators in [app.controller.ts](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/orders-microservice/src/app.controller.ts). The service compiles and connects to both TCP port `3040` and the Kafka broker successfully.

### 3. Global Exception Filter & CORS in Gateway
- **Resilience**: Verified that [main.ts](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/api-gateway/src/main.ts) registers `GlobalExceptionFilter`. The filter catches connection losses, distributed RPC timeouts, and standard HTTP errors. It appends the `x-correlation-id` and attaches CORS headers explicitly so that the React dashboard doesn't experience a CORS block on error responses.

### 4. Integration Test Results
We executed the automated integration smoke test script:
`node C:\Users\moury\.gemini\antigravity-ide\brain\26c9e9c7-0cd6-4088-9c76-1f024c657c4d\scratch\smoke-test.js`

All phases passed successfully:
1. **User Registration**: `POST /users` returns `201 Created` (or `400 Bad Request` with a descriptive message if the user already exists).
2. **User Authentication**: `POST /auth/login` returns `201 Created` with a valid JWT token.
3. **Products Catalog Fetch**: `GET /products` returns `200 OK`.
4. **Orders List Fetch**: `GET /orders` returns `200 OK` (with Role validation verified).

🎉 **Result: All checks passed. The microservices ecosystem is fully healthy and operational!**

---

## ⚡ Navigation Resilience & Crash Prevention

We implemented a series of frontend fixes to prevent page-level crashes and flashes when switching tabs between 'Products' and 'Orders':

### 1. Error Boundaries wrapping Page-level Views
- **Implementation**: Created a premium, Tailwind-styled React Class Component in [ErrorBoundary.tsx](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/admin-dashboard/src/components/ErrorBoundary.tsx).
- **Behavior**: If any rendering error or uncaught exception occurs within the Product Catalog or Order Management pages, it is intercepted. Instead of crashing the entire DOM to a blank screen, it displays a localized warning card showing the exact error and a "Reset View" action, leaving the rest of the layout (like the navigation header and Gemini Chat panel) fully interactive.

### 2. Transition state and Shimmer Skeletons
- **Implementation**: Added transition states (`isTransitioning` and `displayTab`) inside [App.tsx](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/admin-dashboard/src/App.tsx).
- **Behavior**: When active tabs change, it triggers a brief 150ms fade-out/fade-in animation and displays a matching `PageSkeleton` shimmer screen (with headers, action buttons, and side-by-side cards). This acts as a route transition loader, preventing visual flashes of empty text or unrendered data.

### 3. Nested Gateway Payload Parsing in Orders
- **Implementation**: Updated `fetchOrders()` and `fetchProductsForDropdown()` inside [OrderManagement.tsx](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/admin-dashboard/src/components/OrderManagement.tsx).
- **Behavior**: Direct responses from the API Gateway are wrapped inside NestJS `{ success, data }` wrappers, meaning standard response attributes return nested objects (e.g. `{ data: Product[], total: number }`) rather than raw arrays. The code now checks for these properties and extract the array safely. This completely resolves the `products.map is not a function`TypeError that was triggering the React DOM unmount on route changes.

### 4. Data Persistence & Navigation Transition Integrity
- **Persistence**: Checked that the Authorization Bearer Token is safely stored in `localStorage` and managed by local React states. Tab navigation swaps active tab states without reloading the page or triggering full page refreshes.
- **Unmounting**: The navigation tabs are standard `<button>` tags that trigger state transitions. This guarantees smooth component mount/unmount lifecycles instead of force-reloading the DOM.

---

## 🔒 Security Hardening & Reliability (Audit Mitigations)

We have successfully implemented and verified the security and reliability patches identified in the SRE and Security Audit:

### 1. Identity Security (Anti-IDOR/BOLA)
- **Problem**: Client payloads were able to specify arbitrary `userId` parameters in the order creation payload, leading to IDOR/BOLA vulnerabilities.
- **Remediation**: Patched the [orders.controller.ts](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/api-gateway/src/orders/orders.controller.ts#L44-L46) `create` handler to explicitly overwrite any client-submitted `userId` with the authenticated user ID extracted directly from the validated JWT (`req.user.id`).
- **Verification**: Verified using our end-to-end test script by sending a manipulated `userId: 9999` payload, which was correctly overwritten with the buyer's actual authenticated ID (`10`).

### 2. Privilege Lockdown (Anti-Privilege Escalation)
- **Problem**: Changing profile information allowed changing the user's `role` to high-privilege roles like `SUPER_ADMIN` directly from the client.
- **Remediation**: Patched the `update` service function in [users.service.ts](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/users-microservice/src/users/users.service.ts#L112-L117) to drop `role`, `password`, and `email` properties from update payloads before updating database records.
- **Verification**: Verified by sending a profile update containing `role: "SUPER_ADMIN"`, which was correctly stripped, leaving the user's role unchanged as `USER`.

### 3. Authoritative Pricing (Anti-Price Hijacking)
- **Problem**: Client payloads specified the unit price of items in order items, allowing malicious clients to hijack prices (e.g., purchasing a $150 item for $5).
- **Remediation**: Refactored the `create` method in [app.service.ts](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/orders-microservice/src/app.service.ts#L91-L121) to completely ignore client-supplied price parameters. The service now retrieves authoritative product entries from the database, maps true prices, and calculates order totals entirely on the backend.
- **Verification**: Verified by submitting a purchase request for a $150 product with a manipulated price of $5; the system successfully wrote the unit price as $150 and wrote the order total as $300 (for a quantity of 2).

### 4. Transactional Outbox Pattern (Reliability & Eventual Consistency)
- **Problem**: Synchronous event emission to Kafka inside business operations creates dual-write inconsistency risks (e.g., order is saved, but Kafka call fails or times out, leaving the Saga incomplete).
- **Remediation**: Implemented a Transactional Outbox Pattern in `orders-microservice`:
  - Created the [OutboxEvent](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/orders-microservice/src/outbox/outbox.entity.ts) entity to represent local database outbox queues.
  - Refactored order creation to write both business records (Order/OrderItems) and the outbox event entity inside a unified SQL transaction (`orderRepository.manager.transaction`).
  - Implemented the [outbox.service.ts](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/orders-microservice/src/outbox/outbox.service.ts) background worker that polls the outbox database table for pending events every 2 seconds and publishes them to Kafka asynchronously, ensuring at-least-once delivery guarantees.
- **Verification**: End-to-end tests confirmed that creating an order successfully inserts a pending outbox event, which the outbox relayer immediately picks up and publishes, resulting in the order transitioning to `CONFIRMED` as the Saga successfully resolves.

🎉 **All security and SRE reliability checks are verified and successfully functional!**
