import { E as getDesktopBridge, jh as getDesktopAuthUserId } from "./index-B3mT3MQl.js";
import { j as projectChatsQuery, k as chatHistoryQuery, l as projectChatTargetQuery, o as hasVisibleChatHistory } from "./use-project-chats-j_i90bnG.js";
import { lF as InfiniteQueryObserver } from "./app-layout-DcAoVnas.js";
import "./agent-onboarding-state-D13nu59t.js";
import "./payment-api-C__9OIQe.js";
import "./scheduled-tasks-page-B_ZEp2Xx.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
let endHandoff = () => {
};
async function prepareProjectChat(queryClient, projectId) {
  const userId = getDesktopAuthUserId();
  if (!userId) return;
  const chats = await queryClient.fetchQuery(projectChatsQuery(projectId, userId)).catch(() => null);
  if (!chats) return;
  const chatId = chats.activeChatId;
  const history = chatHistoryQuery(projectId, userId, chatId);
  const markStale = () => queryClient.invalidateQueries({
    queryKey: history.queryKey,
    refetchType: "none"
  });
  endHandoff();
  const handoff = {
    updated: false
  };
  const stop = getDesktopBridge().agent.onChatHistoryUpdated((payload) => {
    if (payload.chatListOnly) return;
    if (payload.projectId && payload.projectId !== projectId) return;
    if (payload.chatId && payload.chatId !== chatId) return;
    const page = queryClient.getQueryCache().find({
      queryKey: history.queryKey
    });
    if (page?.isActive()) {
      stop();
      return;
    }
    handoff.updated = true;
    void markStale();
  });
  endHandoff = stop;
  await Promise.allSettled([readVisibleHistory(queryClient, history), queryClient.fetchQuery(projectChatTargetQuery(userId, projectId, chatId))]);
  if (handoff.updated) await markStale();
}
async function readVisibleHistory(queryClient, history) {
  await queryClient.fetchInfiniteQuery(history);
  const pages = new InfiniteQueryObserver(queryClient, history);
  let result = pages.getCurrentResult();
  while (!hasVisibleChatHistory(result.data) && result.hasNextPage && !result.isError) {
    result = await pages.fetchNextPage();
  }
}
export {
  prepareProjectChat
};
