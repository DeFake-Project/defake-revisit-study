import { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  render, act, cleanup, screen, fireEvent,
} from '@testing-library/react';
import {
  afterEach, beforeEach, describe, expect, test, vi,
} from 'vitest';
import { GlobalSettings } from '../GlobalSettings';

// ── mutable state ─────────────────────────────────────────────────────────────

let mockIsCloud = true;
let mockGetUserManagementData = vi.fn().mockResolvedValue(null);
let mockStorageEngine: Record<string, ReturnType<typeof vi.fn>> | null = null;
let mockSupabaseAuthStatus = 'disabled';
const mockTriggerAuth = vi.fn();

// ── mocks ─────────────────────────────────────────────────────────────────────

vi.mock('../../../store/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { user: { email: 'test@test.com' } },
    triggerAuth: mockTriggerAuth,
    logout: vi.fn(),
    supabaseAuthStatus: mockSupabaseAuthStatus,
  }),
}));

vi.mock('../../../storage/storageEngineHooks', () => ({
  useStorageEngine: () => ({ storageEngine: mockStorageEngine }),
}));

vi.mock('../../../storage/engines/utils/storageEngineHelpers', () => ({
  isCloudStorageEngine: () => mockIsCloud,
}));

vi.mock('../../../Login', () => ({
  signIn: vi.fn(),
}));

vi.mock('../../../storage/engines/SupabaseStorageEngine', () => ({
  SupabaseStorageEngine: class { },
}));

vi.mock('@mantine/form', () => ({
  useForm: () => ({
    values: { email: '' },
    errors: {},
    getInputProps: () => ({}),
    onSubmit: (fn: () => void) => fn,
    reset: vi.fn(),
  }),
  isEmail: () => () => null,
}));

vi.mock('@mantine/core', () => ({
  Alert: ({ children, title }: { children: ReactNode; title: string }) => (
    <div role="alert">
      {title}
      {children}
    </div>
  ),
  ActionIcon: ({ children, onClick, color }: { children: ReactNode; onClick?: () => void; color?: string }) => (
    <button type="button" onClick={onClick} data-color={color}>{children}</button>
  ),
  Box: ({ children, component, onSubmit }: { children: ReactNode; component?: string; onSubmit?: React.FormEventHandler }) => (
    component === 'form' ? <form onSubmit={onSubmit}>{children}</form> : <div>{children}</div>
  ),
  Button: ({
    children, onClick, type,
  }: { children: ReactNode; onClick?: () => void; type?: 'button' | 'submit' | 'reset' }) => (
    <button type={type === 'submit' ? 'submit' : 'button'} onClick={onClick}>{children}</button>
  ),
  Card: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Container: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Flex: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  LoadingOverlay: ({ visible }: { visible: boolean }) => (
    visible ? <div data-testid="loading-overlay" /> : null
  ),
  Modal: ({ opened, children, title }: { opened: boolean; children: ReactNode; title?: ReactNode }) => (
    opened ? (
      <div role="dialog">
        {title}
        {children}
      </div>
    ) : null
  ),
  Text: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  TextInput: ({ label }: { label?: ReactNode }) => <input aria-label={label?.toString() ?? ''} />,
  Title: ({ children }: { children: ReactNode }) => <h3>{children}</h3>,
  Tooltip: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Stack: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Badge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  Select: ({ label, value }: { label?: ReactNode; value?: string }) => (
    <input aria-label={label?.toString() ?? 'Role'} value={value ?? ''} readOnly />
  ),
  MultiSelect: ({ label }: { label?: ReactNode }) => (
    <input aria-label={label?.toString() ?? 'Studies'} readOnly />
  ),
}));

vi.mock('@tabler/icons-react', () => ({
  IconAt: () => null,
  IconPencil: () => <span data-testid="icon-pencil" />,
  IconTrashX: () => <span data-testid="icon-trash" />,
  IconUserPlus: ({ onClick }: { onClick?: () => void }) => <button type="button" data-testid="icon-user-plus" onClick={onClick} />,
}));

// ── tests ─────────────────────────────────────────────────────────────────────

describe('GlobalSettings', () => {
  beforeEach(() => {
    mockIsCloud = true;
    mockSupabaseAuthStatus = 'disabled';
    mockGetUserManagementData = vi.fn().mockResolvedValue(null);
    mockStorageEngine = {
      getUserManagementData: mockGetUserManagementData,
      getAppUsers: vi.fn(async () => {
        const data = await mockGetUserManagementData('adminUsers');
        return data?.adminUsersList ?? [];
      }),
      getEngine: vi.fn().mockReturnValue('supabase'),
    };
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  test('shows "disabled" state initially (no effects in static render)', () => {
    const html = renderToStaticMarkup(<GlobalSettings studyIds={['demo-html']} />);
    expect(html).toContain('Authentication is currently disabled');
    expect(html).toContain('Enable Authentication');
  });

  test('does not show loading overlay initially', () => {
    const html = renderToStaticMarkup(<GlobalSettings studyIds={['demo-html']} />);
    expect(html).not.toContain('data-testid="loading-overlay"');
  });

  test('shows "enabled" state after effect resolves with isEnabled:true', async () => {
    mockGetUserManagementData.mockImplementation(async (key: string) => {
      if (key === 'authentication') return { isEnabled: true };
      if (key === 'adminUsers') return { adminUsersList: [{ email: 'test@test.com', uid: '1' }] };
      return null;
    });

    await act(async () => {
      render(<GlobalSettings studyIds={['demo-html']} />);
    });

    expect(screen.getByText('Authentication is enabled.')).toBeDefined();
    expect(screen.queryByText('Authentication is currently disabled.')).toBeNull();
  });

  test('shows "disabled" state after effect resolves with isEnabled:false', async () => {
    mockGetUserManagementData.mockImplementation(async (key: string) => {
      if (key === 'authentication') return { isEnabled: false };
      return null;
    });

    await act(async () => {
      render(<GlobalSettings studyIds={['demo-html']} />);
    });

    expect(screen.getByText('Authentication is currently disabled.')).toBeDefined();
  });

  test('shows "disabled" state when storageEngine is not a cloud engine', async () => {
    mockIsCloud = false;

    await act(async () => {
      render(<GlobalSettings studyIds={['demo-html']} />);
    });

    expect(screen.getByText('Authentication is currently disabled.')).toBeDefined();
    expect(mockGetUserManagementData).not.toHaveBeenCalled();
  });

  test('explicitly disabled Supabase authentication can be enabled by the verified user', async () => {
    const enableAuthentication = vi.fn().mockResolvedValue({ email: 'test@test.com', uid: '123' });
    mockStorageEngine = {
      getUserManagementData: mockGetUserManagementData,
      getAppUsers: vi.fn(async () => {
        const data = await mockGetUserManagementData('adminUsers');
        return data?.adminUsersList ?? [];
      }),
      getEngine: vi.fn().mockReturnValue('supabase'),
      getVerifiedUser: vi.fn().mockResolvedValue({ email: 'test@test.com', uid: '123' }),
      enableAuthentication,
    };
    mockGetUserManagementData.mockImplementation(async (key: string) => {
      if (key === 'authentication') return { isEnabled: false };
      return null;
    });

    await act(async () => {
      render(<GlobalSettings studyIds={['demo-html']} />);
    });

    await act(async () => {
      fireEvent.click(screen.getByText('Enable Authentication'));
    });

    expect(screen.getByText('Enable Authentication?')).toBeDefined();
    await act(async () => fireEvent.click(screen.getByText("Yes, I'm sure.")));
    expect(enableAuthentication).toHaveBeenCalledWith({ email: 'test@test.com', uid: '123' });
    expect(mockTriggerAuth).toHaveBeenCalled();
  });

  test('unconfigured Supabase lets the signed-in user establish the first administrator', async () => {
    mockSupabaseAuthStatus = 'unconfigured';
    const enableAuthentication = vi.fn().mockResolvedValue({ email: 'test@test.com', uid: '123' });
    mockStorageEngine = {
      getUserManagementData: mockGetUserManagementData,
      getAppUsers: vi.fn().mockResolvedValue([]),
      getEngine: vi.fn().mockReturnValue('supabase'),
      getVerifiedUser: vi.fn().mockResolvedValue({ email: 'test@test.com', uid: '123' }),
      enableAuthentication,
    };
    await act(async () => render(<GlobalSettings studyIds={['demo-html']} />));
    expect(mockGetUserManagementData).not.toHaveBeenCalled();
    expect(screen.getByText('Authentication has not been configured.')).toBeDefined();
    await act(async () => fireEvent.click(screen.getByText('Enable Authentication')));
    await act(async () => fireEvent.click(screen.getByText("Yes, I'm sure.")));
    expect(enableAuthentication).toHaveBeenCalledWith({ email: 'test@test.com', uid: '123' });
    expect(mockTriggerAuth).toHaveBeenCalled();
  });

  test('failed first-administrator setup stays unconfigured and shows an error', async () => {
    mockSupabaseAuthStatus = 'unconfigured';
    const enableAuthentication = vi.fn().mockRejectedValue(new Error('Authentication setup has already started'));
    mockStorageEngine = {
      getUserManagementData: mockGetUserManagementData,
      getAppUsers: vi.fn().mockResolvedValue([]),
      getEngine: vi.fn().mockReturnValue('supabase'),
      getVerifiedUser: vi.fn().mockResolvedValue({ email: 'test@test.com', uid: '123' }),
      enableAuthentication,
    };
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await act(async () => render(<GlobalSettings studyIds={['demo-html']} />));
      await act(async () => fireEvent.click(screen.getByText('Enable Authentication')));
      await act(async () => fireEvent.click(screen.getByText("Yes, I'm sure.")));
      expect(enableAuthentication).toHaveBeenCalledOnce();
      expect(screen.getByText('Authentication has not been configured.')).toBeDefined();
      expect(screen.getByText(/An error has occurred when trying to enable authentication/)).toBeDefined();
      expect(mockTriggerAuth).not.toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });

  test('Firebase settings retry reruns a failed read', async () => {
    mockSupabaseAuthStatus = 'loading';
    mockStorageEngine = {
      getUserManagementData: mockGetUserManagementData,
      getAppUsers: vi.fn(async () => (await mockGetUserManagementData('adminUsers'))?.adminUsersList ?? []),
      getEngine: vi.fn().mockReturnValue('firebase'),
    };
    mockGetUserManagementData.mockRejectedValueOnce(new Error('temporary read failure'))
      .mockImplementation(async (key: string) => (key === 'authentication' ? { isEnabled: true } : { adminUsersList: [] }));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => render(<GlobalSettings studyIds={['demo-html']} />));
    expect(screen.getByRole('alert').textContent).toContain('Unable to load authentication settings');
    expect(screen.queryByTestId('loading-overlay')).toBeNull();
    await act(async () => fireEvent.click(screen.getByText('Retry')));
    expect(screen.getByText('Authentication is enabled.')).toBeDefined();
    expect(mockGetUserManagementData).toHaveBeenCalledTimes(3);
    expect(mockTriggerAuth).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  test('shows trash button and opens remove modal for non-current admin user', async () => {
    mockGetUserManagementData.mockImplementation(async (key: string) => {
      if (key === 'authentication') return { isEnabled: true };
      if (key === 'adminUsers') {
        return {
          adminUsersList: [
            { email: 'test@test.com', uid: '1', role: 'admin' },
            { email: 'other@test.com', uid: '2', role: 'admin' },
          ],
        };
      }
      return null;
    });

    await act(async () => {
      render(<GlobalSettings studyIds={['demo-html']} />);
    });

    expect(screen.getByText('other@test.com')).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByTestId('icon-trash').closest('button') as HTMLButtonElement);
    });

    // Remove modal should be open (has "Are you sure" text)
    const dialogs = screen.queryAllByRole('dialog');
    expect(dialogs.length).toBeGreaterThan(0);
  });

  test('confirmRemoveUser calls removeAppUser and refreshes list', async () => {
    const mockRemoveAppUser = vi.fn().mockResolvedValue(undefined);
    mockStorageEngine = {
      getUserManagementData: mockGetUserManagementData,
      getAppUsers: vi.fn(async () => {
        const data = await mockGetUserManagementData('adminUsers');
        return data?.adminUsersList ?? [];
      }),
      getEngine: vi.fn().mockReturnValue('supabase'),
      removeAppUser: mockRemoveAppUser,
    };
    mockGetUserManagementData.mockImplementation(async (key: string) => {
      if (key === 'authentication') return { isEnabled: true };
      if (key === 'adminUsers') {
        return {
          adminUsersList: [
            { email: 'test@test.com', uid: '1', role: 'admin' },
            { email: 'other@test.com', uid: '2', role: 'admin' },
          ],
        };
      }
      return null;
    });

    await act(async () => {
      render(<GlobalSettings studyIds={['demo-html']} />);
    });

    // Open remove modal
    await act(async () => {
      fireEvent.click(screen.getByTestId('icon-trash').closest('button') as HTMLButtonElement);
    });

    // Click "Yes, I'm sure."
    await act(async () => {
      fireEvent.click(screen.getByText(/yes.*sure/i));
    });

    expect(mockRemoveAppUser).toHaveBeenCalledWith('other@test.com');
  });

  test('failed user removal clears loading and offers a settings retry', async () => {
    mockStorageEngine = {
      getUserManagementData: mockGetUserManagementData,
      getAppUsers: vi.fn().mockResolvedValue([{ email: 'test@test.com', uid: '1' }, { email: 'other@test.com', uid: '2' }]),
      getEngine: vi.fn().mockReturnValue('supabase'),
      removeAppUser: vi.fn().mockRejectedValue(new Error('write failed')),
    };
    mockGetUserManagementData.mockResolvedValue({ isEnabled: true });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await act(async () => render(<GlobalSettings studyIds={[]} />));
      const removeButton = screen.getAllByRole('button').find((button) => button.getAttribute('data-color') === 'red');
      expect(removeButton).toBeDefined();
      fireEvent.click(removeButton!);
      await act(async () => fireEvent.click(screen.getByText(/yes.*sure/i)));
      expect(screen.getByRole('alert').textContent).toContain('Unable to remove user');
      expect(screen.queryByTestId('loading-overlay')).toBeNull();
      await act(async () => fireEvent.click(screen.getByText('Retry')));
      expect(screen.getByText('other@test.com')).toBeDefined();
    } finally {
      consoleSpy.mockRestore();
    }
  });

  test('handleAddUser calls addAppUser and refreshes list', async () => {
    const mockAddAppUser = vi.fn().mockResolvedValue(undefined);
    mockStorageEngine = {
      getUserManagementData: mockGetUserManagementData,
      getAppUsers: vi.fn(async () => {
        const data = await mockGetUserManagementData('adminUsers');
        return data?.adminUsersList ?? [];
      }),
      getEngine: vi.fn().mockReturnValue('supabase'),
      addAppUser: mockAddAppUser,
    };
    mockGetUserManagementData.mockImplementation(async (key: string) => {
      if (key === 'authentication') return { isEnabled: true };
      if (key === 'adminUsers') return { adminUsersList: [{ email: 'test@test.com', uid: '1' }] };
      return null;
    });

    await act(async () => {
      render(<GlobalSettings studyIds={['demo-html']} />);
    });

    // Open the add-user modal
    await act(async () => {
      fireEvent.click(screen.getByTestId('icon-user-plus'));
    });

    // Modal is open — click Save to submit the form
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });

    expect(mockAddAppUser).toHaveBeenCalled();
  });

  test('failed user addition clears loading and offers a settings retry', async () => {
    mockStorageEngine = {
      getUserManagementData: mockGetUserManagementData,
      getAppUsers: vi.fn().mockResolvedValue([]),
      getEngine: vi.fn().mockReturnValue('supabase'),
      addAppUser: vi.fn().mockRejectedValue(new Error('write failed')),
    };
    mockGetUserManagementData.mockImplementation(async (key: string) => (
      key === 'authentication' ? { isEnabled: true } : { adminUsersList: [] }
    ));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await act(async () => render(<GlobalSettings studyIds={['demo-html']} />));
      fireEvent.click(screen.getByTestId('icon-user-plus'));
      await act(async () => fireEvent.click(screen.getByText('Save')));
      expect(screen.getByRole('alert').textContent).toContain('Unable to add user');
      expect(screen.queryByTestId('loading-overlay')).toBeNull();
      await act(async () => fireEvent.click(screen.getByText('Retry')));
      expect(screen.getByText('Authentication is enabled.')).toBeDefined();
    } finally {
      consoleSpy.mockRestore();
    }
  });

  test('Log out button is present when auth is enabled', async () => {
    mockGetUserManagementData.mockImplementation(async (key: string) => {
      if (key === 'authentication') return { isEnabled: true };
      if (key === 'adminUsers') {
        return { adminUsersList: [{ email: 'test@test.com', uid: '1' }] };
      }
      return null;
    });

    await act(async () => {
      render(<GlobalSettings studyIds={['demo-html']} />);
    });

    expect(screen.getByRole('button', { name: 'Log out' })).toBeDefined();
  });
});
