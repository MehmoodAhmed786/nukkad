import type { ReactNode } from "react";
import { CustomerThemeProvider } from "@/components/customer-theme-provider";

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <CustomerThemeProvider>
      <div className="customer-theme-scope">{children}</div>
    </CustomerThemeProvider>
  );
}
