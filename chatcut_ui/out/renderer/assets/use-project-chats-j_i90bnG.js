import { e as useLingui, hg as useQueryClient, r as reactExports, E as getDesktopBridge, i as i18n, t0 as parseWritingDocumentContextReceipt, e1 as useQuery, pM as getDefaultStore, c as agentExecutionTargetAtom, em as toast, jh as getDesktopAuthUserId, t1 as clearPersistedAcpInferencePreferences, n1 as chatAcpPreferenceStorage } from "./index-B3mT3MQl.js";
import { k4 as useInfiniteQuery, lG as connectorAccountSelectionSchema, lH as connectorProviderIntentSchema, hf as sanitizeChatReferencesForStorage, lI as isSkillAttachment, eq as localizePersistedErrorText, lJ as queryOptions } from "./app-layout-DcAoVnas.js";
import { u as useUser } from "./agent-onboarding-state-D13nu59t.js";
function infiniteQueryOptions(options) {
  return options;
}
function readOwnDataValue(value, key) {
  if (typeof value !== "object" || value === null) return void 0;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && !descriptor.get && !descriptor.set ? descriptor.value : void 0;
  } catch {
    return void 0;
  }
}
const MAX_DESKTOP_AGENT_DEBUG_TURNS = 200;
function reduceDesktopAgentDebugTurns(previous, message) {
  const requestId = message.requestId;
  if (!requestId) return previous;
  if (message.type === "debug_context") {
    const kind = readOwnDataValue(message.content, "kind");
    if (kind === "runtime_info") {
      const info = readDesktopAgentRuntimeInfo(message.content);
      if (!info) return previous;
      return updateTurn(previous, requestId, (turn) => ({
        ...turn,
        runtimeInfo: {
          ...turn.runtimeInfo?.runtime === info.runtime ? turn.runtimeInfo : {},
          ...info
        }
      }));
    }
    if (kind === "enriched_prompt") {
      const prompt = readOwnDataValue(message.content, "prompt");
      if (typeof prompt !== "string") {
        return previous;
      }
      return updateTurn(previous, requestId, (turn) => ({
        ...turn,
        enrichedPrompt: prompt
      }));
    }
    if (kind === "token_usage") {
      return updateTurn(previous, requestId, (turn) => ({
        ...turn,
        tokenUsage: compactTokenUsage(message.content)
      }));
    }
    return previous;
  }
  if (message.type === "tool_use") {
    const toolUseId = readOwnDataValue(message.content, "id");
    const name = readOwnDataValue(message.content, "name");
    if (typeof toolUseId !== "string") {
      return previous;
    }
    const args = readOwnDataValue(message.content, "input");
    return updateTurn(previous, requestId, (turn) => {
      const toolCalls = [...turn.toolCalls];
      const index = toolCalls.findIndex((toolCall) => toolCall.toolUseId === toolUseId);
      const current = index >= 0 ? toolCalls[index] : void 0;
      const next = {
        ...current ?? {},
        ...args === void 0 ? {} : {
          args
        },
        name: typeof name === "string" ? name : current?.name ?? "unknown",
        toolUseId
      };
      if (index >= 0) toolCalls[index] = next;
      else toolCalls.push(next);
      return {
        ...turn,
        toolCalls
      };
    });
  }
  if (message.type === "tool_result") {
    const toolUseId = readOwnDataValue(message.content, "tool_use_id");
    if (typeof toolUseId !== "string" || !toolUseId) {
      return previous;
    }
    const forwardedArgs = readOwnDataValue(message.content, "input");
    return updateTurn(previous, requestId, (turn) => {
      const toolCalls = [...turn.toolCalls];
      const index = toolCalls.findIndex((toolCall) => toolCall.toolUseId === toolUseId);
      const current = index >= 0 ? toolCalls[index] : void 0;
      const next = {
        ...current ?? {},
        ...forwardedArgs === void 0 ? {} : {
          args: forwardedArgs
        },
        name: current?.name ?? message.metadata?.toolName ?? "unknown",
        result: message.content,
        toolUseId
      };
      if (index >= 0) toolCalls[index] = next;
      else toolCalls.push(next);
      return {
        ...turn,
        toolCalls
      };
    });
  }
  return previous;
}
function mergeDesktopAgentDebugTurns(persisted, live) {
  if (persisted.size === 0) return live;
  if (live.size === 0) return persisted;
  const merged = new Map(persisted);
  for (const [requestId, liveTurn] of live) {
    const persistedTurn = merged.get(requestId);
    if (!persistedTurn) {
      merged.set(requestId, liveTurn);
      continue;
    }
    const toolCalls = [...persistedTurn.toolCalls];
    for (const liveToolCall of liveTurn.toolCalls) {
      const index = toolCalls.findIndex((toolCall) => toolCall.toolUseId === liveToolCall.toolUseId);
      if (index < 0) {
        toolCalls.push(liveToolCall);
        continue;
      }
      const persistedToolCall = toolCalls[index];
      toolCalls[index] = {
        ...persistedToolCall,
        ...liveToolCall,
        ...liveToolCall.args === void 0 && persistedToolCall?.args !== void 0 ? {
          args: persistedToolCall.args
        } : {},
        ...liveToolCall.result === void 0 && persistedToolCall?.result !== void 0 ? {
          result: persistedToolCall.result
        } : {}
      };
    }
    merged.set(requestId, {
      ...persistedTurn,
      ...liveTurn,
      ...liveTurn.enrichedPrompt === void 0 && persistedTurn.enrichedPrompt !== void 0 ? {
        enrichedPrompt: persistedTurn.enrichedPrompt
      } : {},
      ...liveTurn.tokenUsage === void 0 && persistedTurn.tokenUsage !== void 0 ? {
        tokenUsage: persistedTurn.tokenUsage
      } : {},
      ...liveTurn.runtimeInfo === void 0 && persistedTurn.runtimeInfo !== void 0 ? {
        runtimeInfo: persistedTurn.runtimeInfo
      } : {},
      toolCalls
    });
  }
  return merged;
}
function readDesktopAgentRuntimeInfo(value) {
  const text = (key) => {
    const raw = readOwnDataValue(value, key);
    return typeof raw === "string" && raw.trim().length > 0 && raw.length <= 256 && !/[\u0000-\u001f\u007f]/.test(raw) ? raw : void 0;
  };
  const runtime = text("runtime");
  if (!runtime) return void 0;
  const model = text("model");
  const agentName = text("agentName");
  const source = readOwnDataValue(value, "modelSource");
  return {
    runtime,
    ...model ? {
      model
    } : {},
    ...model && (source === "configured" || source === "reported") ? {
      modelSource: source
    } : {},
    ...agentName ? {
      agentName
    } : {}
  };
}
function compactTokenUsage(content) {
  const cost = readOwnDataValue(content, "cost");
  const durationMs = readOwnDataValue(content, "durationMs");
  const inputTokens = readOwnDataValue(content, "inputTokens");
  const model = readOwnDataValue(content, "model");
  const outputTokens = readOwnDataValue(content, "outputTokens");
  return {
    ...typeof cost === "number" ? {
      cost
    } : {},
    ...typeof durationMs === "number" ? {
      durationMs
    } : {},
    ...typeof inputTokens === "number" ? {
      inputTokens
    } : {},
    ...typeof model === "string" ? {
      model
    } : {},
    ...typeof outputTokens === "number" ? {
      outputTokens
    } : {}
  };
}
function updateTurn(previous, requestId, update) {
  const next = new Map(previous);
  const current = next.get(requestId) ?? {
    toolCalls: []
  };
  next.set(requestId, update(current));
  while (next.size > MAX_DESKTOP_AGENT_DEBUG_TURNS) {
    const oldest = next.keys().next().value;
    if (oldest === void 0) break;
    next.delete(oldest);
  }
  return next;
}
const RASTER_MIME_TYPES = /* @__PURE__ */ new Set(["image/gif", "image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_LENGTH = 4 * 1024 * 1024;
const MAX_TOOL_RESULT_IMAGE_TOTAL_LENGTH = 8 * 1024 * 1024;
const MAX_TOTAL_LENGTH = MAX_TOOL_RESULT_IMAGE_TOTAL_LENGTH;
const MAX_IMAGES = 20;
function getToolResultImageInspection(result) {
  const images = [];
  const seen = /* @__PURE__ */ new Set();
  let omittedCount = 0;
  let totalLength = 0;
  let visited = 0;
  const visit = (value, depth) => {
    if (depth > 8 || visited >= 1024) return;
    visited++;
    if (typeof value !== "object" || value === null || seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (visited >= 1024) break;
        visit(entry, depth + 1);
      }
      return;
    }
    const block = value;
    if (block.is_error === true || block.isError === true) return;
    if (block.type === "image") {
      const source = block.source;
      const image = typeof source === "object" && source !== null ? source : block;
      if (image !== block && image.type !== "base64") return;
      const mimeType = image === block ? image.mimeType : image.media_type;
      const data = image.data;
      if (typeof mimeType !== "string" || !RASTER_MIME_TYPES.has(mimeType) || typeof data !== "string" || data.length === 0) {
        return;
      }
      if (data.length > MAX_IMAGE_LENGTH || totalLength + data.length > MAX_TOTAL_LENGTH || images.length >= MAX_IMAGES) {
        omittedCount++;
        return;
      }
      if (data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
        omittedCount++;
        return;
      }
      images.push({
        data,
        mimeType
      });
      totalLength += data.length;
      return;
    }
    visit(block.content, depth + 1);
    visit(block.result, depth + 1);
  };
  try {
    if (typeof result === "object" && result !== null && ("is_error" in result && result.is_error === true || "isError" in result && result.isError === true || "filtered" in result && result.filtered === true)) return {
      images: [],
      omittedCount: 0
    };
    if (typeof result === "object" && result !== null && "inspectedImages" in result) {
      return readToolResultImageInspection(result.inspectedImages);
    }
    visit(result, 0);
  } catch {
    return {
      images: [],
      omittedCount: 0
    };
  }
  return {
    images,
    omittedCount
  };
}
function readToolResultImageInspection(value) {
  if (typeof value !== "object" || value === null) {
    return {
      images: [],
      omittedCount: 0
    };
  }
  const projection = value;
  const images = Array.isArray(projection.images) ? projection.images.slice(0, 1024).map((image) => ({
    ...typeof image === "object" && image !== null ? image : {},
    type: "image"
  })) : [];
  const inspection = getToolResultImageInspection(images);
  if (typeof projection.omittedCount === "number" && Number.isSafeInteger(projection.omittedCount) && projection.omittedCount > 0) {
    inspection.omittedCount += projection.omittedCount;
  }
  return inspection;
}
function toolResultImagesToSources(images) {
  return images.map(({
    data,
    mimeType
  }) => ({
    mimeType,
    src: `data:${mimeType};base64,${data}`
  }));
}
const CHAT_HISTORY_READ_ERROR = "chat_history_read";
function readChatCreatedAt(value) {
  return typeof value === "number" && Number.isFinite(new Date(value).getTime()) ? value : void 0;
}
const THINKING_OPEN_TAG = "<thinking>";
const THINKING_CLOSE_TAG = "</thinking>";
const ORPHAN_THINKING_CLOSE_TAG_RE = /<\/thinking>/g;
function getLastBlock(blocks) {
  return blocks[blocks.length - 1];
}
function isOpenThinkingBlock(block) {
  return block?.type === "thinking" && !block.isComplete;
}
function uniqueBlockId(blocks, fallbackId) {
  if (fallbackId === void 0) return nextBlockId();
  if (!blocks.some((b) => b.id === fallbackId)) return fallbackId;
  let i = 2;
  while (blocks.some((b) => b.id === `${fallbackId}#${i}`)) i++;
  return `${fallbackId}#${i}`;
}
function matchesFallbackId(id, fallbackId) {
  if (fallbackId === void 0) return true;
  return id === fallbackId || id.startsWith(`${fallbackId}#`);
}
function stripOrphanThinkingCloseTags(text) {
  const openIdx = text.indexOf(THINKING_OPEN_TAG);
  if (openIdx === -1) return text.replace(ORPHAN_THINKING_CLOSE_TAG_RE, "");
  return text.slice(0, openIdx).replace(ORPHAN_THINKING_CLOSE_TAG_RE, "") + text.slice(openIdx);
}
function appendTextBlock(blocks, text, fallbackId, skipWhitespaceOnly = false) {
  if (text.length === 0) return;
  if (skipWhitespaceOnly && !text.trim()) return;
  const last = getLastBlock(blocks);
  if (last?.type === "text" && matchesFallbackId(last.id, fallbackId)) {
    blocks[blocks.length - 1] = {
      ...last,
      text: last.text + text
    };
    return;
  }
  blocks.push({
    id: uniqueBlockId(blocks, fallbackId),
    text,
    type: "text"
  });
}
function appendThinkingContent(blocks, text, fallbackId) {
  if (text.length === 0) return;
  const last = getLastBlock(blocks);
  if (isOpenThinkingBlock(last) && matchesFallbackId(last.id, fallbackId)) {
    blocks[blocks.length - 1] = {
      ...last,
      text: last.text + text
    };
    return;
  }
  blocks.push({
    id: uniqueBlockId(blocks, fallbackId),
    isComplete: false,
    text,
    type: "thinking"
  });
}
function startThinkingBlock(blocks, fallbackId) {
  if (isOpenThinkingBlock(getLastBlock(blocks))) return;
  blocks.push({
    id: uniqueBlockId(blocks, fallbackId),
    isComplete: false,
    text: "",
    type: "thinking"
  });
}
function isActivityBlock(block) {
  return block.type === "tool_call" || block.type === "thinking";
}
function flushActivityRun(result, run2, keepLoneTool = false) {
  const tools = run2.filter((block) => block.type === "tool_call");
  if (tools.length >= 2 || tools.length === 1 && run2.length > 1 || keepLoneTool && tools.length === 1) {
    result.push({
      id: `group-${run2[0].id}`,
      items: run2,
      tools: tools.map((block) => block.tool),
      type: "tool_group"
    });
    return [];
  }
  result.push(...run2);
  return [];
}
function groupConsecutiveTools(blocks, options) {
  const result = [];
  let run2 = [];
  for (const block of blocks) {
    if (isActivityBlock(block)) {
      run2.push(block);
      continue;
    }
    run2 = flushActivityRun(result, run2, options?.groupLoneTools === true);
    result.push(block);
  }
  flushActivityRun(result, run2, options?.groupLoneTools === true || options?.groupTrailingLoneTool === true);
  return result;
}
function prepareHermesPhaseBlocks(blocks) {
  const result = [];
  for (let index = 0; index < blocks.length; ) {
    if (blocks[index]?.type !== "thinking") {
      result.push(blocks[index]);
      index += 1;
      continue;
    }
    const thoughts = [];
    while (blocks[index]?.type === "thinking") {
      thoughts.push(blocks[index]);
      index += 1;
    }
    const text = blocks[index];
    const following = blocks[index + 1];
    if (text?.type === "text" && following?.type === "tool_call") {
      result.push(text, ...thoughts);
      index += 1;
      continue;
    }
    result.push(...thoughts);
  }
  return result;
}
function appendText(blocks, text, fallbackId) {
  const normalizedText = isOpenThinkingBlock(getLastBlock(blocks)) ? text : stripOrphanThinkingCloseTags(text);
  if (!isOpenThinkingBlock(getLastBlock(blocks)) && !normalizedText.includes(THINKING_OPEN_TAG)) {
    appendTextBlock(blocks, normalizedText, fallbackId);
    return;
  }
  let remaining = normalizedText;
  while (remaining.length > 0) {
    if (isOpenThinkingBlock(getLastBlock(blocks))) {
      const closeIdx = remaining.indexOf(THINKING_CLOSE_TAG);
      if (closeIdx === -1) {
        appendThinkingContent(blocks, remaining, fallbackId);
        return;
      }
      appendThinkingContent(blocks, remaining.slice(0, closeIdx), fallbackId);
      completeThinking(blocks);
      remaining = remaining.slice(closeIdx + THINKING_CLOSE_TAG.length);
      continue;
    }
    const openIdx = remaining.indexOf(THINKING_OPEN_TAG);
    if (openIdx === -1) {
      appendTextBlock(blocks, remaining.replace(ORPHAN_THINKING_CLOSE_TAG_RE, ""), fallbackId, true);
      return;
    }
    appendTextBlock(blocks, remaining.slice(0, openIdx).replace(ORPHAN_THINKING_CLOSE_TAG_RE, ""), fallbackId, true);
    remaining = remaining.slice(openIdx + THINKING_OPEN_TAG.length);
    startThinkingBlock(blocks, fallbackId);
  }
}
function appendThinking(blocks, delta, fallbackId) {
  appendThinkingContent(blocks, delta, fallbackId);
}
function startThinking(blocks, fallbackId) {
  startThinkingBlock(blocks, fallbackId);
}
function completeThinking(blocks) {
  const last = getLastBlock(blocks);
  if (last?.type !== "thinking" || last.isComplete) return;
  blocks[blocks.length - 1] = {
    ...last,
    isComplete: true
  };
}
function nextBlockId() {
  return crypto.randomUUID();
}
function sortChatBlocksByConversationOrder(blocks) {
  const userSortKeys = /* @__PURE__ */ new Map();
  for (const block of blocks) {
    if (block.role !== "user" || !block.requestId || typeof block.sortKey !== "number" || !Number.isFinite(block.sortKey)) {
      continue;
    }
    const key = requestKey(block);
    const previous = userSortKeys.get(key);
    if (previous === void 0 || block.sortKey < previous) {
      userSortKeys.set(key, block.sortKey);
    }
  }
  return blocks.slice().sort((a, b) => {
    const anchorDifference = conversationAnchor(a, userSortKeys) - conversationAnchor(b, userSortKeys);
    if (anchorDifference !== 0) return anchorDifference;
    const sameRequest = !!a.requestId && a.requestId === b.requestId && a.projectId === b.projectId;
    if (sameRequest && a.role !== b.role) {
      if (a.role === "user") return -1;
      if (b.role === "user") return 1;
    }
    const sortKeyDifference = finiteSortKey(a.sortKey) - finiteSortKey(b.sortKey);
    if (sortKeyDifference !== 0) return sortKeyDifference;
    return (a.id ?? "").localeCompare(b.id ?? "");
  });
}
function conversationAnchor(block, userSortKeys) {
  if (block.role === "assistant" && block.requestId) {
    const userSortKey = userSortKeys.get(requestKey(block));
    if (userSortKey !== void 0) return userSortKey;
  }
  return finiteSortKey(block.sortKey);
}
function finiteSortKey(sortKey) {
  return typeof sortKey === "number" && Number.isFinite(sortKey) ? sortKey : Number.MAX_SAFE_INTEGER;
}
function requestKey(block) {
  return `${block.projectId ?? ""}\0${block.requestId ?? ""}`;
}
const CHAT_HISTORY_REFRESH_QUIET_WINDOW_MS = 500;
const entriesByClient = /* @__PURE__ */ new WeakMap();
const readsWithPendingRefresh = /* @__PURE__ */ new WeakSet();
function subscribeChatHistoryRefresh(queryClient, queryKey) {
  const entries = entriesByClient.get(queryClient) ?? /* @__PURE__ */ new Map();
  entriesByClient.set(queryClient, entries);
  const key = JSON.stringify(queryKey);
  const entry = entries.get(key) ?? {
    disposed: false,
    epoch: 0,
    forceRequested: false,
    generation: 0,
    queryClient,
    queryKey,
    refreshedEpoch: 0,
    subscribers: 0
  };
  entry.disposed = false;
  entry.subscribers += 1;
  entries.set(key, entry);
  return {
    dispose: () => {
      if (entry.disposed) return;
      entry.subscribers -= 1;
      if (entry.subscribers > 0) return;
      entry.disposed = true;
      entry.generation += 1;
      if (entry.timer !== void 0) clearTimeout(entry.timer);
      entry.timer = void 0;
      entries.delete(key);
      if (entry.epoch !== entry.refreshedEpoch) void preservePendingChatHistoryRefresh(queryClient, queryKey);
    },
    markDirty: () => {
      if (entry.disposed) return;
      entry.epoch += 1;
      const query = entry.queryClient.getQueryCache().find({
        exact: true,
        queryKey: entry.queryKey
      });
      if (query && query.state.fetchStatus !== "idle") {
        if (!entry.running) void run(entry);
        return;
      }
      schedule(entry, CHAT_HISTORY_REFRESH_QUIET_WINDOW_MS, true);
    },
    refreshNow: () => {
      if (entry.disposed) return Promise.resolve();
      entry.forceRequested = true;
      entry.epoch += 1;
      if (entry.timer !== void 0) clearTimeout(entry.timer);
      entry.timer = void 0;
      return run(entry);
    }
  };
}
async function preservePendingChatHistoryRefresh(queryClient, queryKey) {
  const filters = {
    exact: true,
    queryKey
  };
  const cache = queryClient.getQueryCache();
  const query = cache.find(filters);
  const inFlight = query?.state.fetchStatus === "idle" ? void 0 : query?.promise;
  await queryClient.invalidateQueries({
    ...filters,
    refetchType: "none"
  }).catch(() => {
  });
  if (!inFlight || readsWithPendingRefresh.has(inFlight)) return;
  readsWithPendingRefresh.add(inFlight);
  await inFlight.catch(() => {
  });
  if (cache.find(filters) === query && query?.promise === inFlight) await queryClient.invalidateQueries(filters, {
    cancelRefetch: false
  }).catch(() => {
  });
}
function schedule(entry, delayMs, reset = false) {
  if (entry.disposed || entry.running) return;
  if (entry.timer !== void 0) {
    if (!reset) return;
    clearTimeout(entry.timer);
    entry.timer = void 0;
  }
  const generation = entry.generation;
  entry.timer = setTimeout(() => {
    entry.timer = void 0;
    if (entry.disposed || entry.generation !== generation) return;
    void run(entry);
  }, delayMs);
}
function run(entry) {
  if (entry.disposed) return Promise.resolve();
  if (entry.running) return entry.running;
  const generation = entry.generation;
  const epoch = entry.epoch;
  entry.forceRequested = false;
  const work = (async () => {
    const query = entry.queryClient.getQueryCache().find({
      exact: true,
      queryKey: entry.queryKey
    });
    await query?.promise?.catch(() => {
    });
    if (entry.disposed || entry.generation !== generation) return {
      immediate: false,
      needsRefresh: false
    };
    await entry.queryClient.invalidateQueries({
      exact: true,
      queryKey: entry.queryKey
    }, {
      cancelRefetch: false
    });
    if (entry.disposed || entry.generation !== generation) return {
      immediate: false,
      needsRefresh: false
    };
    entry.refreshedEpoch = epoch;
    const immediate = entry.forceRequested;
    entry.forceRequested = false;
    return {
      immediate,
      needsRefresh: entry.epoch !== epoch || immediate
    };
  })();
  let running;
  running = work.then(({
    immediate,
    needsRefresh
  }) => {
    if (entry.running !== running) return;
    entry.running = void 0;
    if (!entry.disposed && needsRefresh) schedule(entry, immediate ? 0 : CHAT_HISTORY_REFRESH_QUIET_WINDOW_MS);
  }, (error) => {
    if (entry.running === running) entry.running = void 0;
    throw error;
  });
  entry.running = running;
  return running;
}
const CHAT_HISTORY_FETCH_TIMEOUT_MS = 15e3;
class ChatHistoryFetchTimeoutError extends Error {
  constructor(timeoutMs) {
    super(`Chat history request timed out after ${timeoutMs}ms`);
    this.name = "ChatHistoryFetchTimeoutError";
  }
}
async function withChatTimeout(call, {
  signal,
  timeoutMs = CHAT_HISTORY_FETCH_TIMEOUT_MS
} = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromCaller = () => controller.abort(signal?.reason);
  if (signal?.aborted) {
    abortFromCaller();
  } else {
    signal?.addEventListener("abort", abortFromCaller, {
      once: true
    });
  }
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(new ChatHistoryFetchTimeoutError(timeoutMs));
  }, timeoutMs);
  try {
    return await new Promise((resolve, reject) => {
      if (controller.signal.aborted) {
        reject(controller.signal.reason);
        return;
      }
      controller.signal.addEventListener("abort", () => reject(controller.signal.reason), {
        once: true
      });
      call().then(resolve, reject);
    });
  } catch (error) {
    if (timedOut) throw new ChatHistoryFetchTimeoutError(timeoutMs);
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}
function retryChatRead(failureCount, error) {
  return !(error instanceof ChatHistoryFetchTimeoutError) && failureCount < 1;
}
function fetchChatBlocksPage({
  beforeSortKey,
  chatId,
  projectId,
  signal,
  timeoutMs
}) {
  return withChatTimeout(() => getDesktopBridge().project.chat.read(projectId, chatId, beforeSortKey), {
    signal,
    timeoutMs
  });
}
function deriveMessages(rows) {
  if (rows.length === 0) return [];
  const orderedRows = sortChatBlocksByConversationOrder(rows);
  const messages = [];
  let currentMsg = null;
  let currentGroupKey = null;
  let lastUserAuthorId = null;
  for (const storedRow of orderedRows) {
    if (storedRow.source === "voice-display") continue;
    const notice = storedRow.role === "assistant" ? storedRow.metadata?.agentWakeNotice : void 0;
    const row = notice === "expired" || notice === "dispatch_failed" ? {
      ...storedRow,
      text: notice === "expired" ? i18n._(
        /*i18n*/
        {
          id: "MId1qw"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "K66CNv"
        }
      )
    } : storedRow;
    if (row.role === "user" && row.source === "agent-wake") {
      if (currentMsg) messages.push(currentMsg);
      messages.push({
        agentWake: row.metadata?.agentWake,
        authorId: lastUserAuthorId,
        blocks: [],
        chatReferences: [],
        localReferences: [],
        requestId: row.requestId ?? void 0,
        role: "user",
        source: "agent-wake"
      });
      currentMsg = null;
      currentGroupKey = null;
      continue;
    }
    const blockMetadata = getAgentBlockMetadata(row.metadata);
    if (blockMetadata?.kind === CHAT_HISTORY_READ_ERROR) {
      if (currentMsg) messages.push(currentMsg);
      messages.push({
        blocks: [{
          id: row.id,
          text: i18n._(
            /*i18n*/
            {
              id: "eGrIp9"
            }
          ),
          type: "text"
        }],
        chatReferences: [],
        error: {
          errorClass: CHAT_HISTORY_READ_ERROR
        },
        kind: "system",
        localReferences: [],
        role: "assistant",
        status: "failed"
      });
      currentMsg = null;
      currentGroupKey = null;
      continue;
    }
    const groupKey = row.role === "user" ? `user-${row.id}` : `assistant-${row.requestId ?? row.id}`;
    const rowGenerationMeta = getGenerationMetadata(row);
    if (groupKey !== currentGroupKey) {
      if (currentMsg) messages.push(currentMsg);
      const rowAuthorId = row.authorId ?? null;
      if (row.role === "user") {
        lastUserAuthorId = rowAuthorId;
      }
      const createdAt = row.role === "user" ? readChatCreatedAt(row.createdAt) : void 0;
      currentMsg = {
        authorId: row.role === "user" ? rowAuthorId : lastUserAuthorId ?? null,
        blocks: [],
        chatReferences: [],
        ...createdAt === void 0 ? {} : {
          createdAt
        },
        generationTier: rowGenerationMeta?.tier,
        jobId: rowGenerationMeta?.jobId,
        kind: getMessageKind(row),
        localReferences: [],
        requestId: row.requestId ?? void 0,
        runtimeInfo: readDesktopAgentRuntimeInfo(row.metadata?.runtimeInfo),
        role: row.role,
        scenarioId: rowGenerationMeta?.scenarioId,
        sdkSessionId: row.sdkSessionId ?? void 0,
        source: getMessageSource(row),
        status: getMessageStatus(row)
      };
      currentGroupKey = groupKey;
    }
    if (row.role === "user" && row.metadata && currentMsg) {
      const meta = row.metadata;
      if (meta.connectorSelections) currentMsg.connectorSelections = connectorAccountSelectionSchema.array().max(7).parse(meta.connectorSelections);
      if (meta.connectorProviderIntents) currentMsg.connectorProviderIntents = connectorProviderIntentSchema.array().max(7).parse(meta.connectorProviderIntents);
      if (Array.isArray(meta.agentSkills)) {
        currentMsg.agentSkills = meta.agentSkills.filter((skill) => typeof skill?.id === "string" && skill.id.trim().length > 0 && typeof skill.name === "string" && skill.name.trim().length > 0);
      }
      currentMsg.chatReferences = sanitizeChatReferencesForStorage(meta.references ?? []);
      currentMsg.localAttachmentSource = meta.localAttachmentSource;
      currentMsg.localReferences = [...meta.localReferences ?? []];
      if (typeof meta.screenplayContext?.id === "string" && typeof meta.screenplayContext.excerpt === "string" && typeof meta.screenplayContext.isCaret === "boolean") currentMsg.screenplayContext = meta.screenplayContext;
      currentMsg.writingDocumentContext = parseWritingDocumentContextReceipt(meta.writingDocumentContext);
      if (Array.isArray(meta.localSkills)) {
        currentMsg.localSkills = meta.localSkills.filter(isSkillAttachment);
      }
      const scheduled = meta.scheduledRun;
      if (typeof scheduled?.taskId === "string" && typeof scheduled.taskTitle === "string") currentMsg.scheduledRun = {
        taskId: scheduled.taskId,
        taskTitle: scheduled.taskTitle
      };
    }
    const rowStatus = getMessageStatus(row);
    if (rowStatus) {
      currentMsg.status = rowStatus;
    }
    if (row.role === "assistant" && blockMetadata?.kind === "error") {
      currentMsg.status = "failed";
      const errorClass = typeof blockMetadata.errorClass === "string" ? blockMetadata.errorClass : typeof blockMetadata.errorCategory === "string" ? blockMetadata.errorCategory : void 0;
      const errorMessage = typeof blockMetadata.errorMessage === "string" ? blockMetadata.errorMessage : typeof blockMetadata.originalMessage === "string" ? blockMetadata.originalMessage : void 0;
      const stage = typeof blockMetadata.stage === "string" ? blockMetadata.stage : typeof blockMetadata.failureStage === "string" ? blockMetadata.failureStage : void 0;
      currentMsg.error = {
        ...blockMetadata.cause === void 0 ? {} : {
          cause: blockMetadata.cause
        },
        ...errorClass ? {
          errorClass
        } : {},
        ...blockMetadata.errorCode === void 0 ? {} : {
          errorCode: blockMetadata.errorCode
        },
        ...errorMessage ? {
          errorMessage
        } : {},
        ...typeof blockMetadata.errorName === "string" ? {
          errorName: blockMetadata.errorName
        } : {},
        ...typeof blockMetadata.operation === "string" ? {
          operation: blockMetadata.operation
        } : {},
        ...stage ? {
          stage
        } : {}
      };
    }
    if (rowGenerationMeta) {
      currentMsg.scenarioId = rowGenerationMeta.scenarioId;
      if (rowGenerationMeta.jobId !== void 0) {
        currentMsg.jobId = rowGenerationMeta.jobId;
      }
      if (rowGenerationMeta.tier !== void 0) {
        currentMsg.generationTier = rowGenerationMeta.tier;
      }
    }
    const renderBlockId = typeof blockMetadata?.renderBlockId === "string" ? blockMetadata.renderBlockId : row.id;
    const isThinking = row.blockType === "text" && blockMetadata?.kind === "thinking";
    if (isThinking) {
      currentMsg.blocks.push({
        id: renderBlockId,
        isComplete: true,
        text: row.text ?? "",
        type: "thinking"
      });
      continue;
    }
    if (row.blockType === "text") {
      if (row.role === "assistant") {
        appendText(currentMsg.blocks, getPersistedAssistantText(row.text ?? "", blockMetadata), renderBlockId);
      } else {
        currentMsg.blocks.push({
          id: renderBlockId,
          text: row.text ?? "",
          type: "text"
        });
      }
      continue;
    }
    const toolMeta = row.metadata;
    const imageInspection = readToolResultImageInspection(toolMeta?.inspectedImages);
    currentMsg.blocks.push({
      id: row.id,
      tool: {
        elapsedMs: toolMeta?.elapsedMs ?? void 0,
        id: toolMeta?.toolUseId ?? row.id,
        name: row.toolName ?? "unknown",
        ...imageInspection.images.length > 0 || imageInspection.omittedCount > 0 ? {
          images: toolResultImagesToSources(imageInspection.images),
          imageOmissionCount: imageInspection.omittedCount
        } : {},
        // `null` here means the persisted row has no explicit status
        // (typically legacy/backfilled data). Treat it as completed:
        // live "running" tools come from the active streaming state,
        // while persisted history should not resurrect a phantom spinner
        // for an old turn just because the stored row has no status.
        status: row.toolStatus ?? "completed"
      },
      type: "tool_call"
    });
  }
  if (currentMsg) messages.push(currentMsg);
  return messages;
}
function hasVisibleChatHistory(data) {
  return data?.pages.some((page) => page.blocks.length > 0 || page.messages.length > 0) ?? false;
}
function chatHistoryQuery(projectId, userId, chatId) {
  return infiniteQueryOptions({
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? void 0,
    initialPageParam: void 0,
    // A local IPC read like the chat list: being offline must not pause it.
    networkMode: "always",
    queryFn: ({
      pageParam,
      signal
    }) => fetchChatBlocksPage({
      beforeSortKey: pageParam,
      // The key carries the same chat, so a page that arrives after a
      // switch is cached under the chat it was read from, never merged
      // into the one now on screen.
      chatId,
      projectId,
      signal
    }),
    queryKey: chatBlocksQueryKey(projectId, userId, chatId),
    retry: retryChatRead,
    // A read that already failed is a settled fact with its own Retry. A
    // panel mounting onto it shows that, not a skeleton and a second attempt.
    retryOnMount: false,
    staleTime: 5e3
  });
}
function useChatPersistence(projectId, chatId, excludeRequestId, isVisible = true) {
  const {
    _: translate
  } = useLingui();
  const queryClient = useQueryClient();
  const currentUserId = useUser().user.id;
  const queryKey = reactExports.useMemo(() => chatBlocksQueryKey(projectId, currentUserId, chatId), [chatId, currentUserId, projectId]);
  const currentQueryKey = reactExports.useRef(queryKey);
  reactExports.useLayoutEffect(() => {
    currentQueryKey.current = queryKey;
  }, [queryKey]);
  const [olderFailure, setOlderFailure] = reactExports.useState(null);
  const olderHistoryError = olderFailure?.queryKey === queryKey ? olderFailure.error : null;
  const chatBlocksQuery = useInfiniteQuery({
    ...chatHistoryQuery(projectId, currentUserId, chatId),
    enabled: chatId !== null && isVisible,
    refetchOnReconnect: true,
    refetchOnWindowFocus: false
  });
  const chatBlockRows = reactExports.useMemo(() => dedupeAndSortChatBlocks(chatBlocksQuery.data?.pages.flatMap((page) => page.blocks) ?? []), [chatBlocksQuery.data]);
  const patchChatBlocksCache = reactExports.useCallback((updater) => {
    queryClient.setQueryData(queryKey, (data) => updateChatBlocksCache(data, updater));
  }, [queryClient, queryKey]);
  const refreshSubscriptionRef = reactExports.useRef(null);
  const invalidateChatBlocksImmediately = reactExports.useCallback(async () => {
    const query = queryClient.getQueryCache().find({
      exact: true,
      queryKey
    });
    await query?.promise?.catch(() => {
    });
    await queryClient.invalidateQueries({
      exact: true,
      queryKey
    }, {
      cancelRefetch: false
    });
  }, [queryClient, queryKey]);
  reactExports.useEffect(() => {
    if (!isVisible || chatId === null) return;
    const subscription = subscribeChatHistoryRefresh(queryClient, queryKey);
    refreshSubscriptionRef.current = subscription;
    const stop = getDesktopBridge().agent.onChatHistoryUpdated((payload) => {
      if (payload.chatListOnly) return;
      if (payload.projectId && payload.projectId !== projectId) return;
      if (payload.chatId && payload.chatId !== chatId) return;
      subscription.markDirty();
    });
    return () => {
      stop();
      subscription.dispose();
      if (refreshSubscriptionRef.current === subscription) refreshSubscriptionRef.current = null;
    };
  }, [chatId, isVisible, projectId, queryClient, queryKey]);
  const invalidateChatBlocks = reactExports.useCallback(() => {
    return refreshSubscriptionRef.current?.refreshNow() ?? invalidateChatBlocksImmediately();
  }, [invalidateChatBlocksImmediately]);
  const requireChatId = reactExports.useCallback(() => {
    if (chatId === null) throw new Error("No chat is selected");
    return chatId;
  }, [chatId]);
  const reserveChatSortKeys = reactExports.useCallback((count) => getDesktopBridge().project.chat.reserve(projectId, requireChatId(), count), [projectId, requireChatId]);
  const archivedMessages = reactExports.useMemo(() => chatBlocksQuery.data?.pages.flatMap((page) => page.messages) ?? [], [chatBlocksQuery.data]);
  const isFindingVisibleHistory = !hasVisibleChatHistory(chatBlocksQuery.data) && chatBlocksQuery.hasNextPage;
  const {
    fetchNextPage,
    isFetching
  } = chatBlocksQuery;
  const historyError = olderHistoryError ?? chatBlocksQuery.error;
  const oldestCursor = chatBlocksQuery.data?.pages.at(-1)?.nextCursor;
  const fetchOlderHistory = reactExports.useCallback(async () => {
    if (queryClient.getQueryState(queryKey)?.fetchStatus !== "idle") return;
    try {
      const result = await fetchNextPage({
        cancelRefetch: false,
        throwOnError: true
      });
      if (currentQueryKey.current === queryKey) setOlderFailure(null);
      return result;
    } catch (error) {
      if (currentQueryKey.current === queryKey) {
        setOlderFailure({
          error,
          queryKey
        });
      }
    }
  }, [fetchNextPage, queryClient, queryKey]);
  const retryHistory = reactExports.useCallback(async () => {
    if (queryClient.getQueryState(queryKey)?.fetchStatus !== "idle") return;
    return olderHistoryError || chatBlocksQuery.isFetchNextPageError ? fetchOlderHistory() : chatBlocksQuery.refetch({
      cancelRefetch: false
    });
  }, [chatBlocksQuery.isFetchNextPageError, chatBlocksQuery.refetch, fetchOlderHistory, olderHistoryError, queryClient, queryKey]);
  reactExports.useEffect(() => {
    if (isVisible && isFindingVisibleHistory && !isFetching && !historyError) {
      void fetchOlderHistory();
    }
  }, [fetchOlderHistory, historyError, isFetching, isFindingVisibleHistory, isVisible, oldestCursor]);
  const filteredRows = reactExports.useMemo(() => excludeRequestId ? chatBlockRows.filter((r) => r.role !== "assistant" || r.requestId !== excludeRequestId) : chatBlockRows, [chatBlockRows, excludeRequestId]);
  const persistedMessages = reactExports.useMemo(
    () => deriveMessages(filteredRows),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- Localized helpers read the active catalog.
    [translate, filteredRows]
  );
  const appendMessageGroup = reactExports.useCallback(async (drafts) => {
    if (drafts.length === 0) {
      return [];
    }
    const writeChatId = requireChatId();
    const sortKeys = await reserveChatSortKeys(drafts.length);
    if (sortKeys.length < drafts.length) {
      throw new Error(`Expected ${drafts.length} sort keys, got ${sortKeys.length}`);
    }
    const now = Date.now();
    const blocks = drafts.map((draft, index) => {
      const metadata = draft.role === "user" ? {
        ...draft.metadata,
        ...draft.agentSkills?.length ? {
          agentSkills: draft.agentSkills
        } : {},
        references: draft.references
      } : draft.kind === "system" ? {
        ...draft.metadata,
        kind: draft.kind
      } : draft.metadata ?? void 0;
      return {
        authorId: draft.role === "user" ? currentUserId : null,
        blockType: "text",
        createdAt: now,
        id: crypto.randomUUID(),
        metadata,
        projectId,
        requestId: draft.requestId,
        role: draft.role,
        sortKey: sortKeys[index],
        text: draft.text
      };
    });
    patchChatBlocksCache((rows) => [...rows, ...blocks]);
    try {
      const persistedBlocks = await getDesktopBridge().project.chat.append(projectId, writeChatId, blocks);
      patchChatBlocksCache((rows) => [...rows.filter((row) => !persistedBlocks.some((block) => block.id === row.id)), ...persistedBlocks]);
    } catch (error) {
      patchChatBlocksCache((rows) => rows.filter((row) => !blocks.some((block) => block.id === row.id)));
      throw error;
    }
    return blocks.map((block) => block.id);
  }, [currentUserId, patchChatBlocksCache, projectId, requireChatId, reserveChatSortKeys]);
  const appendUserMessage = reactExports.useCallback(async ({
    agentSkills,
    metadata,
    references = [],
    requestId,
    text
  }) => {
    return (await appendMessageGroup([{
      agentSkills,
      metadata,
      references,
      requestId,
      role: "user",
      text
    }]))[0];
  }, [appendMessageGroup]);
  const appendAssistantMessage = reactExports.useCallback(async ({
    kind = "default",
    metadata,
    requestId,
    text
  }) => {
    return (await appendMessageGroup([{
      kind,
      metadata,
      requestId,
      role: "assistant",
      text
    }]))[0];
  }, [appendMessageGroup]);
  const updateTextBlock = reactExports.useCallback(async ({
    id,
    metadata,
    requestId,
    text
  }) => {
    const writeChatId = requireChatId();
    const patch = {
      ...metadata !== void 0 ? {
        metadata
      } : {},
      ...requestId !== void 0 ? {
        requestId
      } : {},
      ...text !== void 0 ? {
        text
      } : {}
    };
    const previous = queryClient.getQueryData(queryKey);
    const block = previous?.pages.flatMap((page) => page.blocks).find((candidate) => candidate.id === id);
    if (!block) throw new Error("Chat block not found");
    patchChatBlocksCache((rows) => rows.map((row) => row.id === id ? {
      ...row,
      ...patch
    } : row));
    try {
      const persistedBlock = await getDesktopBridge().project.chat.update(projectId, writeChatId, block.sortKey, id, patch);
      patchChatBlocksCache((rows) => rows.map((row) => row.id === id ? persistedBlock : row));
    } catch (error) {
      queryClient.setQueryData(queryKey, previous);
      throw error;
    }
  }, [patchChatBlocksCache, projectId, queryClient, queryKey, requireChatId]);
  const insertHiddenContextEntry = reactExports.useCallback(async ({
    content,
    kind,
    metadata,
    requestId,
    target
  }) => {
    const id = crypto.randomUUID();
    await getDesktopBridge().project.chat.writeContext(projectId, requireChatId(), {
      id,
      content,
      kind,
      metadata,
      requestId,
      target
    });
    return id;
  }, [projectId, requireChatId]);
  const updateHiddenContextEntry = reactExports.useCallback(async ({
    content,
    id,
    kind,
    metadata,
    requestId,
    target
  }) => {
    await getDesktopBridge().project.chat.writeContext(projectId, requireChatId(), {
      id,
      ...content !== void 0 ? {
        content
      } : {},
      ...kind !== void 0 ? {
        kind
      } : {},
      ...metadata !== void 0 ? {
        metadata
      } : {},
      ...requestId !== void 0 ? {
        requestId
      } : {},
      ...target !== void 0 ? {
        target
      } : {}
    });
  }, [projectId, requireChatId]);
  return {
    appendAssistantMessage,
    appendMessageGroup,
    appendUserMessage,
    chatBlockRows,
    fetchOlderHistory,
    hasHistory: chatBlockRows.length > 0,
    historyError,
    retryHistory,
    hasOlderHistory: chatBlocksQuery.hasNextPage,
    insertHiddenContextEntry,
    isFetchingOlderHistory: chatBlocksQuery.isFetchingNextPage,
    isFetchingHistory: chatBlocksQuery.isFetching,
    oldestHistoryCursor: oldestCursor,
    // A project whose chat is not yet known is still loading its history; a
    // disabled query reports neither loading nor loaded.
    isLoadingChatBlocks: chatId === null || chatBlocksQuery.isLoading || isFindingVisibleHistory && !historyError,
    archivedMessages,
    persistedMessages,
    refreshChatBlocks: invalidateChatBlocks,
    updateHiddenContextEntry,
    updateTextBlock
  };
}
function chatBlocksProjectQueryKey(projectId, userId) {
  return ["chat-blocks", "user", userId ?? "signed-out", "project", projectId];
}
function chatBlocksQueryKey(projectId, userId, chatId) {
  return [...chatBlocksProjectQueryKey(projectId, userId), "chat", chatId ?? "unresolved"];
}
function dedupeAndSortChatBlocks(rows) {
  return sortChatBlocksByConversationOrder([...new Map(rows.map((row) => [row.id, row])).values()]);
}
function getAgentBlockMetadata(metadata) {
  return metadata && typeof metadata === "object" ? metadata : null;
}
function getGenerationMetadata(row) {
  if (row.role !== "assistant") {
    return void 0;
  }
  const meta = row.metadata;
  if (meta?.scenarioId !== "motion-graphic" && meta?.scenarioId !== "video-gen") {
    return void 0;
  }
  return {
    jobId: meta.jobId,
    scenarioId: meta.scenarioId,
    tier: meta.tier
  };
}
function getMessageKind(row) {
  return row.role === "assistant" && getAgentBlockMetadata(row.metadata)?.kind === "system" ? "system" : "default";
}
function getMessageSource(row) {
  if (row.source === "openai-codex" || row.source === "external-api") {
    return row.source;
  }
  return void 0;
}
function getMessageStatus(row) {
  const metadata = getAgentBlockMetadata(row.metadata);
  if (row.role === "assistant" && metadata?.kind === "error") {
    return "failed";
  }
  return metadata?.status;
}
function getPersistedAssistantText(text, metadata) {
  if (metadata?.kind !== "error") return text;
  return localizePersistedErrorText(text, {
    errorClass: typeof metadata.errorClass === "string" ? metadata.errorClass : typeof metadata.errorCategory === "string" ? metadata.errorCategory : void 0,
    status: typeof metadata.status === "string" ? metadata.status : void 0,
    errorMessage: typeof metadata.errorMessage === "string" ? metadata.errorMessage : typeof metadata.originalMessage === "string" ? metadata.originalMessage : void 0,
    ...typeof metadata.userMessage === "string" ? {
      userMessage: metadata.userMessage
    } : {}
  });
}
function updateChatBlocksCache(data, updater) {
  if (!data) {
    const rows2 = dedupeAndSortChatBlocks(updater([]));
    return {
      pageParams: [void 0],
      pages: [{
        blocks: rows2,
        chatId: "pending-chat",
        messages: [],
        nextCursor: null,
        success: true
      }]
    };
  }
  const rows = dedupeAndSortChatBlocks(updater(data.pages.flatMap((page) => page.blocks)));
  if (data.pages.length === 0) {
    return {
      pageParams: [void 0],
      pages: [{
        blocks: rows,
        chatId: data.pages[0]?.chatId ?? "unknown-chat",
        messages: [],
        nextCursor: null,
        success: true
      }]
    };
  }
  const pages = data.pages.map((page, index) => index === data.pages.length - 1 ? {
    ...page,
    blocks: rows
  } : {
    ...page,
    blocks: []
  });
  return {
    ...data,
    pages
  };
}
function projectChatTargetQuery(userId, projectId, chatId) {
  return queryOptions({
    // An IPC read of the project's own files; being offline must not pause it.
    networkMode: "always",
    queryFn: async ({
      signal
    }) => {
      const chats = getDesktopBridge().project.chat;
      const state = await withChatTimeout(() => chats.readExecutionTarget(projectId, chatId), {
        signal
      });
      if (state.stored) return state;
      if (getDesktopAuthUserId() !== userId) {
        throw new Error("The account changed before this chat's Agent was set");
      }
      const executionTarget = getDefaultStore().get(agentExecutionTargetAtom);
      await withChatTimeout(() => chats.setExecutionTarget(projectId, chatId, executionTarget));
      return {
        executionTarget,
        stored: true
      };
    },
    queryKey: ["project-chat-execution-target", userId, projectId, chatId],
    retry: retryChatRead,
    // A read that already failed is shown as that, with its "Try again".
    retryOnMount: false,
    staleTime: Number.POSITIVE_INFINITY
  });
}
function useProjectChatTarget(projectId, chatId) {
  const {
    user
  } = useUser();
  const queryClient = useQueryClient();
  const options = projectChatTargetQuery(user?.id ?? "signed-out", projectId, chatId);
  const key = options.queryKey;
  const query = useQuery(options);
  const setTarget = reactExports.useCallback(async (target) => {
    const previous = queryClient.getQueryData(key);
    const optimistic = {
      executionTarget: target,
      stored: true
    };
    queryClient.setQueryData(key, optimistic);
    try {
      await getDesktopBridge().project.chat.setExecutionTarget(projectId, chatId, target);
      getDefaultStore().set(agentExecutionTargetAtom, target);
    } catch {
      queryClient.setQueryData(key, previous);
      toast.error(i18n._(
        /*i18n*/
        {
          id: "T3Q68p"
        }
      ));
    }
  }, [chatId, projectId, queryClient, user?.id]);
  return {
    failed: query.isError,
    reload: () => void query.refetch(),
    pending: !query.isSuccess,
    setTarget,
    target: query.data?.executionTarget ?? {
      kind: "chatcut"
    }
  };
}
function projectChatsQueryKey(projectId, userId) {
  return ["project-chats", "user", userId ?? "signed-out", "project", projectId];
}
function projectChatsQuery(projectId, userId) {
  return queryOptions({
    // An IPC read of the project's own files; being offline must not pause it.
    networkMode: "always",
    queryFn: ({
      signal
    }) => withChatTimeout(() => getDesktopBridge().project.chat.listChats(projectId), {
      signal
    }),
    queryKey: projectChatsQueryKey(projectId, userId),
    retry: retryChatRead,
    // A list that already failed to read is shown as that, with its Retry.
    retryOnMount: false,
    staleTime: 5e3
  });
}
function useProjectChats(projectId, beforeSelectionChange) {
  const queryClient = useQueryClient();
  const currentUserId = useUser().user.id;
  const queryKey = reactExports.useMemo(() => projectChatsQueryKey(projectId, currentUserId), [currentUserId, projectId]);
  const [pending, setPending] = reactExports.useState(false);
  const pendingRef = reactExports.useRef(false);
  const list = useQuery(projectChatsQuery(projectId, currentUserId));
  const chats = list.data?.chats ?? [];
  const activeChatId = list.data?.activeChatId ?? null;
  const unnamedChatsRef = reactExports.useRef(/* @__PURE__ */ new Set());
  unnamedChatsRef.current = new Set(chats.filter((chat) => !chat.label).map((chat) => chat.chatId));
  reactExports.useEffect(() => getDesktopBridge().agent.onChatHistoryUpdated((payload) => {
    if (payload.projectId && payload.projectId !== projectId) return;
    if (!payload.chatListOnly) {
      const historyQueries = queryClient.getQueryCache().findAll(payload.chatId ? {
        exact: true,
        queryKey: chatBlocksQueryKey(projectId, currentUserId, payload.chatId)
      } : {
        queryKey: chatBlocksProjectQueryKey(projectId, currentUserId)
      });
      for (const historyQuery of historyQueries) {
        if (!historyQuery.isActive()) void preservePendingChatHistoryRefresh(queryClient, historyQuery.queryKey);
      }
    }
    if (payload.chatId && !unnamedChatsRef.current.has(payload.chatId)) return;
    void queryClient.invalidateQueries({
      queryKey
    });
  }), [currentUserId, projectId, queryClient, queryKey]);
  const reload = reactExports.useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey
    });
  }, [queryClient, queryKey]);
  const createChat = reactExports.useCallback(async () => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    try {
      const {
        chatId
      } = await getDesktopBridge().project.chat.createChat(projectId);
      if (chatId === activeChatId) return;
      beforeSelectionChange?.();
      queryClient.setQueryData(queryKey, (previous) => ({
        activeChatId: chatId,
        chats: [previous?.chats.find((chat) => chat.chatId === chatId) ?? {
          chatId,
          label: "",
          updatedAt: 0,
          updatedSortKey: 0
        }, ...(previous?.chats ?? []).filter((chat) => chat.chatId !== chatId)]
      }));
      void queryClient.invalidateQueries({
        queryKey
      });
    } catch {
      toast.error(i18n._(
        /*i18n*/
        {
          id: "5tXByC"
        }
      ));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }, [activeChatId, beforeSelectionChange, projectId, queryClient, queryKey]);
  const deleteChats = reactExports.useCallback(async (chatIds) => {
    if (pendingRef.current || chatIds.length === 0) return false;
    pendingRef.current = true;
    setPending(true);
    try {
      const next = await getDesktopBridge().project.chat.deleteChats(projectId, chatIds);
      if (next.activeChatId !== activeChatId) beforeSelectionChange?.();
      queryClient.setQueryData(queryKey, next);
      for (const chatId of chatIds) {
        clearPersistedAcpInferencePreferences(chatAcpPreferenceStorage(projectId, chatId));
      }
      queryClient.removeQueries({
        predicate: (query) => query.queryKey.includes(projectId) && chatIds.some((id) => query.queryKey.includes(id))
      });
      sessionStorage.removeItem(`chatcut:prompt-history:${projectId}`);
      return true;
    } catch {
      toast.error(i18n._(
        /*i18n*/
        {
          id: "GJb-oK"
        }
      ));
      return false;
    } finally {
      void queryClient.invalidateQueries({
        queryKey
      });
      pendingRef.current = false;
      setPending(false);
    }
  }, [activeChatId, beforeSelectionChange, projectId, queryClient, queryKey]);
  const selectChat = reactExports.useCallback(async (chatId) => {
    if (pendingRef.current || chatId === activeChatId) return;
    pendingRef.current = true;
    beforeSelectionChange?.();
    setPending(true);
    try {
      await getDesktopBridge().project.chat.selectChat(projectId, chatId);
      queryClient.setQueryData(queryKey, (previous) => previous ? {
        ...previous,
        activeChatId: chatId
      } : previous);
      void queryClient.invalidateQueries({
        queryKey
      });
    } catch {
      toast.error(i18n._(
        /*i18n*/
        {
          id: "qrmIfB"
        }
      ));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }, [activeChatId, beforeSelectionChange, projectId, queryClient, queryKey]);
  return {
    chatId: activeChatId,
    chats,
    createChat,
    deleteChats,
    failed: list.isError,
    pending,
    reload,
    selectChat
  };
}
export {
  CHAT_HISTORY_READ_ERROR as C,
  appendThinking as a,
  appendText as b,
  completeThinking as c,
  readChatCreatedAt as d,
  groupConsecutiveTools as e,
  reduceDesktopAgentDebugTurns as f,
  getToolResultImageInspection as g,
  useChatPersistence as h,
  useProjectChatTarget as i,
  projectChatsQuery as j,
  chatHistoryQuery as k,
  projectChatTargetQuery as l,
  mergeDesktopAgentDebugTurns as m,
  nextBlockId as n,
  hasVisibleChatHistory as o,
  prepareHermesPhaseBlocks as p,
  readOwnDataValue as r,
  startThinking as s,
  toolResultImagesToSources as t,
  useProjectChats as u
};
