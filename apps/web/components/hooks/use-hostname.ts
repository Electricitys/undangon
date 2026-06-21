"use client";

import { useState, useEffect } from "react";

export function useOrigin() {
  const [origin, setOrigin] = useState<string>("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.origin);
    }
  }, []);

  return origin;
}
