import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import DashboardPage from "@/pages/dashboard";
import TransactionsPage from "@/pages/transactions";
import AlertsPage from "@/pages/alerts";
import CasesPage from "@/pages/cases";
import CustomersPage from "@/pages/customers";
import ReportsPage from "@/pages/reports";
import FundFlowPage from "@/pages/fund-flow";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5 * 60 * 1000, // 5 minutes
    }
  }
});

function Router() {
  return (
    <Switch>
      <Route path="/" component={DashboardPage} />
      <Route path="/transactions" component={TransactionsPage} />
      <Route path="/fund-flow" component={FundFlowPage} />
      <Route path="/alerts" component={AlertsPage} />
      <Route path="/cases" component={CasesPage} />
      <Route path="/customers" component={CustomersPage} />
      <Route path="/reports" component={ReportsPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
