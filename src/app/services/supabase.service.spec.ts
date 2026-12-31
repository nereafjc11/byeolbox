import { Session, User } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';

describe('SupabaseService', () => {
  it('reutiliza una sesión restaurada y devuelve el usuario autenticado', async () => {
    const service = new SupabaseService();
    const user = { id: 'real-session-user' } as User;
    const session = { user } as Session;
    const getSession = vi.spyOn(service.client.auth, 'getSession').mockResolvedValue({
      data: { session },
      error: null,
    });

    await expect(service.getCurrentUser()).resolves.toBe(user);
    await expect(service.getCurrentUser()).resolves.toBe(user);
    expect(getSession).toHaveBeenCalledTimes(1);
  });

  it('distingue una sesión vacía de un error al restaurarla', async () => {
    const signedOutService = new SupabaseService();
    vi.spyOn(signedOutService.client.auth, 'getSession').mockResolvedValue({
      data: { session: null },
      error: null,
    });
    await expect(signedOutService.getCurrentUser()).resolves.toBeNull();

    const failedService = new SupabaseService();
    vi.spyOn(failedService.client.auth, 'getSession').mockResolvedValue({
      data: { session: null },
      error: Object.assign(new Error('offline'), { status: 500 }) as never,
    });
    await expect(failedService.getCurrentUser()).rejects.toThrow('offline');
  });
});
