import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../hooks/useAuth';
import { useSecretMode, useSetSecretMode } from '../../hooks/useSettings';
import { useToast } from '../../hooks/useToast';
import { sendTestPush } from '../../utils/push';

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
            {/* role="switch"：読み上げ機能にも「オン・オフの切り替え」だと伝わるように */}
            <button
              type="button"
              role="switch"
              aria-checked={secretMode}
              aria-label="シークレットモード"
              onClick={() => setSecretMode.mutate(!secretMode)}
              className={`relative h-8 w-13 rounded-full transition-colors ${secretMode ? 'bg-brand' : 'bg-stone-300'}`}
            >
              <span
                className={`absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform ${
                  secretMode ? 'translate-x-5' : ''
                }`}
              />
            </button>
          </Row>
        </Section>

        {/* 通知の PoC（#12）。届くと分かったら、本番の形（買い物リストの通知）に作り直す */}
        <Section title="通知（テスト中）">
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
