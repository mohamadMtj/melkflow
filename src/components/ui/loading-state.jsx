import { Loader2 } from "lucide-react";

export function PageLoading({ label = "در حال بارگذاری..." }) {
  return (
    <div
      role="status"
      className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted"
    >
      <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span className="text-xs">{label}</span>
    </div>
  );
}
