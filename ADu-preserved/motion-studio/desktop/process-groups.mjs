// ADuDir: every ACP adapter owns an OS process group, including its CLI/MCP grandchildren.
import { execFile } from 'node:child_process';

/**
 * 启动助手时的进程组选项。Mac / Linux 用 detached 让它自成一组，结束时连子孙一起结束。
 * Windows 不用：detached 让子进程没有控制台，它再启动的控制台程序（如 Cursor 的 cursor-agent.cmd 里的 PowerShell）
 * 会各自弹出可见窗口，输出也回不到阿杜。Windows 上结束整棵树靠 taskkill /T，不需要 detached；
 * 配合 windowsHide，整棵树共用一个没有窗口的控制台。
 */
export function ownGroup(platform = process.platform) {
  return { detached: platform !== 'win32' };
}
export function trackAgentProcess(child) {
  const pid = child.pid;
  let closing;
  let resolveClosed;
  const closed = new Promise(resolve => { resolveClosed = resolve; });
  const signal = name => { try { process.kill(-pid, name); } catch (error) { if (error.code !== 'ESRCH') throw error; } };
  const handle = { pid, closed, close() {
    if (closing) return closing;
    closing = (async () => {
      if (!pid) return;
      if (process.platform === 'win32') {
        // taskkill /T 结束整棵树在有的 Windows 上要 5 秒以上（实测约 5.7 秒）；时限短了会在结束前被掐掉，
        // 助手和它的 CLI、MCP 子进程就留在后台。时限和 adudir-process-group.mjs 一致
        await new Promise(resolve => execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 15000 }, () => resolve()));
      } else {
        signal('SIGTERM');
        // Do not clear this when the adapter exits: its grandchildren can still be alive.
        await new Promise(resolve => setTimeout(resolve, 3000));
        signal('SIGKILL');
      }
    })().finally(resolveClosed);
    return closing;
  } };
  // An adapter that exits unexpectedly must not leave its CLI/MCP subtree behind.
  child.once('exit', () => { void handle.close().catch(() => {}); });
  child.once('error', () => { void handle.close().catch(() => {}); });
  return handle;
}
