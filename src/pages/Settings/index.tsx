import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../hooks/useAuth';
import { disableThisDevice, usePushEnabled, useSetPushEnabled } from '../../hooks/usePush';
import { useSecretMode, useSetSecretMode } from '../../hooks/useSettings';
import { useToast } from '../../hooks/useToast';
import { isPushSupported, sendTestPush } from '../../utils/push';

/* ---- 設定のまとまり（白いカード + 見出し） ---- */
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mb-5">
    <h2 className="mb-2 px-1 text-sm font-bold text-stone-500">{title}</h2>
    <div className="divide-y divide-stone-100 rounded-2xl bg-white shadow-sm shadow-stone-900/5">{children}</div>
  </section>
);

/* ---- 1行分（左にラベル、右に値や操作） ---- */
const Row = ({ label, children, note }: { label: string; children?: ReactNode; note?: string }) => (
  <div className="flex min-h-13 items-center justify-between gap-3 px-4 py-2">
    <div className="min-w-0">
      <p>{label}</p>
      {note && <p className="text-xs text-stone-400">{note}</p>}
    </div>
    <div className="shrink-0 text-sm text-stone-500">{children}</div>
  </div>
);

/* ---- オン・オフのスイッチ ---- */
// role="switch"：読み上げ機能にも「オン・オフの切り替え」だと伝わるように
const Switch = ({ checked, label, onChange, disabled = false }: {
  checked  : boolean;
  label    : string;
  onChange : (next: boolean) => void;
  disabled?: boolean;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    disabled={disabled}
    className={`relative h-8 w-13 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-brand' : 'bg-stone-300'}`}
  >
    <span
      className={`absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-5' : ''
      }`}
    />
  </button>
);

// 画面に出すバージョン。package.json は「1.0.0」の3つの数字なので、最初の2つだけ出す（1.0）
const APP_VERSION = __APP_VERSION__.split('.').slice(0, 2).join('.');

/** 設定画面 */
const SettingsPage = () => {
  const navigate = useNavigate();
  const { session, signOut } = useAuth();
  const secretMode    = useSecretMode();
  const setSecretMode = useSetSecretMode();
  const [signingOut, setSigningOut] = useState(false);
  const toast = useToast();
  const [pushSending, setPushSending] = useState(false);
  const pushEnabled    = usePushEnabled();
  const setPushEnabled = useSetPushEnabled();

  // 通知のテスト（#12 の PoC）：自分宛てに1件送ってもらう
  const handleTestPush = async () => {
    setPushSending(true);
    const message = await sendTestPush();
    setPushSending(false);
    if (message) toast.error(message);
    else toast.success('送りました。数秒で届きます');
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    // この端末に通知が届かないようにする。ログイン中でないと DB の宛先を消せないので、ログアウトの前に
    // 失敗してもログアウトは止めない（DB に残った宛先は、送ったときに無効なら消える）
    await disableThisDevice().catch(error => console.error('[push]', error));
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <>
      <h1 className="mb-5 text-3xl font-extrabold tracking-tight">設定</h1>

      <div className="md:max-w-xl">
        <Section title="アカウント">
          <Row label="ログイン中">
            {/* session?.user.email：ログイン中ならメールアドレス、そうでなければ undefined */}
            <span className="block max-w-52 truncate">{session?.user.email}</span>
          </Row>
        </Section>

        <Section title="表示">
          <Row label="シークレットモード" note="オンにすると「リクエスト」が表示されません。">
            <Switch checked={secretMode} label="シークレットモード" onChange={on => setSecretMode.mutate(on)} />
          </Row>
        </Section>

        <Section title="通知">
          <Row
            label="この端末に通知する"
            note={isPushSupported()
              ? '相手が買い物リストに足したり、買ったりしたときに知らせます。'
              : 'iPhone は、ホーム画面に追加したアプリで使えます。'}
          >
            <Switch
              checked={pushEnabled.data ?? false}
              label="この端末に通知する"
              onChange={on => setPushEnabled.mutate(on)}
              disabled={!isPushSupported() || pushEnabled.isPending || setPushEnabled.isPending}
            />
          </Row>
          {/* 通知のテスト（#12 の PoC）。本番の形ができたら消す */}
          <Row label="通知のテスト" note="この端末に、テストの通知を1件送ります。">
            <button
              type="button"
              onClick={handleTestPush}
              disabled={pushSending}
              className="min-h-9 rounded-full bg-brand px-4 text-sm font-bold text-white disabled:opacity-50"
            >
              {pushSending ? '送信中…' : '送る'}
            </button>
          </Row>
        </Section>

        <Section title="このアプリについて">
          <Row label="アプリ名">なに食べたい？</Row>
          <Row label="バージョン">{APP_VERSION}</Row>
        </Section>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="mt-2 min-h-12 w-full rounded-2xl bg-white font-bold text-red-500 shadow-sm shadow-stone-900/5 disabled:opacity-60"
        >
          {signingOut ? 'ログアウト中…' : 'ログアウト'}
        </button>
      </div>
    </>
  );
};

export default SettingsPage;
