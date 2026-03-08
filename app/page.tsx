'use client';
import Image from "next/image";
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useEffect, useState } from 'react';
import { useAccount, useChainId, useBalance, useSendTransaction, useWaitForTransactionReceipt } from 'wagmi';
import { sepolia,baseSepolia } from 'wagmi/chains';
import { parseEther } from 'viem';
import { x402Client } from '@x402/core/client';
import { x402HTTPClient } from '@x402/core/http';
import { ExactEvmScheme, toClientEvmSigner } from '@x402/evm';
import type { PaymentRequired } from '@x402/core/types';

type Status = "IDLE" | "AWAITING APPROVAL" | 'PAYING';

interface RequestLog {
  timestamp: string;
  endpoint: string;
  amount: string;
  recipient: string;
  decision: "Approved" | "Rejected";
  outcome: "Success" | "Fail";
  txHash?: string;
}

const StatusBadge = ({ status }: { status: Status }) => {
  return (
    <span
      className={`
        ml-3 px-2 py-1 rounded-full text-xs font-semibold
        ${status === "IDLE" ? "bg-green-500 text-white" : status === "AWAITING APPROVAL" ? "bg-orange-500 text-white" : "bg-blue-500 text-white"}
      `}
    >
      {status === "IDLE" ? "闲置" : status === "AWAITING APPROVAL" ? "等待批准" : "处理中"}
    </span>
  );
};

interface Transaction {
  hash: string; 
  timestamp: number; 
}

export default function Home() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const chain = [sepolia,baseSepolia].find(c => c.id === chainId);
  const { data: balance } = useBalance({ address: isConnected ? address : undefined }); 
  const { sendTransaction, data: txHash, isPending: isSendPending } = useSendTransaction();
  const { isLoading: isTxLoading, isSuccess: isTxSuccess } = useWaitForTransactionReceipt({
    hash: txHash
  });

  const [requestLogs, setRequestLogs] = useState<RequestLog[]>([]);
  const maxPerRequest = 0.0002;


 const [paymentChallenge, setPaymentChallenge] = useState("");
 const [status, setStatus] = useState<Status>("IDLE");
 const [isModalOpen,setIsModalOpen] = useState(false)
 const agentRequestAmount = '0.0001'

 const [llmReason, setLlmReason] = useState<string>("API Access – Weather Data");
 const [premiumData, setPremiumData] = useState<string | null>(null);
 const [paymentInfo, setPaymentInfo] = useState<{
   amount: string;
   recipient: string;
   chain: string;
   summary: string;
 } | null>(null);

 const [currentPaymentRequired, setCurrentPaymentRequired] = useState<PaymentRequired | null>(null);
 const [isPaymentTransaction, setIsPaymentTransaction] = useState(false);


const getRequestLogs = (): RequestLog[] => {
    const storedLogs = localStorage.getItem("x402RequestLogs");
    return storedLogs ? JSON.parse(storedLogs) : [];
  };

  const saveRequestLog = (newLog: RequestLog) => {
    const currentLogs = getRequestLogs();
    const updatedLogs = [newLog, ...currentLogs].slice(0, 10); 
    localStorage.setItem("x402RequestLogs", JSON.stringify(updatedLogs));
    setRequestLogs(updatedLogs); 
  };

 const fetchLLMSummary = async (amount: string, recipient: string) => {
   try {
     const response = await fetch("/api/llm-summary", {
       method: "POST",
       headers: {
         "Content-Type": "application/json",
       },
       body: JSON.stringify({
         prompt: `简要说明为什么需要支付 ${amount} ETH 到 ${recipient}，用于访问高级数据。回复控制在10个字以内。`,
       }),
     });

     const data = await response.json();
     return data.reason || "Premium Data Access";
   } catch (err) {
     console.error("LLM摘要调用失败：", err);
     return "Premium Data Access";
   }
 };

 const fetchLLMReason = async () => {
  const prompt = "生成一个AI智能体花费0.0001 ETH的随机合理原因，控制在5个词以内。";
  try {
    const response = await fetch("/api/premium-data", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: prompt,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(`API请求失败：${data.error || response.statusText}`);
    }

    if (!data.reason) {
      throw new Error("API返回结果无有效内容");
    }

    setLlmReason(data.reason);
  } catch (err) {
    console.error("API调用失败：", err);
    setLlmReason("API Access – Weather Data"); 
  }
}

  const shortenAddress = (addr: string | undefined) => {
    if (!addr) return '未知地址';
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  };

  const copyAddress = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      alert('钱包地址已复制到剪贴板！');
    } catch (err) {
      console.error('复制失败：', err);
      alert('复制地址失败，请手动复制');
    }
  };

const [transactions, setTransactions] = useState<Transaction[]>([]);

useEffect(() => {
  const stored = localStorage.getItem('walletTransactions');
  if (stored) {
    setTransactions(JSON.parse(stored));
  }
}, []);

useEffect(() => {
  setRequestLogs(getRequestLogs());
}, []);

useEffect(() => {
  if (txHash && isTxSuccess) {
    setTransactions((prevTransactions) => {
      const newTx = { hash: txHash, timestamp: Date.now() };
      const updatedTxs = [newTx, ...prevTransactions].slice(0, 5);
      localStorage.setItem('walletTransactions', JSON.stringify(updatedTxs));


  if (!isPaymentTransaction) {
      saveRequestLog({
        timestamp: new Date().toISOString(),
        endpoint: "测试ETH发送",
        amount: "0.001",
        recipient: "0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3",
        decision: "Approved",
        outcome: "Success",
        txHash: txHash 
        });
      }

      if (isPaymentTransaction && paymentChallenge) {
        handleRetryWithPayment(txHash);
      } else {
        setStatus('IDLE');
        setIsModalOpen(false);
      } 

      return updatedTxs;
    });
  }
}, [txHash, isTxSuccess, isPaymentTransaction, paymentChallenge]);

const handleRetryWithPayment = async (transactionHash: string) => {
  try {
    if (!address || !paymentChallenge || !paymentInfo) {
      throw new Error('缺少必要的支付信息');
    }

    const challengeDecoded = JSON.parse(
      Buffer.from(paymentChallenge, 'base64').toString('utf-8')
    );

    const proof = {
      challenge: paymentChallenge,
      txHash: transactionHash,
      chainId: chainId, 
      timestamp: Date.now(),
      ...challengeDecoded, 
    };

    const proofPayload = Buffer.from(JSON.stringify(proof)).toString('base64');

    console.log('发送支付证明:', { transactionHash, chainId, proof });

    const retryResponse = await fetch('/api/premium-data', {
      headers: {
        'PAYMENT-SIGNATURE': proofPayload,
      },
    });

    if (retryResponse.ok) {
      const data = await retryResponse.json();
      setPremiumData(data.secret_data || JSON.stringify(data));
      alert('支付成功！已获取高级数据');


      saveRequestLog({
        timestamp: new Date().toISOString(),
        endpoint: "/api/premium-data",
        amount: paymentInfo?.amount || "0.0001",
        recipient: paymentInfo?.recipient || "Unknown",
        decision: "Approved",
        outcome: "Success",
        txHash: transactionHash 
      });


      setStatus('IDLE');
      setIsModalOpen(false);
    } else if (retryResponse.status === 402) {
      const errorText = await retryResponse.text();
      console.error('支付验证失败，服务器响应:', errorText);
      alert('支付验证失败。请检查：\n1. 交易是否在正确的网络（Base Sepolia）\n2. 交易金额是否正确\n3. 收款地址是否正确');
      setStatus('IDLE');
      setIsModalOpen(false);
    } else {
      alert(`请求失败: ${retryResponse.statusText}`);
      setStatus('IDLE');
      setIsModalOpen(false);
    }
  } catch (err) {
    console.error('重试请求失败:', err);
    alert('验证支付时发生错误');
    setStatus('IDLE');
    setIsModalOpen(false);
  } finally {
    setIsPaymentTransaction(false);
  }
};

  const handleFetchPremiumData = async () => {
  if (!isConnected || !address) {
    alert("请先连接钱包");
    return;
  }

  try {
    setStatus("IDLE");
    setPremiumData(null);

    const response = await fetch('/api/premium-data');
    const endpoint = "/api/ai/parse-paywall";
    const timestamp = new Date().toISOString();

    if (response.status === 402) {
      const paymentRequiredHeader = response.headers.get('PAYMENT-REQUIRED');

      if (!paymentRequiredHeader) {
        alert('服务器未返回支付要求信息');
        saveRequestLog({
          timestamp,
          endpoint,
          amount: "0.0000",
          recipient: "Unknown",
          decision: "Rejected",
          outcome: "Fail",
          txHash: undefined
        });
        return;
      }

      try {
        const parseResponse = await fetch('/api/ai/parse-paywall', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            paymentRequiredHeader: paymentRequiredHeader,
          }),
        });

        if (!parseResponse.ok) {
          throw new Error('解析支付信息失败');
        }

        const parsedData = await parseResponse.json();
        console.log('解析后的支付信息:', parsedData);

        setPaymentInfo({
          amount: parsedData.amount,
          recipient: parsedData.recipient,
          chain: parsedData.chain === 'base-sepolia' ? 'Base Sepolia' : parsedData.chain,
          summary: parsedData.summary,
        });

        const currentAmount = parseFloat(parsedData.amount); 
        let decision: "Approved" | "Rejected";
        const outcome = "Success";

        if (currentAmount > maxPerRequest) {
          decision = "Rejected";
          alert(`Policy blocked: 金额 ${parsedData.amount} ETH 超过单次最大限额 ${maxPerRequest} ETH`);
          setStatus("IDLE");
        } else {
          decision = "Approved";
          setPaymentChallenge(paymentRequiredHeader);
          setStatus("AWAITING APPROVAL");
          setIsModalOpen(true);
        }

        saveRequestLog({
          timestamp,
          endpoint,
          amount: parsedData.amount,
          recipient: parsedData.recipient,
          decision,
          outcome,
          txHash: undefined
        });

      } catch (parseError) {
        console.error('调用解析端点失败:', parseError);
        alert('解析支付信息时发生错误');
        setStatus("IDLE");
        saveRequestLog({
          timestamp,
          endpoint,
          amount: "0.0000",
          recipient: "Unknown",
          decision: "Rejected",
          outcome: "Fail",
          txHash: undefined
        });
      }
    } else if (response.ok) {
      const data = await response.json();
      setPremiumData(data.secret_data || JSON.stringify(data));
      alert('成功获取高级数据！');
      saveRequestLog({
        timestamp: new Date().toISOString(),
        endpoint: "/api/premium-data",
        amount: "0.0000",
        recipient: "Unknown",
        decision: "Approved",
        outcome: "Success",
        txHash: undefined
      });
    } else {
      alert(`请求失败: ${response.statusText}`);
      saveRequestLog({
        timestamp: new Date().toISOString(),
        endpoint: "/api/premium-data",
        amount: "0.0000",
        recipient: "Unknown",
        decision: "Rejected",
        outcome: "Fail",
        txHash: undefined
      });
    }
  } catch (err) {
    console.error('获取高级数据失败:', err);
    alert('获取高级数据时发生错误');
    setStatus("IDLE");
    saveRequestLog({
      timestamp: new Date().toISOString(),
      endpoint: "/api/premium-data",
      amount: "0.0000",
      recipient: "Unknown",
      decision: "Rejected",
      outcome: "Fail",
      txHash: undefined
    });
  }
};

  const handleReject = () => {
    setStatus("IDLE");
    setIsModalOpen(false);
    setPaymentInfo(null);
    setPremiumData(null);
  };

  const handleApproveAndPay = async () => {
    if (!address || !paymentInfo || !paymentChallenge) {
      alert('缺少必要的支付信息');
      return;
    }

    setStatus("PAYING");
    setIsPaymentTransaction(true);

    try {
      await sendTransaction({
        to: paymentInfo.recipient as `0x${string}`,
        value: parseEther(paymentInfo.amount),
      });

    } catch (err) {
      console.error('批准并支付失败：', err);
      alert('交易发送失败，请检查钱包余额和网络配置');
      setStatus("IDLE");
      setIsModalOpen(false);
      setIsPaymentTransaction(false);
    }
  };

  const handleSendTestEth = () => {
    if (!isConnected || !address) {
      alert('请先连接钱包！');
      return;
    }
    const targetAddress = '0x73008FACF81Bdccd9618EB36b22DaE83041Da3C3'; 
    if (!targetAddress.includes('0x') || targetAddress.length !== 42) {
      alert('请先配置正确的目标钱包地址！');
      return;
    }

    try {
      setStatus('AWAITING APPROVAL');
      sendTransaction({
        to: targetAddress,
        value: parseEther('0.001'),
      });
    } catch (err) {
      console.error('发送交易失败：', err);
      alert('发送交易失败，请检查钱包余额和网络配置');
      setStatus('IDLE')
    }
  };


const RequestLogPanel = () => {

const renderTxHash = (txHash?: string) => {
    if (!txHash) return "无交易记录";
    const shortenedTxHash = `${txHash.slice(0, 6)}...${txHash.slice(-4)}`;
  }

  return (
    <div className="p-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 mt-8">
      <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mb-4"> Request Log </h3>
      {requestLogs.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-zinc-100 dark:bg-zinc-800">
                <th className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">Timestamp</th>
                <th className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">Endpoint</th>
                <th className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">Amount (ETH)</th>
                <th className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">Recipient</th>
                <th className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">Decision</th>
                <th className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">Outcome</th>
                <th className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">Tx Hash / Payment ID</th>
              </tr>
            </thead>
            <tbody>
              {requestLogs.map((log, index) => (
                <tr key={index} className="bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800">
                  <td className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-700 dark:text-zinc-300">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>

                  <td className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-700 dark:text-zinc-300 font-mono">
                    {log.endpoint || "未知接口"}
                  </td>

                  <td className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-700 dark:text-zinc-300 font-mono">
                    {log.amount}
                  </td>

                  <td className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-700 dark:text-zinc-300 font-mono">
                    {log.recipient 
                      ? `${log.recipient.slice(0, 6)}...${log.recipient.slice(-4)}` 
                      : "未知地址"}
                  </td>

                  <td className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-sm">
                    {log.decision === "Approved" ? (
                      <span className="text-green-600 dark:text-green-400 font-medium">Approved</span>
                    ) : (
                      <span className="text-red-600 dark:text-red-400 font-medium">Rejected (Policy blocked)</span>
                    )}
                  </td>

                  <td className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-700 dark:text-zinc-300">
                    {log.outcome}
                  </td>
                  
                  <td className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-700 dark:text-zinc-300 font-mono">
                    {renderTxHash(log.txHash)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-zinc-500 dark:text-zinc-400">暂无请求记录</p>
      )}
    </div>
  );
};

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex min-h-screen w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
        <Image
          className="dark:invert"
          src="/next.svg"
          alt="Next.js logo"
          width={100}
          height={20}
          priority
        />
      
        <div className="my-8">
          <ConnectButton showBalance={true} />
        </div>

        <div className="w-full max-w-2xl gap-8 mt-12 flex flex-col">
          <div className="p-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
            <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mb-4">钱包信息</h3>
            {isConnected ? (
              <div className="flex flex-col gap-3">
                <p className="text-zinc-700 dark:text-zinc-300">
                  地址：<span className="font-mono">{shortenAddress(address)}</span>
                  <button 
                    onClick={copyAddress} 
                    className="ml-3 px-2 py-1 text-xs rounded bg-blue-500 text-white hover:bg-blue-600"
                  >
                    复制
                  </button>
                  <StatusBadge status={status}/>
                </p >
                <p className="text-zinc-700 dark:text-zinc-300">
                  网络：<span>{chain?.name || '未知网络'}</span>
                </p >
              </div>
            ) : (
              <p className="text-zinc-500 dark:text-zinc-400">请连接钱包以查看信息</p >
            )}
          </div>

          <div className="p-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
            <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mb-4">x402 支付协议演示</h3>
            <button
              onClick={handleFetchPremiumData}
              disabled={!isConnected || status !== "IDLE"}
              className="px-6 py-2 rounded-lg bg-blue-500 text-white hover:bg-blue-600 disabled:bg-blue-300 disabled:cursor-not-allowed"
            >
              Fetch Premium Data
            </button>

            {premiumData && (
              <div className="mt-4 p-4 rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
                <h4 className="text-sm font-semibold text-green-900 dark:text-green-100 mb-2">✅ 成功获取高级数据：</h4>
                <p className="text-sm text-green-800 dark:text-green-200 font-mono">
                  {premiumData}
                </p>
              </div>
            )}
          </div>

          <div className="p-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
            <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mb-4">钱包余额</h3>
            {isConnected ? (
              <p className="text-zinc-700 dark:text-zinc-300 text-lg">
                {balance?.formatted || '0.00'} ETH
                <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-2">
                  （{balance?.value?.toString() || '0'} wei）
                </span>
              </p >
            ) : (
              <p className="text-zinc-500 dark:text-zinc-400">请连接钱包以查看余额</p >
            )}
          </div>

          <div className="p-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
            <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mb-4">发送测试 ETH</h3>
            <button
              onClick={handleSendTestEth}
              disabled={!isConnected || isSendPending || isTxLoading}
              className="px-6 py-2 rounded-lg bg-green-500 text-white hover:bg-green-600 disabled:bg-green-300 disabled:cursor-not-allowed"
            >
              {isSendPending ? '准备交易中...' : isTxLoading ? '交易确认中...' : '发送 0.001 测试 ETH'}
            </button>
            {txHash && (
              <div className="mt-4 text-zinc-700 dark:text-zinc-300">
                <p className="mb-2">交易哈希：<span className="font-mono text-sm">{txHash.slice(0, 12)}...</span></p >
                <a
                  href={`https://sepolia.etherscan.io/tx/${txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-500 hover:underline text-sm"
                >
                  前往 Sepolia 区块浏览器查看（若网络不一致，请切换对应区块浏览器）
                </a >
              </div>
            )}
          </div>

          <div className="p-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
            <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mb-4">最近交易（最近5笔）</h3>
            {transactions.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {transactions.map((tx, index) => (
                  <li key={index} className="p-3 rounded bg-white dark:bg-zinc-800 border border-zinc-100 dark:border-zinc-700">
                    <a
                      href={`https://sepolia.etherscan.io/tx/${tx.hash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-500 hover:underline font-mono text-sm"
                    >
                      {tx.hash.slice(0, 12)}...
                    </a >
                    <span className="ml-4 text-xs text-zinc-500 dark:text-zinc-400">
                      {new Date(tx.timestamp).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-zinc-500 dark:text-zinc-400">暂无交易记录</p >
            )}
          </div>
        <RequestLogPanel />
        </div>

        {isModalOpen && paymentInfo && (
          <div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50">
            <div className="bg-white dark:bg-zinc-900 p-6 rounded-lg w-full max-w-md">
              <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mb-4">🔐 Payment Required</h3>
              <div className="space-y-3 mb-6">
                <p className="text-zinc-700 dark:text-zinc-300">
                  <span className="font-medium">Summary:</span> {paymentInfo.summary}
                </p>
                <p className="text-zinc-700 dark:text-zinc-300">
                  <span className="font-medium">Amount:</span> {paymentInfo.amount} ETH
                </p>
                <p className="text-zinc-700 dark:text-zinc-300">
                  <span className="font-medium">Chain:</span> {paymentInfo.chain}
                </p>
                <p className="text-zinc-700 dark:text-zinc-300 break-all">
                  <span className="font-medium">Recipient:</span> {paymentInfo.recipient.slice(0, 6)}...{paymentInfo.recipient.slice(-4)}
                </p>

                {txHash && (
                  <div className="mt-2 text-sm">
                    <p className="text-zinc-600 dark:text-zinc-400">
                      <span className="font-medium">Transaction Hash:</span> {txHash.slice(0, 12)}...
                    </p>
                    <a
                      href={`https://sepolia.base.org/tx/${txHash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-500 hover:underline"
                    >
                      View on Base Sepolia Explorer
                    </a>
                  </div>
                )}

              </div>
              <div className="flex gap-4">
                <button
                  onClick={handleReject}
                  disabled={status === "PAYING"}
                  className="flex-1 px-4 py-2 rounded-lg bg-zinc-200 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-300 dark:hover:bg-zinc-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Reject
                </button>
                <button
                  onClick={handleApproveAndPay}
                  disabled={status === "PAYING"}
                  className="flex-1 px-4 py-2 rounded-lg bg-green-500 text-white hover:bg-green-600 disabled:bg-green-300 disabled:cursor-not-allowed"
                >
                  {status === "PAYING" ? "Processing..." : "Approve & Pay"}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col items-center gap-6 text-center sm:items-start sm:text-left">
          <h1 className="max-w-xs text-3xl font-semibold leading-10 tracking-tight text-black dark:text-zinc-50">
            To get started, edit the page.tsx file.
          </h1>
          <p className="max-w-md text-lg leading-8 text-zinc-600 dark:text-zinc-400">
            Looking for a starting point or more instructions? Head over to{" "}
            <a
              href="https://vercel.com/templates?framework=next.js&utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
              className="font-medium text-zinc-950 dark:text-zinc-50"
            >
              Templates
            </a >{" "}
            or the{" "}
            <a
              href="https://nextjs.org/learn?utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
              className="font-medium text-zinc-950 dark:text-zinc-50"
            >
              Learning
            </a >{" "}
            center.
          </p >
        </div>
        <div className="flex flex-col gap-4 text-base font-medium sm:flex-row">
          <a
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-background transition-colors hover:bg-[#383838] dark:hover:bg-[#ccc] md:w-[158px]"
            href="https://vercel.com/new?utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Image
              className="dark:invert"
              src="/vercel.svg"
              alt="Vercel logomark"
              width={16}
              height={16}
            />
            Deploy Now
          </a >
          <a
            className="flex h-12 w-full items-center justify-center rounded-full border border-solid border-black/[.08] px-5 transition-colors hover:border-transparent hover:bg-black/[.04] dark:border-white/[.145] dark:hover:bg-[#1a1a1a] md:w-[158px]"
            href="https://nextjs.org/docs?utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
            target="_blank"
            rel="noopener noreferrer"
          >
            Documentation
          </a >
        </div>
      </main>
    </div>
  );
 }
