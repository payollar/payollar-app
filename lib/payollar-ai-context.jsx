"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

const PayollarAiContext = createContext({
  rateCardId: null,
  setRateCardId: () => {},
  editRevision: 0,
  notifyRateCardEdited: () => {},
});

export function PayollarAiProvider({ children }) {
  const [rateCardId, setRateCardId] = useState(null);
  const [editRevision, setEditRevision] = useState(0);

  const notifyRateCardEdited = useCallback(() => {
    setEditRevision((n) => n + 1);
  }, []);

  const value = useMemo(
    () => ({
      rateCardId,
      setRateCardId,
      editRevision,
      notifyRateCardEdited,
    }),
    [rateCardId, editRevision, notifyRateCardEdited]
  );

  return (
    <PayollarAiContext.Provider value={value}>
      {children}
    </PayollarAiContext.Provider>
  );
}

export function usePayollarAi() {
  return useContext(PayollarAiContext);
}
