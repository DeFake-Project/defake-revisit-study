import {
  Alert, Button, Container, LoadingOverlay,
} from '@mantine/core';
import { ReactNode, useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { IconInfoCircle } from '@tabler/icons-react';
import { useAuth } from './store/hooks/useAuth';
import { useStorageEngine } from './storage/storageEngineHooks';
import type { AuthorizedUserAccess } from './storage/engines/types';
import { canManageUsers, canViewPrivateStudy } from './utils/userPermissions';

interface ProtectedRouteProps {
  children: ReactNode;
  requireAccess?: 'admin' | 'viewStudy';
  paramToCheck?: string;
  paramCallback?: (paramToCheck: string) => Promise<boolean>;
  resolveParam?: (paramToCheck: string) => string;
  allowSupabaseSetup?: boolean;
}

function UnauthorizedAlert() {
  return (
    <Container mt={40} maw={640}>
      <Alert title="Unauthorized Access" color="red" icon={<IconInfoCircle />}>
        You are not authorized to view this page.
      </Alert>
    </Container>
  );
}

function RetryAlert({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <Alert title={title} color="red">
      <span>Check your connection and </span>
      <Button onClick={onRetry}>Retry</Button>
    </Alert>
  );
}

// Wrapper component which only allows authorized users to access its child components.
export function ProtectedRoute({
  children, requireAccess = 'admin', paramToCheck, paramCallback, resolveParam, allowSupabaseSetup = false,
}: ProtectedRouteProps) {
  const {
    user, verifyUserAccess, logout, supabaseAuthStatus, triggerAuth,
  } = useAuth();
  const { storageEngine, configuredStorageEngine } = useStorageEngine();
  const [routeAccess, setRouteAccess] = useState<{
    key: string; status: 'allow' | 'login' | 'forbidden' | 'error';
  } | null>(null);
  const [supabaseAccess, setSupabaseAccess] = useState<{
    route: string; status: 'public' | 'protected' | 'error';
  } | null>(null);
  const [accessCheck, setAccessCheck] = useState<{
    key: string; result: AuthorizedUserAccess | null | 'error';
  } | null>(null);
  const [routeRetry, setRouteRetry] = useState(0);
  const params = useParams();
  const isSupabase = (configuredStorageEngine ?? storageEngine)?.getEngine() === 'supabase';
  const studyParam = paramToCheck ? params[paramToCheck] : undefined;
  const resolvedStudyId = studyParam ? (resolveParam?.(studyParam) ?? studyParam) : undefined;
  const route = `${studyParam ?? ''}:${params.analysisTab ?? ''}:${routeRetry}`;
  const access = supabaseAccess?.route === route ? supabaseAccess.status : 'checking';
  const accessCheckKey = `${route}:${user.user?.uid ?? ''}:${supabaseAuthStatus}`;
  const verifiedAccess = accessCheck?.key === accessCheckKey ? accessCheck.result : undefined;

  // Keyed so a decision for one study or user is never applied to another.
  const routeKey = `${requireAccess}:${studyParam ?? ''}:${user.user?.uid ?? ''}:${user.role ?? ''}:${routeRetry}`;
  const routeStatus = routeAccess?.key === routeKey ? routeAccess.status : 'loading';

  const isAllowed = (authorized: AuthorizedUserAccess) => (requireAccess === 'admin'
    ? canManageUsers(authorized.role)
    : canViewPrivateStudy(authorized.role, authorized.studyIds, resolvedStudyId));

  useEffect(() => {
    if (!isSupabase) return undefined;
    if (!paramCallback || !studyParam || params.analysisTab === 'manage' || params.analysisTab === 'storage') {
      setSupabaseAccess({ route, status: 'protected' });
      return undefined;
    }
    let cancelled = false;
    paramCallback(studyParam)
      .then((protectedRoute) => { if (!cancelled) setSupabaseAccess({ route, status: protectedRoute ? 'protected' : 'public' }); })
      .catch(() => { if (!cancelled) setSupabaseAccess({ route, status: 'error' }); });
    return () => { cancelled = true; };
  }, [isSupabase, paramCallback, studyParam, params.analysisTab, route]);

  useEffect(() => {
    if (!isSupabase || access !== 'protected' || !user.role
      || (supabaseAuthStatus !== 'enabled' && supabaseAuthStatus !== 'disabled')) {
      setAccessCheck(null);
      return undefined;
    }
    let cancelled = false;
    setAccessCheck(null);
    verifyUserAccess(user)
      .then(async (authorized) => {
        if (cancelled) return;
        if (!authorized) await logout();
        if (!cancelled) setAccessCheck({ key: accessCheckKey, result: authorized });
      })
      .catch(() => { if (!cancelled) setAccessCheck({ key: accessCheckKey, result: 'error' }); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSupabase, access, user.role, supabaseAuthStatus, accessCheckKey]);

  useEffect(() => {
    if (isSupabase) return undefined;
    let cancelled = false;
    const finish = (status: 'allow' | 'login' | 'forbidden' | 'error') => {
      if (!cancelled) setRouteAccess({ key: routeKey, status });
    };
    const verifyUser = async () => {
      if (user.determiningStatus || !storageEngine) return;

      if (requireAccess === 'viewStudy' && studyParam && paramCallback) {
        try {
          if (!await paramCallback(studyParam)) {
            finish('allow');
            return;
          }
        } catch (error) {
          // Not knowing whether the study is shared is not permission to show it.
          console.warn(error);
          finish('error');
          return;
        }
      }

      if (cancelled) return;
      try {
        const authorized = await verifyUserAccess(user);
        if (!authorized) {
          finish(user.role ? 'forbidden' : 'login');
        } else {
          finish(isAllowed(authorized) ? 'allow' : 'forbidden');
        }
      } catch (error) {
        console.warn(error);
        if (cancelled) return;
        logout();
        finish('login');
      }
    };

    verifyUser();
    return () => { cancelled = true; };
  // isAllowed and logout are recreated on every render; their inputs are listed here.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSupabase, paramCallback, requireAccess, resolvedStudyId, routeKey, storageEngine, studyParam, user, verifyUserAccess]);

  if (isSupabase) {
    if (access === 'checking') return <LoadingOverlay visible />;
    if (access === 'error') {
      return <RetryAlert title="Unable to check study access" onRetry={() => setRouteRetry((value) => value + 1)} />;
    }
    // eslint-disable-next-line react/jsx-no-useless-fragment
    if (access === 'public') return <>{children}</>;
    if (supabaseAuthStatus === 'loading' || user.determiningStatus) return <LoadingOverlay visible />;
    if (supabaseAuthStatus === 'error') {
      return <RetryAlert title="Unable to check administrator access" onRetry={triggerAuth} />;
    }
    if (supabaseAuthStatus === 'unconfigured') {
      // eslint-disable-next-line react/jsx-no-useless-fragment
      return allowSupabaseSetup ? <>{children}</> : <Navigate to="/settings" />;
    }
    if (verifiedAccess === 'error') {
      return <RetryAlert title="Unable to verify administrator access" onRetry={triggerAuth} />;
    }
    if (!user.role || verifiedAccess === null) return <Navigate to="/login" />;
    if (verifiedAccess === undefined) return <LoadingOverlay visible />;
    // eslint-disable-next-line react/jsx-no-useless-fragment
    return isAllowed(verifiedAccess) ? <>{children}</> : <UnauthorizedAlert />;
  }

  if (user.determiningStatus || !storageEngine || routeStatus === 'loading') {
    return <LoadingOverlay visible />;
  }

  if (routeStatus === 'error') {
    return <RetryAlert title="Unable to check study access" onRetry={() => setRouteRetry((value) => value + 1)} />;
  }

  if (routeStatus === 'login') {
    return <Navigate to="/login" />;
  }

  if (routeStatus === 'forbidden') {
    return <UnauthorizedAlert />;
  }

  // eslint-disable-next-line react/jsx-no-useless-fragment
  return <>{children}</>;
}
