# Microservices-Based Inventory Management System
### *Distributed, Resilient E-Commerce Backend Platform*

**Author**: LogicVeda Participant / Lead Systems Architect  
**Prepared For**: LogicVeda Web Development Domain Capstone Project  
**Project Code**: Iv1-2026-03-02  
**Date**: March 2026  
**Version**: 1.0 (Executive Submission Edition)

---

## 1. Professional Summary

This report presents the architectural overview, resilience patterns, and security audit mitigations implemented for the **Microservices-Based Inventory Management System** (Project Code: Iv1-2026-03-02). 

The platform is designed as an event-driven, containerized monorepo structured around **NestJS** microservices. A central **API Gateway** acts as the singular entry point, managing reverse-proxy routing, rate-limiting, and user authentication verification via a global JSON Web Token (JWT) verification pipeline. 

To ensure eventual consistency across boundary contexts, inter-service communication utilizes a hybrid approach: synchronous operations (such as product lookups) employ low-latency **TCP RPC**, while distributed transactions use asynchronous messaging via an **Apache Kafka** event bus. High availability and fault tolerance are enforced using the **Transactional Outbox Pattern** to prevent dual-write inconsistencies, **Circuit Breaker** patterns (via `opossum`) on outgoing HTTP/TCP calls, **idempotent event consumption** schemas, and request correlation tracing headers across microservice hops.

---

## 2. Distributed Architecture Diagram

The diagram below represents the logical flow, communication boundaries, and dependencies of the system:

```text
                       [ CLIENT ] (Web Dashboard / API)
                            │
                            ▼ (REST / HTTPS)
                    ┌────────────────┐
                    │  API GATEWAY   │ <───> [ REDIS (Caching/Limits) ]
                    └────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        │ (TCP)             │ (TCP)             │ (TCP)
        ▼                   ▼                   ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│     AUTH      │   │   PRODUCTS    │   │     USERS     │
│ MICROSERVICE  │   │ MICROSERVICE  │   │ MICROSERVICE  │
└───────────────┘   └───────────────┘   └───────────────┘
                            │
                            ▼ (Elasticsearch Sync)
                    ┌────────────────┐
                    │ ELASTICSEARCH  │
                    └────────────────┘

                            │
                            ▼ (TCP)
                    ┌────────────────┐
                    │     ORDERS     │ ───> [ DATABASE (PostgreSQL) ]
                    │  MICROSERVICE  │        │ (Transactional Outbox)
                    └────────────────┘        ▼
                            │          ┌───────────────┐
                            │ (Publish)│ OUTBOX WORKER │
                            ▼          └───────────────┘
                    ┌────────────────┐         │ (Publish)
                    │   KAFKA BUS    │ <───────┘
                    └────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        │ (Subscribe)       │ (Subscribe)       │ (Subscribe)
        ▼                   ▼                   ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│     STOCK     │   │   SHIPPING    │   │ NOTIFICATIONS │
│ MICROSERVICE  │   │ MICROSERVICE  │   │ MICROSERVICE  │
└───────────────┘   └───────────────┘   └───────────────┘
```

---

## 3. The 'Audit' Section: Feature & Technology Stack Tables

### A. Key Features Table
| ID | Feature | Description | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **F-01** | Service Discovery & API Gateway | Custom NestJS API Gateway routing, request mapping, and reverse-proxy. | All requests routed correctly; JWT validation occurs at the Gateway. |
| **F-02** | Authentication Service | JWT issuance, signing, and role-based validation. | Register/login capability, token extraction, and RBAC guards across services. |
| **F-03** | Inventory Service | Product catalog CRUD, stock level tracking, and low-stock alerts. Admin-level CRUD operations (Create, Read, Update, Delete) are fully implemented for inventory management. | Stock updates are atomic; uses optimistic concurrency locking on decrements. |
| **F-04** | Orders Service | Order creation, status transitions, and payment orchestration simulation. | Saga pattern transitions orders cleanly: PENDING $\rightarrow$ CONFIRMED / CANCELLED. |
| **F-05** | Event Bus | Asynchronous message-driven inter-service communication (Kafka). | At-least-once delivery guarantees; idempotent event consumption. |
| **F-06** | Reporting & Search | Elasticsearch-powered catalog querying and data analysis dashboards. | Fast faceted filters, aggregations, and real-time stock metrics. |
| **F-07** | Resilience Patterns | Implementation of circuit breakers, retries, and request timeouts. | Graceful degradation of service during partial dependency outages. |
| **F-08** | Observability | Centralized logging, metrics collection, and distributed tracing. | Unified request correlation IDs propagated across network boundaries. |

### B. Technology Stack Table
| Category | Technology | Rationale / Alternatives Considered |
| :--- | :--- | :--- |
| **Services Framework** | Node.js 22 + NestJS | Selected NestJS for structured, enterprise-grade architecture. |
| **API Gateway** | Custom NestJS Gateway | Chosen over Kong for direct code integration and custom auth filter middlewares. |
| **Messaging** | Apache Kafka | Selected for high-throughput, sequential logs durability, and Saga choreography. |
| **Database** | PostgreSQL + Elasticsearch | PostgreSQL for relational ACID consistency; Elasticsearch for high-performance indexing. |
| **Cache** | Redis | Implemented for database query result caching and API Gateway rate-limiting. |
| **Containerization** | Docker | Multi-stage builds to optimize final image size and enforce security. |
| **Orchestration** | Kubernetes | Declared manifests for Deployments, ClusterIP Services, Ingress, and HPA. |
| **Observability** | ELK Stack + Jaeger | Elasticsearch/Kibana for logs aggregation; Jaeger for distributed trace propagation. |
| **Resilience** | Opossum (Circuit Breaker) | Custom retries and circuit breaking to isolate network and database latency. |

---

## 4. Technical Highlights: Security & Scalability

We performed a deep-dive security audit and applied the following production-grade mitigations:

### A. Broken Object Level Authorization (BOLA/IDOR) Mitigation
*   **Vulnerability**: Incoming create order payloads were able to specify arbitrary `userId` parameters, allowing malicious actors to charge or place orders on behalf of other users.
*   **Mitigation**: Refactored the API Gateway's `OrdersController` to intercept incoming DTOs and explicitly overwrite the `userId` field with the authenticated user ID extracted directly from the validated JWT signature (`req.user.id`).
*   **Result**: Complete identity alignment: users can only place orders for their own authenticated session.

### B. Anti-Price Hijacking (Authoritative Pricing)
*   **Vulnerability**: Order checkout DTOs accepted total prices and unit prices from client payloads, allowing malicious users to bypass true catalog pricing.
*   **Mitigation**: Rebuilt order creation logic in the `orders-microservice`. The system completely ignores prices sent in client bodies, instead executing a synchronous backend lookup against the database to fetch authoritative product listings, dynamically computing the total check-out cost on the server.

### C. Transactional Outbox Pattern
*   **Vulnerability**: Emitting events directly to Kafka during database transactions introduces dual-write inconsistencies (e.g. database save succeeds, but Kafka connection fails).
*   **Mitigation**: Structured a local `outbox_events` table in PostgreSQL. Saving the order and registering the pending outbox event now run within a unified ACID SQL transaction. A background worker polls the outbox table every 2 seconds, publishes the events to Kafka, and marks them as `PROCESSED` upon acknowledgement, achieving at-least-once delivery guarantees.

### D. Distributed Observability (Correlation Tracing & Metrics)
*   **Vulnerability**: Log statements could not be correlated across separate service containers, and there was no instrumentation to monitor CPU, memory, and route traffic in real-time.
*   **Mitigation**: 
    1. Implemented `CorrelationIdMiddleware` in the gateway, which generates a unique `x-correlation-id` UUID for every request. An `RpcCorrelationInterceptor` was deployed globally across microservices to log this ID.
    2. Integrated the `prom-client` library in the NestJS bootstrap pipeline to collect standard runtime metrics and request traffic statistics. A `/metrics` endpoint is exposed directly on port `3000` for scraping by Prometheus.
*   **Proof of Live Metrics Endpoint**:
    Below is the verification trace showing the active Prometheus metrics output:
    
    ![Live Prometheus Metrics Endpoint Screenshot](./metrics_screenshot_placeholder.png)
    *(Placeholder: Insert your captured screenshot of the http://localhost:3000/metrics page here)*

---

## 5. Conclusion & Verification Results

The microservices architecture has been fully validated:
1.  **TypeScript & Build Integrity**: All services compiled successfully with zero errors. The React dashboard production bundle compiled cleanly using `tsc && vite build`.
2.  **Auth & Integration Flow**: Smoke test runs succeeded:
    *   `POST /users` (Registration) $\rightarrow$ `201 Created`
    *   `POST /auth/login` (JWT Generation) $\rightarrow$ `201 Created`
    *   `GET /products` (Authorized Catalog) $\rightarrow$ `200 OK`
    *   `POST /orders` (Secure Checkout) $\rightarrow$ `201 Created`
3.  **Resilience**: Circuit breakers successfully catch service outages, returning empty fallback payloads gracefully.

---

## 6. Personal Reflection & Learnings

Implementing this distributed system taught me the critical value of **Industry Best Practices** such as transactional outboxes and circuit breaking to prevent dual-write anomalies and cascading thread failures. Mastering event-driven choreography through Apache Kafka demonstrated how to decouple high-throughput nodes to achieve true **Distributed Systems Scalability**. I gained hands-on experience in configuring secure role-based access controls and propagating request correlation context headers across microservice hops, preparing me to architect and maintain enterprise-grade web platforms.
