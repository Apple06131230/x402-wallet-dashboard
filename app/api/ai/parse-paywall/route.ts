import { NextResponse } from 'next/server';

const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY!;
const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';

const DEFAULT_PAYMENT_INFO : PaymentInfo = {
  amount: "0.0001",
  chain: "base-sepolia",
  recipient: "0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3",
  summary: "Pay 0.0001 ETH for premium data"
};

async function parseWithDeepSeek(rawHeader: string) {
  try {
    const response = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: `你需要从以下字符串中提取支付信息，必须返回严格的 JSON 格式，不能包含任何额外内容（如注释、反引号、说明文字）。
原始字符串：${rawHeader}
提取规则：
1. amount：字符串类型，ETH 单位，保留 6 位小数（若提取不到则填 "0.0001"）；
2. chain：固定返回字符串 "base-sepolia"，无需从原始字符串提取；
3. recipient：完整的 0x 开头以太坊地址（若提取不到则填 "0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3"）；
4. summary：格式固定为 "Pay [amount] ETH for premium data"（[amount] 替换为提取到的金额）。
返回示例：{"amount":"0.000100","chain":"base-sepolia","recipient":"0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3","summary":"Pay 0.0001 ETH for premium data"}`
          }
        ],
        temperature: 0.1
      })
    });

    if (!response.ok) throw new Error(`DeepSeek 调用失败: ${response.status}`);
    const data = await response.json();
    const aiContent = data.choices[0].message.content.trim()
    .replace(/^```json|^```|```$/g, '')
    .trim();
return JSON.parse(aiContent);
  } catch (err) {
    console.error('DeepSeek 解析失败:', err);
    return DEFAULT_PAYMENT_INFO;
  }
}

export async function POST(request: Request) {
  try {
    const { header } = await request.json();
    return handleRequest(header);
  } catch (err) {
    console.error('接口异常(POST):', err);
    return NextResponse.json(DEFAULT_PAYMENT_INFO);
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const header = searchParams.get('header');
    return handleRequest(header);
  } catch (err) {
    console.error('接口异常(GET):', err);
    return NextResponse.json(DEFAULT_PAYMENT_INFO);
  }
}

async function handleRequest(header?: string) {
  if (!header) return NextResponse.json(DEFAULT_PAYMENT_INFO);

  const parsedData = await parseWithDeepSeek(header);
  return NextResponse.json(parsedData || DEFAULT_PAYMENT_INFO);
}

interface PaymentInfo {
  amount: string;
  chain: string;
  recipient: string;
  summary: string;
}

