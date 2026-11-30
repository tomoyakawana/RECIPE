import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deletePushSubscription, fetchIsSubscribed, notifyPartner, savePushSubscription, type NotifyInput } from '../api/push';
import { dbErrorMessage } from '../utils/dbError';
import { getThisDeviceEndpoint, PushSetupError, subscribeThisDevice, unsubscribeThisDevice } from '../utils/push';
import { useToast } from './useToast';

export const pushKeys = {
  thisDevice: ['push', 'thisDevice'] as const,
};

/**
 * 相手に通知する（#12・#82）。待たずに投げて、失敗してもログに出すだけ
 * 通知はおまけなので、送れなくても元の操作（買い物リスト・リクエスト）は成功のまま（docs/decisions/notifications.md）
 */
export const notifyInBackground = (input: NotifyInput) => {
  notifyPartner(input).catch(error => console.error('[push]', error));
};

/**
 * この端末の通知をやめる（DB の宛先を消して、ブラウザの宛先も解除する）
 * オフにしたとき・ログアウトするときに使う。この端末に宛先がなければ何もしない
 * DB を先に消す：ブラウザの解除だけ失敗しても、DB になければ通知は届かないので困らない
 */
export const disableThisDevice = async (): Promise<void> => {
  const endpoint = await getThisDeviceEndpoint();
  if (!endpoint) return;
  await deletePushSubscription(endpoint);
  await unsubscribeThisDevice();
};

/**
 * この端末の通知がオンか
 * ブラウザに宛先があり、それが DB にも保存されていればオン（サーバーを正とする。ブラウザにだけ残っていても届かないのでオフ）
 */
export const usePushEnabled = () => useQuery({
  queryKey: pushKeys.thisDevice,
  queryFn : async () => {
    const endpoint = await getThisDeviceEndpoint();
    return endpoint ? fetchIsSubscribed(endpoint) : false;
  },
});

/**
 * 通知のオン・オフ
 * シークレットモードと違い、タップした瞬間にはスイッチを変えない（許可のダイアログで断られることがあるため）。終わってから読み直す
 */
export const useSetPushEnabled = () => {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (on: boolean) => {
      if (on) await savePushSubscription(await subscribeThisDevice());
      else await disableThisDevice();
    },
    // 自分で用意したエラー（PushSetupError）なら、その文言をそのまま出す。DB の失敗などは決まった文言にする
    onError  : error => toast.error(error instanceof PushSetupError ? error.message : dbErrorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: pushKeys.thisDevice }),
  });
};
