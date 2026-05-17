# 实时视频滤镜处理平台

基于 WebAssembly (Wasm) 的高性能实时视频滤镜处理平台，使用 Rust 编写滤镜算法，React + TypeScript 前端，Node.js + Express 后端，SQLite 数据库。

## 功能特性

- 🎥 **实时视频处理**：通过摄像头获取视频流，实时应用滤镜
- ⚡ **高性能 Wasm**：滤镜算法使用 Rust 编写，编译为 WebAssembly 执行
- 🎨 **多种滤镜**：内置 5 种滤镜效果（灰度、反色、边缘检测、复古、模糊）
- 📦 **滤镜管理**：完整的 CRUD API 管理滤镜元数据
- 💾 **SQLite 数据库**：存储滤镜名称、描述、作者等信息
- 🔧 **一键启动**：简单的 npm 脚本即可编译 Wasm 和启动服务

## 技术栈

### 前端
- React 18 + TypeScript
- Vite (构建工具)
- WebAssembly (wasm-bindgen)

### Wasm 滤镜
- Rust
- wasm-pack
- web-sys

### 后端
- Node.js + Express
- TypeScript
- SQLite3
- CORS 支持

## 前置要求

确保你的系统已安装：
- [Node.js](https://nodejs.org/) (v16 或更高)
- [Rust](https://www.rust-lang.org/tools/install)
- [wasm-pack](https://rustwasm.github.io/wasm-pack/installer/)

安装 wasm-pack：
```bash
cargo install wasm-pack
```

## 快速开始

### 1. 安装依赖

在项目根目录运行：
```bash
npm run install:all
```

这将安装根目录、前端和后端的所有依赖。

### 2. 编译 Rust Wasm 模块

```bash
npm run build:wasm
```

这将编译 `wasm-filters` 目录下的 Rust 代码为 Wasm 模块，并输出到 `frontend/public/wasm` 目录。

### 3. 初始化数据库

```bash
cd backend
npm run init-db
```

这将创建 SQLite 数据库并插入默认滤镜数据。

### 4. 启动服务

**同时启动前后端（推荐）：**
```bash
npm start
```

**或者分别启动：**
```bash
# 后端 (端口 5000)
cd backend && npm start

# 前端 (端口 3000)
cd frontend && npm start
```

### 5. 访问应用

打开浏览器访问：http://localhost:3000

## 项目结构

```
.
├── wasm-filters/          # Rust Wasm 滤镜模块
│   ├── src/
│   │   └── lib.rs        # 滤镜算法实现
│   └── Cargo.toml
├── frontend/              # React 前端
│   ├── src/
│   │   ├── components/   # React 组件
│   │   ├── services/     # API 和 Wasm 服务
│   │   ├── types.ts      # TypeScript 类型
│   │   ├── App.tsx       # 主应用
│   │   └── main.tsx      # 入口文件
│   ├── public/wasm/      # 编译后的 Wasm 文件
│   └── package.json
├── backend/               # Express 后端
│   ├── src/
│   │   ├── index.ts      # 服务器入口
│   │   ├── db.ts         # 数据库操作
│   │   ├── types.ts      # 类型定义
│   │   └── scripts/
│   │       └── init-db.ts # 数据库初始化脚本
│   ├── package.json
│   └── database.sqlite   # SQLite 数据库文件（运行时创建）
└── package.json           # 根目录配置
```

## API 接口

### 滤镜管理

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/filters` | 获取所有滤镜 |
| GET | `/api/filters/:id` | 获取单个滤镜 |
| POST | `/api/filters` | 创建新滤镜 |
| PUT | `/api/filters/:id` | 更新滤镜 |
| DELETE | `/api/filters/:id` | 删除滤镜 |
| GET | `/api/wasm/download` | 获取 Wasm 下载信息 |

### 请求示例

**创建滤镜：**
```bash
POST /api/filters
Content-Type: application/json

{
  "name": "grayscale",
  "description": "将图像转换为灰度图像",
  "author": "System"
}
```

## 滤镜说明

### 内置滤镜

1. **灰度 (grayscale)**
   - 使用加权平均公式：0.299R + 0.587G + 0.114B
   - 模拟人眼对不同颜色的敏感度

2. **反色 (invert)**
   - 每个颜色通道取反：255 - 原值
   - 产生底片效果

3. **边缘检测 (edge_detection)**
   - 使用 Sobel 算子
   - 检测图像中的边缘和轮廓

4. **复古 (sepia)**
   - 应用深褐色调
   - 怀旧照片效果

5. **模糊 (blur)**
   - 3x3 高斯核卷积
   - 平滑图像，减少噪点

## 开发说明

### 添加新滤镜

1. 在 `wasm-filters/src/lib.rs` 中添加新的滤镜函数：
```rust
#[wasm_bindgen]
pub fn my_filter(data: &mut [u8], width: u32, height: u32) {
    // 实现你的滤镜算法
}
```

2. 重新编译 Wasm：
```bash
npm run build:wasm
```

3. 在前端 `src/services/wasm.ts` 中添加调用逻辑

4. 通过后端 API 添加滤镜元数据

### 数据库管理

数据库文件位于 `backend/database.sqlite`。如需重置数据库：
```bash
cd backend
rm database.sqlite
npm run init-db
```

## 构建生产版本

```bash
# 编译 Wasm
npm run build:wasm

# 构建前端
npm run build:frontend

# 构建后端
npm run build:backend

# 全部构建
npm run build
```

## 浏览器支持

- Chrome 88+
- Firefox 85+
- Safari 14+
- Edge 88+

需要支持：
- WebAssembly
- MediaDevices API (摄像头访问)
- Canvas API

## 许可证

MIT License

## 贡献

欢迎提交 Issue 和 Pull Request！
