# Role-Based UI Hardening & Permission Error Resolution Plan

This plan details the implementation details to address the "403 Forbidden" (Yetkiniz bulunmamaktadır) error on the Orders page by establishing Frontend Role-Based Access Control (RBAC) and auditing the backend controllers.

---

## 🔍 Audit Findings & Root Cause Analysis

1. **Why the Frontend Hit the Unauthorized Endpoint**: 
   The `OrderManagement` component automatically called `fetchOrders()` (which triggers `GET /orders` on the API Gateway) on mount, and registered a 3-second auto-polling interval. Because `GET /orders` is restricted to `ADMIN` and `SUPER_ADMIN` roles, any user authenticated with a `USER` role received a `403 Forbidden` with the message `"Yetkiniz bulunmamaktadır."`. This immediately populated the page's error state, creating a persistent error bar in the UI.

2. **Backend Controller Audit (`OrdersController`)**:
   - **Endpoint `GET /orders`**: Currently queries all orders across all users in the system. Because it has global scope, it is correctly restricted to administrative roles (`ADMIN`, `SUPER_ADMIN`). It should NOT be open to regular `USER` or `SELLER` roles without filtering to prevent BOLA/IDOR.
   - **Role Mapping**: The `@Roles()` decorator correctly maps using `UserRole` from the shared `@my/common` package. The `RolesGuard` evaluates `user.role` from the decoded JWT payload.

---

## 📂 Proposed Changes

### [Component: Frontend Navigation & Page RBAC]

Conditionally restrict navigation access and page components in the React dashboard.

#### [MODIFY] [Navbar.tsx](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/admin-dashboard/src/components/Navbar.tsx)
- Restrict rendering of the "Orders" tab so it is hidden for simple `USER` roles.

#### [MODIFY] [OrderManagement.tsx](file:///c:/Users/moury/Desktop/Desktop/projects/logic%20veda/task%20-2.logicveda/Project%20-%202/nestjs-ecommerce-microservice-main/admin-dashboard/src/components/OrderManagement.tsx)
- If the logged-in user is a simple `USER`:
  - Do not trigger API calls (`fetchOrders`, `fetchProductsForDropdown`) or start the 3-second auto-polling interval.
  - Render a premium "Restricted Access" screen explaining that the page is restricted to administrators and sellers.
- If the logged-in user is a `SELLER`:
  - Hide the "Saga Transaction Auditor" component (since `GET /orders` is restricted to admins).
  - Allow the "Place Test Order" component to remain visible.
- If the logged-in user is `ADMIN` or `SUPER_ADMIN`:
  - Render all components.

---

## 🧪 Verification Plan

### Manual Verification
1. Log in with a `USER` role account:
   - Verify that the "Orders" tab is hidden in the Navigation Bar.
   - If attempting to access the orders route or view directly, ensure the "Restricted Access" screen is displayed.
   - Verify that no API calls to `GET /orders` are made and no 403 error bar appears.
2. Log in with an `ADMIN` or `SUPER_ADMIN` role account:
   - Verify that the "Orders" tab is visible.
   - Verify that the full dashboard page (both Saga Transaction Auditor and Place Test Order) is accessible and functions correctly.
