import { useCallback, useState } from "react";

export function useToast() {
  const [toast, setToastState] = useState(null);

  const showToast = useCallback((message) => {
    setToastState(message);
    setTimeout(() => setToastState(null), 2800);
  }, []);

  return { toast, showToast };
}
