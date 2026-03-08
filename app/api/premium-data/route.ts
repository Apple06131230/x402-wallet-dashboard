import { NextResponse } from 'next/server';
import { createPublicClient, http } from 'viem';
import { baseSepolia } from 'viem/chains';


const PAYWALL_ADDRESS = process.env.PAYWALL_ADDRESS as `0x${string}` || '0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3';
const REQUIRED_PRICE = BigInt(process.env.REQUIRED_PRICE || '100000000000000');
const FACILITATOR_URL = 'https://x402.org/api/v1/verify';

const publicClient = createPublicClient({
  chain: baseSepolia,
  transport: http(process.env.RPC_URL || 'https://sepolia.base.org'),
});

function generatePaymentChallenge() {
  const challenge = {
    price: REQUIRED_PRICE.toString(),
    recipient: PAYWALL_ADDRESS,
    nonce: Math.random().toString(36).substring(2, 15),
    timestamp: Date.now(),
  };
  return Buffer.from(JSON.stringify(challenge)).toString('base64');
}

async function verifyWithFacilitator(proof: string): Promise<boolean> {
  try {
    const response = await fetch(FACILITATOR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proof }),
    });
    const result = await response.json();
    return result.valid === true;
  } catch (error) {
    console.error('Facilitator verification failed, falling back to local:', error);
    return false;
  }
}

async function verifyLocally(proof: string): Promise<boolean> {
  try {
    const decoded = JSON.parse(Buffer.from(proof, 'base64').toString());
    const { txHash, challenge } = decoded;

    console.log('开始本地验证:', { txHash, challenge });

    if (!txHash) {
      console.error('缺少交易哈希');
      return false;
    }

    const tx = await publicClient.getTransaction({ hash: txHash as `0x${string}` });

    if (!tx) {
      console.error('未找到交易:', txHash);
      return false;
    }

    console.log('找到交易:', {
      hash: tx.hash,
      to: tx.to,
      value: tx.value.toString(),
      blockNumber: tx.blockNumber,
    });

    const isValid =
      tx.to?.toLowerCase() === PAYWALL_ADDRESS.toLowerCase() &&
      tx.value >= REQUIRED_PRICE;

    console.log('验证结果:', {
      isValid,
      expectedTo: PAYWALL_ADDRESS,
      actualTo: tx.to,
      expectedValue: REQUIRED_PRICE.toString(),
      actualValue: tx.value.toString(),
    });

    return isValid;
  } catch (error) {
    console.error('本地验证失败:', error);
    return false;
  }
}

export async function GET(request: Request) {
  const proof = request.headers.get('PAYMENT-SIGNATURE') || request.headers.get('proof');

  if (!proof) {
    const challenge = generatePaymentChallenge();
    console.log('未提供支付证明，返回 402 挑战');
    return new NextResponse('Payment Required', {
      status: 402,
      headers: {
        'PAYMENT-REQUIRED': challenge,
        'WWW-Authenticate': `PaymentRequired realm="premium-data", challenge="${challenge}"`,
      },
    });
  }

  console.log('收到支付证明，开始验证...');

  let isVerified = await verifyWithFacilitator(proof);

  if (!isVerified) {
    console.log('第三方验证失败，尝试本地验证...');
    isVerified = await verifyLocally(proof);
  }

  if (isVerified) {
    console.log('支付验证成功！');
    return NextResponse.json({
      secret_data: 'The Eagle has landed. Mission Success.'
    });
  } else {
    console.error('支付验证失败');

    const challenge = generatePaymentChallenge();
    return new NextResponse('Invalid Payment Proof', {
      status: 402,
      headers: { 'PAYMENT-REQUIRED': challenge },
    });
  }
}

export async function POST(request: Request) {
  return GET(request);
}

export async function OPTIONS() {
  return new NextResponse(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, PAYMENT-SIGNATURE',
    },
  });
}