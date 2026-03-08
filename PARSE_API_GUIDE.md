# Part 4: DeepSeek Parsing API 实现指南

## ✅ 已完成的功能

### Step 4.1: 创建解析端点

已创建 API 端点：`app/api/ai/parse-paywall/route.ts`

## API 端点详情

### 端点信息

- **URL**: `/api/ai/parse-paywall`
- **方法**: `POST`
- **Content-Type**: `application/json`

### 输入格式

```json
{
  "paymentRequiredHeader": "base64编码的PAYMENT-REQUIRED头部字符串"
}
```

### 输出格式

```json
{
  "amount": "0.000100",
  "chain": "base-sepolia",
  "recipient": "0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3",
  "summary": "Pay 0.0001 ETH for premium data access",
  "extra": {
    "nonce": "abc123xyz",
    "timestamp": 1769658677725,
    "priceInWei": "100000000000000"
  }
}
```

## 功能特性

### 1. 解析 PAYMENT-REQUIRED 头部

- ✅ Base64 解码
- ✅ JSON 解析
- ✅ 提取支付信息（金额、接收者、随机数、时间戳）

### 2. 价格转换

- ✅ 将 wei 转换为 ETH
- ✅ 格式化为 6 位小数

### 3. DeepSeek AI 生成摘要

- ✅ 使用 DeepSeek API 生成人类可读的支付摘要
- ✅ 从 `.env.local` 读取 `DEEPSEEK_API_KEY`
- ✅ 生成简洁的单句摘要（少于 60 字符）

### 4. 错误处理和回退

- ✅ 如果解码失败，返回通用信息
- ✅ 如果 DeepSeek API 失败，使用默认摘要
- ✅ 确保 UI 不会因解析失败而崩溃

## 配置要求

### 环境变量

在 `.env.local` 中设置：

```env
DEEPSEEK_API_KEY=your_deepseek_api_key_here
```

### 回退机制

如果未配置 `DEEPSEEK_API_KEY`，端点将：
- ✅ 仍然解析支付信息
- ✅ 返回默认摘要：`Pay {amount} ETH for premium data`
- ✅ 不会导致错误或崩溃

## 测试示例

### 使用 cURL 测试

```bash
# 1. 创建测试数据
CHALLENGE='{"price":"100000000000000","recipient":"0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3","nonce":"test123","timestamp":1769658677725}'

# 2. Base64 编码
ENCODED=$(echo -n "$CHALLENGE" | base64)

# 3. 发送请求
curl -X POST http://localhost:3000/api/ai/parse-paywall \
  -H "Content-Type: application/json" \
  -d "{\"paymentRequiredHeader\":\"$ENCODED\"}"
```

### 使用 JavaScript 测试

```javascript
// 创建测试数据
const challengeData = {
  price: '100000000000000',  // 0.0001 ETH
  recipient: '0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3',
  nonce: 'test123',
  timestamp: Date.now()
};

// Base64 编码
const encoded = Buffer.from(JSON.stringify(challengeData)).toString('base64');

// 发送请求
const response = await fetch('http://localhost:3000/api/ai/parse-paywall', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    paymentRequiredHeader: encoded
  })
});

const result = await response.json();
console.log('解析结果:', result);
```

### 预期输出

```json
{
  "amount": "0.000100",
  "chain": "base-sepolia",
  "recipient": "0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3",
  "summary": "Pay 0.0001 ETH to 0x7300... for Base Sepolia data.",
  "extra": {
    "nonce": "test123",
    "timestamp": 1769658677725,
    "priceInWei": "100000000000000"
  }
}
```

## 集成到前端

### 在 page.tsx 中的使用

API 端点已经集成到前端的 `handleFetchPremiumData` 函数中：

```typescript
// 当收到 402 响应时
if (response.status === 402) {
  const paymentRequiredHeader = response.headers.get('PAYMENT-REQUIRED');

  // 调用解析端点
  const parseResponse = await fetch('/api/ai/parse-paywall', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      paymentRequiredHeader: paymentRequiredHeader,
    }),
  });

  const parsedData = await parseResponse.json();

  // 使用解析后的数据
  setPaymentInfo({
    amount: parsedData.amount,
    recipient: parsedData.recipient,
    chain: parsedData.chain,
    summary: parsedData.summary,
  });
}
```

## 错误处理示例

### 场景 1: 无效的 Base64

**输入**:
```json
{
  "paymentRequiredHeader": "invalid-base64!!!"
}
```

**输出**:
```json
{
  "amount": "0.0001",
  "chain": "base-sepolia",
  "recipient": "Unknown",
  "summary": "Payment required for premium data access"
}
```

### 场景 2: 缺少参数

**输入**:
```json
{}
```

**输出** (400):
```json
{
  "error": "缺少 paymentRequiredHeader 参数"
}
```

### 场景 3: DeepSeek API 失败

**行为**:
- 使用默认摘要：`Pay {amount} ETH for premium data`
- 不会抛出错误
- 正常返回 200 状态码

## DeepSeek 集成细节

### Prompt 模板

```
Generate a concise payment summary for a blockchain transaction.
Amount: {amount} ETH
Recipient: {recipient}
Chain: Base Sepolia
Purpose: Premium data access

Generate a single sentence summary (under 60 characters) explaining this payment. Start with "Pay" and be specific.
```

### API 参数

- **Model**: `deepseek-chat`
- **Max Tokens**: 50
- **Temperature**: 0.7
- **System Prompt**: 创建简洁的区块链交易支付摘要

### 示例生成的摘要

- ✅ "Pay 0.0001 ETH for premium data access"
- ✅ "Pay 0.0001 ETH to 0x7300... for Base Sepolia data"
- ✅ "Payment of 0.0001 ETH for API access"

## 性能和优化

### 响应时间

- **无 DeepSeek**: ~10-50ms（仅解析）
- **有 DeepSeek**: ~1-3秒（包含 AI 生成）

### 缓存建议

对于相同的金额和接收者，可以考虑缓存生成的摘要：

```typescript
// 伪代码
const cacheKey = `${amount}-${recipient}`;
const cached = cache.get(cacheKey);
if (cached) return cached;

// 调用 DeepSeek
const summary = await generateSummary();
cache.set(cacheKey, summary, { ttl: 3600 }); // 1小时
```

## 监控和日志

### 日志输出

- ✅ 解码失败日志
- ✅ 价格转换失败日志
- ✅ DeepSeek API 失败警告
- ✅ 未配置 API Key 警告

### 监控指标建议

- 请求总数
- 成功/失败率
- DeepSeek API 调用次数
- 平均响应时间
- 回退使用次数

## 故障排除

### 问题 1: 404 Not Found

**原因**: 端点路径错误或文件位置不正确

**检查**:
```bash
ls -la app/api/ai/parse-paywall/route.ts
```

**解决**: 确保文件在正确的位置

### 问题 2: 405 Method Not Allowed

**原因**: 使用了 GET 而不是 POST

**解决**: 确保使用 POST 方法

### 问题 3: DeepSeek API 失败

**检查环境变量**:
```bash
echo $DEEPSEEK_API_KEY
```

**行为**: 会使用默认摘要，不会影响功能

### 问题 4: 解析返回 Unknown

**原因**: PAYMENT-REQUIRED 头部格式不正确

**检查**: 确保头部是正确的 base64 编码的 JSON

## 下一步改进建议

1. **添加请求验证**
   - 验证 base64 格式
   - 验证以太坊地址格式
   - 验证金额范围

2. **增强摘要生成**
   - 支持多语言
   - 根据金额大小调整摘要详细程度
   - 添加交易用途分类

3. **性能优化**
   - 实现摘要缓存
   - 异步处理 DeepSeek 调用
   - 添加超时控制

4. **安全增强**
   - 添加请求速率限制
   - 验证请求来源
   - 加密敏感日志

5. **可观测性**
   - 添加 OpenTelemetry 追踪
   - 集成错误报告服务（Sentry）
   - 添加健康检查端点

## 实际测试结果

### 测试执行日期
2026-01-29

### 测试结果
✅ **成功！**

**输入**:
```json
{
  "price": "100000000000000",
  "recipient": "0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3",
  "nonce": "abc123xyz",
  "timestamp": 1769658677725
}
```

**输出**:
```json
{
  "amount": "0.000100",
  "chain": "base-sepolia",
  "recipient": "0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3",
  "summary": "Pay 0.0001 ETH to 0x7300... for Base Sepolia data.",
  "extra": {
    "nonce": "abc123xyz",
    "timestamp": 1769658677725,
    "priceInWei": "100000000000000"
  }
}
```

### 截图建议

建议截取以下内容用于交付：

1. ✅ API 请求（使用 Postman 或 cURL）
2. ✅ JSON 响应（格式化显示）
3. ✅ 浏览器开发者工具中的网络请求
4. ✅ 服务器日志（显示 DeepSeek API 调用）

## 相关文件

- `app/api/ai/parse-paywall/route.ts` - API 端点实现
- `app/page.tsx` - 前端集成（handleFetchPremiumData）
- `.env.local` - 环境变量配置
- `app/api/premium-data/route.ts` - 返回 402 响应的端点

## 总结

✅ **Part 4 已完成！**

- [x] 创建 `/api/ai/parse-paywall` 端点
- [x] 解析 PAYMENT-REQUIRED 头部
- [x] 使用 DeepSeek 生成摘要
- [x] 实现回退机制
- [x] 集成到前端
- [x] 测试并验证功能
- [x] 提供完整文档

端点已成功创建并测试，可以在实际应用中使用！
