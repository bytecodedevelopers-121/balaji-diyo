import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store/auth.store";
import { loginPathFor } from "@/lib/loginRedirect";
import { FullPageSpinner } from "@/components/ui/FullPageSpinner";

/**
 * Guards routes that require an authenticated session of any kind.
 * Redirects to /login, and back here afterwards, if the user is not authenticated.
 */
export function PrivateRoute() {
  const location = useLocation();
  const isLoading = useAuthStore((s) => s.isLoading);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (isLoading) return <FullPageSpinner />;

  if (!isAuthenticated) return <Navigate to={loginPathFor(location)} replace />;

  return <Outlet />;
}
