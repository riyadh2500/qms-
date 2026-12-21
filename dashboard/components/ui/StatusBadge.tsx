"use client";

type Status = "success" | "pending" | "failed" | string;

interface StatusBadgeProps {
  status: Status;
  className?: string;
}

function normalise(status: string): "success" | "pending" | "failed" {
  const s = status.toLowerCase();
  if (s === "success" || s === "1" || s === "0x1") return "success";
  if (s === "failed" || s === "fail" || s === "0" || s === "0x0") return "failed";
  return "pending";
}

export default function StatusBadge({ status, className = "" }: StatusBadgeProps) {
  const norm = normalise(status);

  const styles: Record<"success" | "pending" | "failed", string> = {
    success: "bg-green-900/40 text-green-400 border-green-800/50",
    pending: "bg-yellow-900/40 text-yellow-400 border-yellow-800/50",
    failed:  "bg-red-900/40  text-red-400  border-red-800/50",
  };

  const labels: Record<"success" | "pending" | "failed", string> = {
    success: "Success",
    pending: "Pending",
    failed: "Failed",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[norm]} ${className}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          norm === "success" ? "bg-green-400" : norm === "pending" ? "bg-yellow-400" : "bg-red-400"
        }`}
      />
      {labels[norm]}
    </span>
  );
}
