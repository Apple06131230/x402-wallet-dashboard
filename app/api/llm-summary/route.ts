import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { prompt } = await request.json();

    if (!prompt) {
      return NextResponse.json(
        { error: '缺少 prompt 参数' },
        { status: 400 }
      );
    }

    const deepseekApiKey = process.env.DEEPSEEK_API_KEY;

    if (!deepseekApiKey) {
      console.warn('未配置 DEEPSEEK_API_KEY，使用默认原因');
      return NextResponse.json({
        reason: 'Premium Data Access',
      });
    }

    const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${deepseekApiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        max_tokens: 50,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      throw new Error(`DeepSeek API 请求失败：${response.statusText}`);
    }

    const data = await response.json();
    const reason = data.choices?.[0]?.message?.content?.trim() || 'Premium Data Access';

    return NextResponse.json({ reason });
  } catch (error) {
    console.error('LLM Summary API 错误：', error);
    return NextResponse.json(
      {
        error: '生成原因失败',
        reason: 'Premium Data Access' 
      },
      { status: 500 }
    );
  }
}
