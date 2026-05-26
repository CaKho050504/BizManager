# BizManager

Hệ thống quản lý doanh nghiệp — .NET 10 Web API + React 19 + TypeScript

## Tech Stack

- **Backend:** ASP.NET Core 10, Entity Framework Core 10, SQL Server
- **Frontend:** React 19, TypeScript, Vite, Ant Design 5, TanStack Query
- **Auth:** JWT + Refresh Token
- **AI:** OpenAI GPT-4o-mini

## Cài đặt môi trường

### Yêu cầu

- .NET SDK 10+
- Node.js 22+
- SQL Server (SQLEXPRESS01 hoặc full)

### Backend

```bash
# 1. Clone repo & vào thư mục backend
cd src/BizManager.API

# 2. Cấu hình secrets (không commit key thật)
dotnet user-secrets set "OpenAI:ApiKey" "sk-..."
dotnet user-secrets set "Jwt:SecretKey" "your-32-char-secret-here!!"

# 3. Tạo database & apply migration
dotnet ef database update --project ../BizManager.Infrastructure

# 4. Chạy API
dotnet run
# API chạy tại: http://localhost:5000
# Scalar docs: http://localhost:5000/scalar
```

### Frontend

```bash
cd frontend

# 1. Cài dependencies
npm install

# 2. Chạy dev server
npm run dev
# Chạy tại: http://localhost:5173
```

## Cấu trúc dự án

```
BizManager/
├── src/
│   ├── BizManager.API/           ← Controllers, Middleware, Program.cs
│   ├── BizManager.Application/   ← Use Cases, DTOs, Interfaces
│   ├── BizManager.Domain/        ← Entities, Enums
│   └── BizManager.Infrastructure/← EF Core, Services, AI
├── frontend/                     ← React + TypeScript + antd
├── tests/                        ← Unit & Integration tests
└── docs/                         ← Tài liệu dự án
```

## Git Workflow

```bash
# Tạo branch cho task mới
git checkout -b feature/ten-tinh-nang

# Commit theo Conventional Commits
git commit -m "feat(customer): add search by phone"

# Tạo Pull Request → 1 người review → merge vào main
```

## Migration (EF Core)

```bash
# Thêm migration mới
dotnet ef migrations add <TenMigration> \
  --project src/BizManager.Infrastructure \
  --startup-project src/BizManager.API

# Apply sau khi pull code mới
dotnet ef database update \
  --project src/BizManager.Infrastructure \
  --startup-project src/BizManager.API
```
