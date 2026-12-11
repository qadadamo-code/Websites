'use client';
import { useEffect } from 'react';
import { sb } from '@/lib/supabase/client';

type RNWindow = Window & { ReactNativeWebView?: { postMessage: (m: string) => void }; najmNativeToken?: { token: string; platform: string } };

/**
 * Inside the Najm phone app (najm-mobile/) the page runs in a WebView. The app hands over its push token; once the
 * user is signed in, the page registers it with their session so their notifications also reach the phone.
 * In a normal browser nothing here runs.
 */
export function NativeBridge() {
  useEffect(() => {
    const w = window as RNWindow;
    if (!w.ReactNativeWebView) return;
    const s = sb();
    let done = '';
    async function register() {
      const tk = w.najmNativeToken;
      if (!tk || done === tk.token) return;
      const { data } = await s.auth.getUser();
      if (!data.user) return;
      const { error } = await s.rpc('najm_push_register', { p_token: tk.token, p_platform: tk.platform });
      if (!error) { done = tk.token; w.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'push-registered' })); }
    }
    const onToken = () => { register(); };
    window.addEventListener('najm-native-token', onToken);
    const { data: sub } = s.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') register(); if (ev === 'SIGNED_OUT') done = ''; }); // the next account that signs in on this phone takes the token over
    w.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));
    register();
    return () => { window.removeEventListener('najm-native-token', onToken); sub.subscription.unsubscribe(); };
  }, []);
  return null;
}
