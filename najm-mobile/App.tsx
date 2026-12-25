import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import * as SplashScreen from 'expo-splash-screen';

// Najm for phones: the full Najm app in a native shell, with push notifications for orders, bookings, reviews,
// agent reports and every other in-app notification. Pages from other sites open in the phone's browser.

const extra = (Constants.expoConfig?.extra || {}) as { appUrl?: string; appHosts?: string[]; eas?: { projectId?: string } };
const APP_URL = (extra.appUrl || 'https://asknajm.com').replace(/\/$/, '');
const HOSTS = new Set(extra.appHosts || ['asknajm.com']);
const START = APP_URL + '/dashboard';

SplashScreen.preventAutoHideAsync().catch(() => {});
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const hostOf = (url: string) => { try { return new URL(url).host; } catch { return ''; } };
const isApp = (url: string) => HOSTS.has(hostOf(url));
/** A notification's link is a path inside Najm (for example /p/<id>?tab=agents). Anything else opens the dashboard. */
const linkToUrl = (link: unknown) => (typeof link === 'string' && link.startsWith('/') && !link.startsWith('//') ? APP_URL + link : START);

async function pushToken(): Promise<string | null> {
  if (!Device.isDevice) return null;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'نجم', importance: Notifications.AndroidImportance.HIGH, lightColor: '#7B3FF2' });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return null;
  const projectId = extra.eas?.projectId || Constants.easConfig?.projectId;
  try { return (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data; } catch { return null; }
}

export default function App() {
  const web = useRef<WebView>(null);
  const [url, setUrl] = useState(START);
  const [back, setBack] = useState(false);
  const [offline, setOffline] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  // A tap on a notification opens its page, also when the tap started the app.
  useEffect(() => {
    Notifications.getLastNotificationResponseAsync().then((r) => { if (r) setUrl(linkToUrl(r.notification.request.content.data?.link)); });
    const sub = Notifications.addNotificationResponseReceivedListener((r) => setUrl(linkToUrl(r.notification.request.content.data?.link) + (/\?/.test(r.notification.request.content.data?.link as string) ? '&' : '?') + 'n=' + Date.now()));
    return () => sub.remove();
  }, []);

  useEffect(() => { pushToken().then(setToken); }, []);

  // Hand the token to the page; the page registers it with the signed-in session (components/NativeBridge.tsx).
  const sendToken = useCallback(() => {
    if (!token) return;
    web.current?.injectJavaScript(`window.najmNativeToken=${JSON.stringify({ token, platform: Platform.OS })};window.dispatchEvent(new Event('najm-native-token'));true;`);
  }, [token]);
  useEffect(() => { sendToken(); }, [sendToken]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (back) { web.current?.goBack(); return true; } return false; });
    return () => sub.remove();
  }, [back]);

  function onMessage(e: WebViewMessageEvent) {
    let m: { type?: string; text?: string; url?: string } = {};
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.type === 'ready') sendToken();
    if (m.type === 'share' && typeof m.url === 'string' && /^https:\/\//.test(m.url)) Share.share({ message: (m.text ? m.text + '\n' : '') + m.url }).catch(() => {});
  }

  // Najm pages stay in the app; other sites (payment pages, a customer's live site, links in content) open in the browser.
  function onRequest(req: { url: string; isTopFrame?: boolean }) {
    if (req.url.startsWith('about:') || req.url.startsWith('data:') || req.url.startsWith('blob:')) return true;
    if (req.isTopFrame === false) return true;
    if (isApp(req.url)) return true;
    if (/^(https?|mailto|tel|whatsapp|sms):/i.test(req.url)) Linking.openURL(req.url).catch(() => {});
    return false;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root} edges={['top', 'bottom']}>
        <StatusBar style="light" backgroundColor="#1A0B3D" />
        {offline ? (
          <View style={s.center}>
            <Text style={s.title}>لا يوجد اتصال بالإنترنت</Text>
            <Text style={s.sub}>تحقق من الاتصال ثم حاول مرة أخرى.</Text>
            <Pressable style={s.btn} onPress={() => { setOffline(false); web.current?.reload(); }}><Text style={s.btnText}>إعادة المحاولة</Text></Pressable>
          </View>
        ) : null}
        <WebView
          ref={web}
          source={{ uri: url }}
          style={[s.web, offline && s.hidden]}
          originWhitelist={['https://*', 'about:*', 'data:*', 'blob:*']}
          onShouldStartLoadWithRequest={onRequest}
          onNavigationStateChange={(n: WebViewNavigation) => setBack(n.canGoBack)}
          onMessage={onMessage}
          onLoadEnd={() => { SplashScreen.hideAsync().catch(() => {}); sendToken(); }}
          onError={() => setOffline(true)}
          startInLoadingState
          renderLoading={() => <View style={s.center}><ActivityIndicator color="#FCBB00" size="large" /></View>}
          pullToRefreshEnabled
          allowsBackForwardNavigationGestures
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          sharedCookiesEnabled
          applicationNameForUserAgent={'NajmApp/' + (Constants.expoConfig?.version || '1')}
          setSupportMultipleWindows={false}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1A0B3D' },
  web: { flex: 1, backgroundColor: '#1A0B3D' },
  hidden: { display: 'none' },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A0B3D', padding: 24, gap: 10 },
  title: { color: '#F3EFFA', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  sub: { color: '#bdb5d6', fontSize: 15, textAlign: 'center' },
  btn: { marginTop: 8, backgroundColor: '#FCBB00', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 22 },
  btnText: { color: '#1A0B3D', fontWeight: '700', fontSize: 16 },
});
