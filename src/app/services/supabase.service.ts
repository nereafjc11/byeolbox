
import { Injectable } from '@angular/core';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';

@Injectable({
  providedIn: 'root'
})
export class SupabaseService {

  private supabase: SupabaseClient;
  private currentUserPromise: Promise<User | null> | null = null;
  private cachedUser: User | null = null;
  private hasCachedUser = false;

  constructor() {
    this.supabase = createClient(
  'https://faxywaqbojmqojkwxhns.supabase.co',
  'sb_publishable_UWD0iIbdmTbTU4BEqA6fqQ_7G_Iwq9A'
);

    this.supabase.auth.onAuthStateChange((_event, session) => {
      this.cachedUser = session?.user ?? null;
      this.hasCachedUser = true;
      this.currentUserPromise = null;
    });
  }

  get client(): SupabaseClient {
    return this.supabase;
  }

  /** Deduped auth.getUser(): concurrent callers share one in-flight request; result cached until auth state changes. */
  getCurrentUser(): Promise<User | null> {
    if (this.hasCachedUser) {
      return Promise.resolve(this.cachedUser);
    }
    if (this.currentUserPromise) {
      return this.currentUserPromise;
    }
    let promise!: Promise<User | null>;
    promise = (async () => {
      try {
        // Restore the locally persisted session first. getUser() can briefly
        // return no user while Supabase is refreshing a valid stored session.
        const { data, error } = await this.supabase.auth.getSession();
        const user = error ? null : (data.session?.user ?? null);
        // Only cache if this promise is still current (no auth-state
        // invalidation replaced/cleared it while the request was in flight).
        if (!error && this.currentUserPromise === promise) {
          this.cachedUser = user;
          this.hasCachedUser = true;
          return user;
        }
        // Auth state changed while in flight: prefer the latest cached
        // session user over the now-stale fetched one.
        return this.hasCachedUser ? this.cachedUser : user;
      } catch {
        return null;
      } finally {
        if (this.currentUserPromise === promise) {
          this.currentUserPromise = null;
        }
      }
    })();
    this.currentUserPromise = promise;
    return promise;
  }
}
