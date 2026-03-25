import { useEffect, useState } from "react";
import App from "./App";
import { pyApi } from "./api";

export default function AppWrapper() {
  const [ready, setReady] = useState(() => pyApi.isReady());

  useEffect(() => {
    if (ready) return;

    const markReady = () => {
      if (pyApi.isReady()) {
        setReady(true);
      }
    };

    window.addEventListener("pywebviewready", markReady);
    const interval = window.setInterval(markReady, 100);
    markReady();

    return () => {
      window.removeEventListener("pywebviewready", markReady);
      window.clearInterval(interval);
    };
  }, [ready]);

  if (!ready) return null;
  return <App />;
}
