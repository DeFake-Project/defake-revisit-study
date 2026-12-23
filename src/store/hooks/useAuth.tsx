import {
  createContext, useContext, useMemo, ReactNode,
  useEffect, useState,
  useCallback,
} from 'react';
import { LoadingOverlay } from '@mantine/core';
import { useLocation, useMatch } from 'react-router';
import { useStorageEngine } from '../../storage/storageEngineHooks';
import { AuthorizedUserAccess, StoredUser, UserWrapped } from '../../storage/engines/types';
import { isCloudStorageEngine } from '../../storage/engines/utils/storageEngineHelpers';
import { SupabaseStorageEngine } from '../../storage/engines/SupabaseStorageEngine';

function withPermissions(user: Omit<UserWrapped, 'isAdmin' | 'role' | 'studyIds'> & Partial<Pick<UserWrapped, 'isAdmin' | 'role' | 'studyIds'>>): UserWrapped {
  const role = user.role ?? null;
  return {
    user: user.user,
    determiningStatus: user.determiningStatus,
    adminVerification: user.adminVerification,
    role,
    studyIds: user.studyIds ?? [],
    isAdmin: role === 'admin',
  };
}

type SupabaseAuthStatus = 'loading' | 'enabled' | 'disabled' | 'unconfigured' | 'error';

// Defines default AuthContextValue
interface AuthContextValue {
  user: UserWrapped;
  logout: () => Promise<void>;
  triggerAuth: () => void;
  verifyUserAccess: (inputUser: UserWrapped) => Promise<AuthorizedUserAccess | null>;
  supabaseAuthStatus: SupabaseAuthStatus;
  }

// Initializes AuthContext
const AuthContext = createContext<AuthContextValue>({
  user: withPermissions({
    user: null,
    determiningStatus: false,
    adminVerification: false,
  }),
  logout: async () => {},
  triggerAuth: () => {},
  verifyUserAccess: () => Promise.resolve(null),
  supabaseAuthStatus: 'loading',
});

// Firebase auth context
export const useAuth = () => useContext(AuthContext);

// Defines the functions that are exposed in this hook.
export function AuthProvider({ children } : { children: ReactNode }) {
  // Default non-user when loading
  const loadingNullUser : UserWrapped = withPermissions({
    user: null,
    determiningStatus: true,
    adminVerification: false,
  });

  // Default non-user when not loading
  const nonLoadingNullUser : UserWrapped = withPermissions({
    user: null,
    determiningStatus: false,
    adminVerification: false,
  });

  // Non-auth User
  const nonAuthUser : UserWrapped = withPermissions({
    user: {
      email: 'fakeEmail@fake.com',
      uid: 'fakeUid',
      role: 'admin',
    },
    determiningStatus: false,
    adminVerification: true,
    role: 'admin',
  });

  const [user, setUser] = useState(loadingNullUser);
  const [enableAuthTrigger, setEnableAuthTrigger] = useState(0);
  const [supabaseAuthStatus, setSupabaseAuthStatus] = useState<SupabaseAuthStatus>('loading');
  const { storageEngine, configuredStorageEngine } = useStorageEngine();
  const authEngine = configuredStorageEngine ?? storageEngine;
  const location = useLocation();
  const studyRouteMatch = useMatch('/:studyId/*');

  // Logs the user out by removing the user and navigating to '/login'
  const logout = async () => {
    if (authEngine && isCloudStorageEngine(authEngine)) {
      try {
        await authEngine.logout();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } catch (error: any) {
        console.error(`There was an issue signing-out the user: ${error.message}`);
      } finally {
        setUser(nonLoadingNullUser);
      }
    }
  };

  const triggerAuth = useCallback(() => {
    setEnableAuthTrigger((value) => value + 1);
  }, []);

  // This useEffect checks for an existing Supabase session on mount since it requires a redirect to login
  useEffect(() => {
    const checkSession = async () => {
      if (authEngine?.getEngine() === 'supabase') {
        try {
          await (authEngine as SupabaseStorageEngine).getSession();
        } catch (err) {
          // optional: log or handle errors
          console.error('Supabase session check failed', err);
        }
      }
    };
    checkSession();
  }, [authEngine, triggerAuth]);

  const verifyUserAccess = useCallback(async (inputUser: UserWrapped): Promise<AuthorizedUserAccess | null> => {
    if (authEngine && isCloudStorageEngine(authEngine)) {
      return authEngine.validateUser(inputUser, true);
    }
    if (inputUser.role) {
      return { role: inputUser.role, studyIds: inputUser.studyIds };
    }
    return null;
  }, [authEngine]);

  useEffect(() => {
    // Set initialUser
    setUser(loadingNullUser);
    setSupabaseAuthStatus('loading');
    let cancelled = false;
    let authEvent = 0;
    let unsubscribe: (() => void) | undefined;

    // Handle auth state changes for Firebase
    const handleAuthStateChanged = async (cloudUser: StoredUser | null) => {
      if (cancelled) return;
      authEvent += 1;
      const currentEvent = authEvent;
      // Application users are matched by email, so a user without one (an
      // anonymous participant) cannot have a role. Skip the check: it reads the
      // whole user-management collection, and Firestore holds back the
      // participant's startup reads on the same connection until it returns.
      const mayHaveRole = !!cloudUser?.email;
      // Reset the user. This also gets called on signOut
      setUser(withPermissions({
        user: cloudUser,
        determiningStatus: mayHaveRole,
        adminVerification: false,
      }));
      if (cloudUser && mayHaveRole) {
        // Reach out to firebase to validate user
        const currUser = {
          user: cloudUser,
          determiningStatus: false,
          adminVerification: true,
        };
        try {
          const access = await verifyUserAccess(withPermissions(currUser));
          if (!cancelled && currentEvent === authEvent) {
            setUser(withPermissions(access
              ? { ...currUser, ...access, user: { ...cloudUser, ...access } }
              : currUser));
          }
        } catch {
          // Fail closed: a role that could not be read is not a role.
          if (!cancelled && currentEvent === authEvent) {
            setUser(nonLoadingNullUser);
            setSupabaseAuthStatus('error');
          }
        }
      } else if (!cancelled && currentEvent === authEvent && !cloudUser) {
        // A null auth user happens while switching from anonymous auth to Google.
        // Calling signOut() here cancels an in-progress Google popup.
        setUser(nonLoadingNullUser);
      }
    };

    // Keep authentication on the configured cloud engine while study data uses local storage.
    const determineAuthentication = async () => {
      try {
        if (authEngine && isCloudStorageEngine(authEngine)) {
          const authInfo = await authEngine.getUserManagementData('authentication');
          if (cancelled) return;
          if (authInfo?.isEnabled === true) {
            if (authEngine.getEngine() === 'supabase') setSupabaseAuthStatus('enabled');
            unsubscribe = authEngine.unsubscribe(handleAuthStateChanged);
          } else if (authEngine.getEngine() === 'supabase' && authInfo?.isEnabled !== false) {
            setSupabaseAuthStatus('unconfigured');
            setUser(nonLoadingNullUser);
          } else {
            if (authEngine.getEngine() === 'supabase') setSupabaseAuthStatus('disabled');
            setUser(nonAuthUser);
          }
        } else if (authEngine) {
          setUser(nonAuthUser);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to determine authentication status:', error);
          setSupabaseAuthStatus('error');
          setUser(nonLoadingNullUser);
        }
      }
    };

    determineAuthentication();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authEngine, enableAuthTrigger]);

  const value = useMemo(() => ({
    user,
    triggerAuth,
    logout,
    verifyUserAccess,
    supabaseAuthStatus,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [user, supabaseAuthStatus, verifyUserAccess]);

  const allowChildrenWhileDeterminingStatus = authEngine?.getEngine() === 'supabase'
    || (Boolean(studyRouteMatch) && !location.pathname.startsWith('/analysis'));

  return (
    <AuthContext.Provider value={value}>
      {user.determiningStatus && !allowChildrenWhileDeterminingStatus ? <LoadingOverlay visible /> : children }
    </AuthContext.Provider>
  );
}
