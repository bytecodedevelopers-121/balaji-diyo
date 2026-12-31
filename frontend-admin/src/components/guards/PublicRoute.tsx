import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store/auth.store";
import { pathAfterLogin } from "@/lib/loginRedirect";
import { FullPageSpinner } from "@/components/ui/FullPageSpinner";

/**
 * Guards routes that should only be visible to signed-out visitors (e.g.
 * /login). Redirects to the page they came for, or Packages, if a session
 * already exists.
 */
export function PublicRoute() {
  const { search } = useLocation();
  const isLoading = useAuthStore((s) => s.isLoading);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (isLoading) return <FullPageSpinner />;

  if (isAuthenticated) {
    return <Navigate to={pathAfterLogin(search)} replace />;
  }

  return <Outlet />;
}
