import { Spinner } from "@repo/ui/components/ui/spinner";

export const LoadingPage = () => {
  return (
    <div className="fixed inset-0 flex items-center justify-center">
      <Spinner className="size-20" />
    </div>
  );
};
