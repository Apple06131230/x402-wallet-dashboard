type Status = "IDLE" | "AWAITING APPROVAL";

export default function StatusBadge({ status }: { status: Status }) {
  const isIdle = status === "IDLE";

  return (
    <span
      className={`
        ml-2 px-2 py-1 rounded-full text-xs font-semibold
        ${isIdle ? "bg-green-500 text-white" : "bg-orange-500 text-white"}
      `}
    >
      {status}
    </span>
  );
}