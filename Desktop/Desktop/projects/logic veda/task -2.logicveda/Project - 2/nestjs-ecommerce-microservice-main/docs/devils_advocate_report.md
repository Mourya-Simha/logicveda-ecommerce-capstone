# LogicVeda Web Development Capstone: Devil's Advocate Audit Report
### *Project Code: Iv1-2026-03-02*

**Evaluator Status**: Lead Systems Architect & Official Board Reviewer  
**Score Assessed**: **85 / 100**  
**Stipend Eligibility**: **Provisional Approval** (Pending Resolution of Week 4 Production Gaps)

---

## 1. Gap Analysis: Requirements vs. Implementation

While the core functionality and security boundaries are fully operational, a strict audit against the capstone guidelines reveals several missing or under-implemented requirements:

| ID | Capstone Requirement | Current Status | Assessment & Gap |
| :--- | :--- | :--- | :--- |
| **F-07** | **Resilience (Bulkheads)** | Under-implemented | While we implemented Circuit Breakers, Retries, and Timeouts, we lack **Bulkheads** (resource isolation such as limiting concurrent request pools or separating client threads per service route) to prevent resource exhaustion. |
| **F-08** | **Observability (Metrics & Traces)** | Under-implemented | Request correlation IDs propagate correctly. However, there is no active **Prometheus metrics exporter**, **Grafana dashboard configuration**, or **Jaeger tracing client** running in the microservices. |
| **Week 3** | **CI/CD Integration** | **Missing** | There is no **GitHub Actions pipeline** configured. The project guidelines require a matrix strategy for multi-service testing. |
| **Week 4** | **Kubernetes Orchestration** | **Missing** | The repository lacks **Kubernetes manifests** (Deployments, ClusterIP Services, Ingress routes, and HPA configurations) and Helm charts. |
| **General** | **Cache & Rate Limiting** | Under-implemented | Redis is running in the compose stack, but there is no rate-limiting middleware active on API Gateway endpoints. |

---

## 2. Red Team Audit: Disqualification Risks & Fatal Flaws

The following items present high risks of score deduction or stipend disqualification:

### A. Lack of Verification for the 1,000 req/min Throughput Target
*   **Audit finding**: The capstone non-functional requirements specify `Throughput: >= 1,000 req/min per service`.
*   **Vulnerability**: No load-testing scripts (e.g., using k6 or Autocannon) are present in the repository, and no performance benchmark results are documented. A board reviewer cannot verify if the NestJS TCP architecture satisfies this constraint.

### B. No Validation of Optimistic Locking on Stock Updates
*   **Audit finding**: Feature F-03 requires `Stock updates atomic; optimistic locking`.
*   **Vulnerability**: The `stock-microservice` handles database updates but does not enforce optimistic concurrent locking (`@VersionColumn` in TypeORM). Under high concurrency, simultaneous updates could result in dirty writes.

---

## 3. Scoring Breakdown & Stipend Valuation

### Category Scores (100-Point Scale)

1.  **Innovation & Problem Solving (14/15)**: Excellent work on the Transactional Outbox Pattern and Circuit Breaker wrappers. Lost 1 point for lacking automated fallback metrics reporting.
2.  **Technical Depth & Best Practices (20/25)**: Lost 5 points. The lack of Kubernetes configurations, CI/CD pipelines, and Prometheus/Jaeger integrations violates the "Production-Grade" criteria.
3.  **Functionality & User Experience (19/20)**: Sleek React dashboard, real-time Saga visualizer, and RBAC route guards. Lost 1 point for the lack of API Gateway rate limiting.
4.  **Documentation Quality (17/20)**: The `README.md` is well-structured, but the project lacks the comprehensive 8–15 page PDF report.
5.  **Deployment & Reliability (7/10)**: Docker Compose functions perfectly. Lost 3 points for the missing Kubernetes and load testing scripts.
6.  **Presentation & Polish (8/10)**: Lost 2 points because a 3-7 minute demo video has not yet been recorded.

### **Total Score: 85 / 100**

*   **Valuation**: An 85/100 meets the basic threshold to secure the **8,000 INR stipend**. However, because board reviewers look for Kubernetes setups (Week 4 deliverables) and GitHub CI/CD configs, leaving these empty risks dropping the score below 80, which leads to immediate disqualification.

---

## 4. Roadmap to a Perfect 100/100 Score

To secure the maximum score, implement the following additions before final submission:

### A. Generate Kubernetes Manifests
Add a `k8s/` directory to your repository root containing:
*   `ingress.yaml` (routing external traffic to the API Gateway).
*   `api-gateway-deployment.yaml` & `api-gateway-service.yaml`.
*   `orders-deployment.yaml` & `orders-service.yaml`.
*   `hpa.yaml` (Horizontal Pod Autoscaler target CPU thresholds).

### B. Define GitHub Actions CI/CD Pipeline
Create `.github/workflows/ci.yml` using a matrix build:
```yaml
name: Microservices CI
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        service: [api-gateway, orders-microservice, products-microservice]
    steps:
      - uses: actions/checkout@v4
      - name: Install & Test
        run: |
          cd ${{ matrix.service }}
          npm install
          npm run test
```

### C. Add Rate Limiting Middleware
Configure the NestJS Throttler guard on the API Gateway routes inside `app.module.ts` to enforce a rate limit of 100 requests per minute using Redis.

### D. Compile the Final Project Documentation PDF
Construct an A4 PDF booklet structured as follows:
1.  **Title Page**: Hero details and catchphrase.
2.  **Project Overview**: Objectives and target metrics.
3.  **Key Features Table**: Complete ID matrix.
4.  **Technology Stack Table**: Rationales and alternatives.
5.  **Architecture Diagram**: ASCII or visual flow diagram.
6.  **Technical Highlights**: Details of BOLA fixes, Outbox pattern, and Circuit Breakers.
7.  **Personal Reflection**: Growth and learnings.
